import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmod, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCalibrationStore } from '../calibration-store.js'
import { createAppServer } from '../server.js'

const SECRET_A = 'a'.repeat(64)
const SECRET_B = 'b'.repeat(64)
const SECRET_C = 'c'.repeat(64)
const sha256 = text => createHash('sha256').update(text).digest('hex')

function payload(matchTier = '10-24') {
    return {
        schema: 1,
        matchTier,
        perActiveDay: '2-3',
        modes: { SINGLE: 1 },
        difficulties: { NORMAL: 0.5, HARD: 0.5 },
        results: { cleared: 0.9, interrupted: 0.1, unknown: 0 },
        stats: { killsPerRound: { p25: 12, p50: 18, p75: 25 } }
    }
}

async function tempDir(t) {
    const dir = await mkdtemp(join(tmpdir(), 'calibration-test-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    return dir
}

const readMap = async dir => JSON.parse(await readFile(join(dir, 'calibration.json'), 'utf8'))

test('put, overwrite and delete; rows are keyed by the secret hash and hold only month and payload', async t => {
    const dir = await tempDir(t)
    const store = await createCalibrationStore({ dir, now: () => Date.UTC(2026, 11, 13, 15, 42, 7) })
    await store.put(SECRET_A, payload('10-24'))
    await store.put(SECRET_A, payload('25-49'))
    assert.deepEqual(store.stats(), { slots: 1 })
    const map = await readMap(dir)
    assert.deepEqual(Object.keys(map), [sha256(SECRET_A)])
    assert.deepEqual(map[sha256(SECRET_A)], { month: '2026-12', payload: payload('25-49') })
    const text = await readFile(join(dir, 'calibration.json'), 'utf8')
    assert.ok(!text.includes(SECRET_A))
    assert.equal(await store.delete(SECRET_B), false)
    assert.equal(await store.delete(SECRET_A), true)
    assert.equal(await store.delete(SECRET_A), false)
    assert.deepEqual(await readMap(dir), {})
    assert.deepEqual(await readdir(dir), ['calibration.json'])
})

test('bad secrets and payloads are refused', async t => {
    const store = await createCalibrationStore({ dir: await tempDir(t) })
    await assert.rejects(store.put('A'.repeat(64), payload()), { status: 400, reason: 'secret' })
    await assert.rejects(store.put(42, payload()), { status: 400, reason: 'secret' })
    await assert.rejects(store.delete('../x'), { status: 400, reason: 'secret' })
    await assert.rejects(store.put(SECRET_A, { ...payload(), uid: '1' }), { status: 400, reason: 'payload' })
    assert.deepEqual(store.stats(), { slots: 0 })
})

test('a new slot beyond maxSlots is refused; replacing an existing one is not', async t => {
    const store = await createCalibrationStore({ dir: await tempDir(t), maxSlots: 2 })
    await store.put(SECRET_A, payload())
    await store.put(SECRET_B, payload())
    await assert.rejects(store.put(SECRET_C, payload()), { status: 507, reason: 'full' })
    await store.put(SECRET_A, payload('100+'))
    assert.deepEqual(store.stats(), { slots: 2 })
})

test('sweep removes rows written retentionMonths or more calendar months ago', async t => {
    const dir = await tempDir(t)
    let time = Date.UTC(2026, 0, 31, 23) // January
    const store = await createCalibrationStore({ dir, now: () => time })
    await store.put(SECRET_A, payload())
    time = Date.UTC(2026, 2, 1) // March
    await store.put(SECRET_B, payload())
    time = Date.UTC(2026, 4, 31, 23) // May: January is four months back
    assert.equal(await store.sweep(), 0)
    time = Date.UTC(2026, 5, 1) // June: at most 151 days after a January write, under the promised 180
    assert.equal(await store.sweep(), 1)
    assert.deepEqual(Object.keys(await readMap(dir)), [sha256(SECRET_B)])
    time = Date.UTC(2026, 7, 1) // August
    assert.equal(await store.sweep(), 1)
    assert.deepEqual(store.stats(), { slots: 0 })
})

test('the file is sorted by slot and keeps the payload snapped to its rounding', async t => {
    const dir = await tempDir(t)
    const store = await createCalibrationStore({ dir })
    for (const secret of [SECRET_C, SECRET_A, SECRET_B]) await store.put(secret, payload())
    const keys = Object.keys(await readMap(dir))
    assert.deepEqual(keys, [...keys].sort())
    const noisy = payload()
    noisy.results = { cleared: 0.1 + 0.8, interrupted: 0.1, unknown: 0 }
    await store.put(SECRET_A, noisy)
    assert.equal((await readMap(dir))[sha256(SECRET_A)].payload.results.cleared, 0.9)
})

test('reopening drops rows without a valid month', async t => {
    const dir = await tempDir(t)
    await writeFile(join(dir, 'calibration.json'), JSON.stringify({
        [sha256(SECRET_A)]: { month: '2026-12', payload: payload() },
        [sha256(SECRET_B)]: { month: ['2026-12'], payload: payload() },
        [sha256(SECRET_C)]: { month: '2026-13', payload: payload() }
    }))
    assert.deepEqual((await createCalibrationStore({ dir })).stats(), { slots: 1 })
})

test('reopening keeps rows, removes leftover temp files and refuses a corrupt file', async t => {
    const dir = await tempDir(t)
    const store = await createCalibrationStore({ dir })
    await store.put(SECRET_A, payload())
    await store.put(SECRET_B, payload())
    await writeFile(join(dir, 'calibration.json.tmp-0123456789ab'), '{"half')
    const reopened = await createCalibrationStore({ dir })
    assert.deepEqual(reopened.stats(), { slots: 2 })
    assert.deepEqual(await readdir(dir), ['calibration.json'])
    assert.equal(await reopened.delete(SECRET_A), true)

    const broken = await tempDir(t)
    await writeFile(join(broken, 'calibration.json'), '{"half')
    await assert.rejects(createCalibrationStore({ dir: broken }))
    assert.equal(await readFile(join(broken, 'calibration.json'), 'utf8'), '{"half')
})

test('concurrent puts all land', async t => {
    const dir = await tempDir(t)
    const store = await createCalibrationStore({ dir })
    const secrets = Array.from({ length: 20 }, (_, i) => i.toString(16).padStart(2, '0').repeat(32))
    await Promise.all(secrets.map(secret => store.put(secret, payload())))
    assert.deepEqual(store.stats(), { slots: 20 })
    assert.equal(Object.keys(await readMap(dir)).length, 20)
    assert.deepEqual((await createCalibrationStore({ dir })).stats(), { slots: 20 })
})

test('a failed write leaves the rows as they were', { skip: process.getuid?.() === 0 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'calibration-test-'))
    t.after(async () => {
        await chmod(dir, 0o700)
        await rm(dir, { recursive: true, force: true })
    })
    const store = await createCalibrationStore({ dir })
    await store.put(SECRET_A, payload())
    await chmod(dir, 0o500)
    await assert.rejects(store.put(SECRET_B, payload()))
    await assert.rejects(store.delete(SECRET_A))
    assert.deepEqual(store.stats(), { slots: 1 })
    await chmod(dir, 0o700)
    assert.equal(await store.delete(SECRET_A), true)
})

