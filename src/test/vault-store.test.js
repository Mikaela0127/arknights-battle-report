import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readdir, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createVaultStore, etagOf } from '../vault-store.js'
import { createAppServer } from '../server.js'

const ID = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)
const DAY = 24 * 60 * 60_000

async function tempDir(t) {
    const dir = await mkdtemp(join(tmpdir(), 'vault-test-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    return dir
}

test('create, read, replace only from the version seen, delete', async t => {
    const store = await createVaultStore({ dir: await tempDir(t) })
    assert.equal(await store.get(ID), null)
    await assert.rejects(store.put(ID, Buffer.from('x')), { status: 428 })
    const first = await store.put(ID, Buffer.from('one'), { ifNoneMatch: '*' })
    assert.equal(first, etagOf(Buffer.from('one')))
    await assert.rejects(store.put(ID, Buffer.from('two'), { ifNoneMatch: '*' }), { status: 412 })
    await assert.rejects(store.put(ID, Buffer.from('two'), { ifMatch: '"stale"' }), { status: 412 })
    const second = await store.put(ID, Buffer.from('two'), { ifMatch: first })
    const read = await store.get(ID)
    assert.equal(read.data.toString(), 'two')
    assert.equal(read.etag, second)
    assert.deepEqual(store.stats(), { vaults: 1, bytes: 3 })
    assert.equal(await store.delete(ID), true)
    assert.equal(await store.delete(ID), false)
    assert.equal(await store.get(ID), null)
    assert.deepEqual(store.stats(), { vaults: 0, bytes: 0 })
})

test('files are named by the id hash, never the id', async t => {
    const dir = await tempDir(t)
    const store = await createVaultStore({ dir })
    await store.put(ID, Buffer.from('x'), { ifNoneMatch: '*' })
    const names = await readdir(dir)
    assert.equal(names.length, 1)
    assert.notEqual(names[0], ID)
    assert.match(names[0], /^[0-9a-f]{64}$/)
})

test('bad ids, sizes and caps are refused', async t => {
    const store = await createVaultStore({ dir: await tempDir(t), maxBlob: 10, maxVaults: 1, maxBytes: 15 })
    await assert.rejects(store.get('../x'), { status: 400 })
    await assert.rejects(store.put(ID, Buffer.alloc(0), { ifNoneMatch: '*' }), { status: 413 })
    await assert.rejects(store.put(ID, Buffer.alloc(11), { ifNoneMatch: '*' }), { status: 413 })
    await store.put(ID, Buffer.alloc(10), { ifNoneMatch: '*' })
    await assert.rejects(store.put(OTHER, Buffer.alloc(1), { ifNoneMatch: '*' }), { status: 507 })
})

test('concurrent writes from the same version: exactly one wins', async t => {
    const store = await createVaultStore({ dir: await tempDir(t) })
    const etag = await store.put(ID, Buffer.from('base'), { ifNoneMatch: '*' })
    const results = await Promise.allSettled(['a', 'b', 'c'].map(text => store.put(ID, Buffer.from(text), { ifMatch: etag })))
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    assert.equal(results.filter(result => result.reason?.status === 412).length, 2)
})

test('sweep removes vaults unused for the TTL; reopening counts what is there', async t => {
    const dir = await tempDir(t)
    const store = await createVaultStore({ dir, ttlMs: 10 * DAY })
    await store.put(ID, Buffer.from('old'), { ifNoneMatch: '*' })
    await store.put(OTHER, Buffer.from('new'), { ifNoneMatch: '*' })
    const aged = new Date(Date.now() - 11 * DAY)
    await utimes(join(dir, createHash('sha256').update(ID).digest('hex')), aged, aged)
    assert.deepEqual((await createVaultStore({ dir })).stats(), { vaults: 2, bytes: 6 })
    assert.equal(await store.sweep(), 1)
    assert.equal(await store.get(ID), null)
    assert.equal((await store.get(OTHER)).data.toString(), 'new')
})

test('API: vault routes over HTTP', async t => {
    const vaults = await createVaultStore({ dir: await tempDir(t) })
    const server = createAppServer({ vaults })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    t.after(() => server.close())
    const base = `http://127.0.0.1:${server.address().port}`
    const origin = { Origin: base }
    const url = `${base}/api/vault`
    const vaultId = { 'X-Vault-Id': ID }
    const get = (headers = vaultId) => fetch(url, { headers })
    const put = (body, headers) => fetch(url, { method: 'PUT', body, headers: { 'Content-Type': 'application/octet-stream', ...origin, ...vaultId, ...headers } })

    assert.equal((await get()).status, 404)
    assert.equal((await get({})).status, 400) // the id is only taken from the header
    assert.equal((await get({ 'X-Vault-Id': 'not-an-id' })).status, 400)
    assert.equal((await fetch(`${url}/${ID}`)).status, 404)
    assert.equal((await get({ ...vaultId, 'Sec-Fetch-Site': 'cross-site' })).status, 403)
    assert.equal((await get({ ...vaultId, 'Sec-Fetch-Site': 'same-site' })).status, 403)
    assert.equal((await get({ ...vaultId, Origin: 'https://evil.example' })).status, 403)
    assert.equal((await get({ ...vaultId, 'Sec-Fetch-Site': 'same-origin', ...origin })).status, 404)
    assert.equal((await put('x', { Origin: 'https://evil.example' , 'If-None-Match': '*' })).status, 403)
    assert.equal((await fetch(url, { method: 'PUT', body: 'x', headers: { ...origin, ...vaultId, 'Content-Type': 'text/plain', 'If-None-Match': '*' } })).status, 415)
    assert.equal((await put('x')).status, 428)
    const created = await put('cipher', { 'If-None-Match': '*' })
    assert.equal(created.status, 200)
    const etag = created.headers.get('etag')
    const read = await get()
    assert.equal(read.status, 200)
    assert.equal(read.headers.get('etag'), etag)
    assert.equal(read.headers.get('cache-control'), 'no-store')
    assert.equal(await read.text(), 'cipher')
    assert.equal((await put('next', { 'If-Match': '"stale"' })).status, 412)
    assert.equal((await put('next', { 'If-Match': etag })).status, 200)
    // Refused from Content-Length before the body is read: a 413, or the socket closes
    // while the client is still sending.
    const tooBig = await put(Buffer.alloc(1024 * 1024 + 1), { 'If-Match': etag }).then(res => res.status, () => 'closed')
    assert.ok(tooBig === 413 || tooBig === 'closed', String(tooBig))
    assert.equal((await fetch(url, { method: 'DELETE', headers: vaultId })).status, 403)
    assert.deepEqual(await (await fetch(url, { method: 'DELETE', headers: { ...origin, ...vaultId } })).json(), { deleted: true })
    assert.equal((await fetch(url, { method: 'POST', headers: { ...origin, ...vaultId } })).status, 405)
})

test('API: one client can create only a few vaults an hour', async t => {
    const vaults = await createVaultStore({ dir: await tempDir(t) })
    const server = createAppServer({ vaults })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    t.after(() => server.close())
    const base = `http://127.0.0.1:${server.address().port}`
    const create = id => fetch(`${base}/api/vault`, {
        method: 'PUT', body: 'cipher',
        headers: { 'Content-Type': 'application/octet-stream', Origin: base, 'X-Vault-Id': id, 'If-None-Match': '*' }
    })
    const ids = ['1', '2', '3', '4'].map(digit => digit.repeat(64))
    const statuses = []
    for (const id of ids) statuses.push((await create(id)).status)
    assert.deepEqual(statuses, [200, 200, 200, 429])
    assert.equal(vaults.stats().vaults, 3)
})

test('API: without a vault store every vault call is 503', async t => {
    const server = createAppServer()
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    t.after(() => server.close())
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/vault`, { headers: { 'X-Vault-Id': ID } })
    assert.equal(res.status, 503)
})