async function serve(t, options) {
    const server = createAppServer(options)
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    t.after(() => server.close())
    const base = `http://127.0.0.1:${server.address().port}`
    const call = (method, body, headers = {}) => fetch(`${base}/api/calibration`, {
        method,
        body: typeof body === 'string' ? body : JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Origin: base, ...headers }
    })
    return { base, call }
}

test('API: without a calibration store every call is 503', async t => {
    const { call } = await serve(t)
    const res = await call('POST', { secret: SECRET_A, payload: payload() })
    assert.equal(res.status, 503)
    assert.deepEqual(await res.json(), { error: 'unavailable' })
    assert.equal((await call('DELETE', { secret: SECRET_A })).status, 503)
})

test('API: origin, method, type, size and body checks', async t => {
    const calibration = await createCalibrationStore({ dir: await tempDir(t) })
    const { base, call } = await serve(t, { calibration })
    const good = { secret: SECRET_A, payload: payload() }
    assert.equal((await call('POST', good, { Origin: 'https://evil.example' })).status, 403)
    assert.equal((await fetch(`${base}/api/calibration`, { method: 'POST', body: JSON.stringify(good) })).status, 403)
    assert.equal((await call('POST', good, { 'Content-Type': 'text/plain' })).status, 415)
    assert.equal((await fetch(`${base}/api/calibration`, { headers: { Origin: base } })).status, 405)
    const tooBig = await call('POST', { ...good, pad: 'x'.repeat(5000) }).then(res => res.status, () => 'closed')
    assert.ok(tooBig === 413 || tooBig === 'closed', String(tooBig))
    const bad = await call('POST', { secret: 'A'.repeat(64), payload: payload() })
    assert.equal(bad.status, 400)
    assert.deepEqual(await bad.json(), { error: 'secret' })
    assert.equal(calibration.stats().slots, 0)
})

test('API: bad bodies and payloads are 400', async t => {
    const calibration = await createCalibrationStore({ dir: await tempDir(t) })
    const { call } = await serve(t, { calibration })
    // Each request from its own client (loopback trusts X-Forwarded-For), so the
    // per-client limit stays out of the way.
    let client = 0
    const error = async (method, body) =>
        (await (await call(method, body, { 'X-Forwarded-For': `203.0.113.${++client}` })).json()).error
    assert.equal(await error('POST', 'not json'), 'body')
    assert.equal(await error('POST', { secret: SECRET_A, payload: payload(), uid: '1' }), 'body')
    assert.equal(await error('POST', { payload: payload(), uid: '1' }), 'body')
    assert.equal(await error('POST', { secret: SECRET_A, payload: { ...payload(), uid: '1' } }), 'payload')
    assert.equal(await error('DELETE', { secret: SECRET_A, uid: '1' }), 'body')
    assert.equal(await error('DELETE', ''), 'body')
    assert.equal(calibration.stats().slots, 0)
})

test('API: put and delete', async t => {
    const calibration = await createCalibrationStore({ dir: await tempDir(t) })
    const { call } = await serve(t, { calibration })
    const put = await call('POST', { secret: SECRET_A, payload: payload() })
    assert.equal(put.status, 200)
    assert.equal(put.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await put.json(), { ok: true })
    assert.equal(calibration.stats().slots, 1)
    assert.equal((await call('DELETE', { secret: SECRET_A }, { Origin: 'https://evil.example' })).status, 403)
    assert.deepEqual(await (await call('DELETE', { secret: SECRET_A })).json(), { deleted: true })
    assert.deepEqual(await (await call('DELETE', { secret: SECRET_A })).json(), { deleted: false })
    assert.equal(calibration.stats().slots, 0)
})

test('API: one client may upload only 3 times an hour, and may still delete', async t => {
    let time = Date.UTC(2026, 11, 13)
    const calibration = await createCalibrationStore({ dir: await tempDir(t), now: () => time })
    const { call } = await serve(t, { calibration, now: () => time })
    const statuses = []
    for (let i = 0; i < 4; i++) statuses.push((await call('POST', { secret: SECRET_A, payload: payload() })).status)
    assert.deepEqual(statuses, [200, 200, 200, 429])
    assert.deepEqual(await (await call('DELETE', { secret: SECRET_A })).json(), { deleted: true })
    time += 60 * 60_000 + 1
    assert.equal((await call('POST', { secret: SECRET_A, payload: payload() })).status, 200)
})

test('API: one client may upload only 10 times a day', async t => {
    let time = Date.UTC(2026, 11, 13)
    const calibration = await createCalibrationStore({ dir: await tempDir(t), now: () => time })
    const { call } = await serve(t, { calibration, now: () => time })
    const statuses = []
    for (let hour = 0; hour < 4; hour++) {
        for (let i = 0; i < 3; i++) statuses.push((await call('POST', { secret: SECRET_A, payload: payload() })).status)
        time += 60 * 60_000 + 1
    }
    assert.equal(statuses.filter(status => status === 200).length, 10)
    assert.deepEqual(statuses.slice(10), [429, 429])
})

test('API: a burst beyond the pending cap is turned away', async t => {
    const store = await createCalibrationStore({ dir: await tempDir(t) })
    let release
    const gate = new Promise(resolve => { release = resolve })
    let waiting = 0
    const calibration = { ...store, put: async (...args) => { waiting++; await gate; return store.put(...args) } }
    const { call } = await serve(t, { calibration })
    // Distinct clients (loopback trusts X-Forwarded-For), so only the pending cap applies.
    const send = i => call('POST', { secret: i.toString(16).padStart(2, '0').repeat(32), payload: payload() },
        { 'X-Forwarded-For': `203.0.113.${i}` })
    const held = Array.from({ length: 8 }, (_, i) => send(i))
    while (waiting < 8) await new Promise(resolve => setTimeout(resolve, 5))
    const extra = await send(8)
    assert.equal(extra.status, 429)
    assert.deepEqual(await extra.json(), { error: 'busy' })
    release()
    assert.deepEqual((await Promise.all(held)).map(res => res.status), new Array(8).fill(200))
    assert.equal((await send(9)).status, 200)
    assert.equal(store.stats().slots, 9)
})
