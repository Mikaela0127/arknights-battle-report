import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { SKLAND_ORIGIN, SklandError, createClient, credFromCode, normalizeCred, readAccountToken, signHeaders, skUserIdFrom } from '../public/skland.js'

// Independent reference: md5(hex(hmac-sha256(token, path + query + timestamp + profile)))
function expectedSign(token, path, query, timestamp) {
    const profile = JSON.stringify({ platform: '1', timestamp, dId: '', vName: '1.21.0' })
    const mac = createHmac('sha256', token || Buffer.alloc(0)).update(path + query + timestamp + profile).digest('hex')
    return createHash('md5').update(mac).digest('hex')
}

test('signature matches an independent Node computation, with and without token', async () => {
    for (const [token, path, query] of [['', '/api/v1/auth/refresh', ''], ['tok-123', '/api/v1/game/garrison/guide/history-log', 'seasonId=act3autochess']]) {
        const headers = await signHeaders(token, path, query, '1765500000')
        assert.equal(headers.sign, expectedSign(token, path, query, '1765500000'))
        assert.deepEqual(Object.keys(headers).sort(), ['dId', 'language', 'platform', 'sign', 'timestamp', 'vName'])
    }
})

test('normalizeCred accepts pasted variants and rejects junk', () => {
    assert.equal(normalizeCred('  abcDEF123  '), 'abcDEF123')
    assert.equal(normalizeCred('"abcDEF123"'), 'abcDEF123')
    assert.equal(normalizeCred("'abc'\n"), 'abc')
    assert.equal(normalizeCred('cred123,token456'), 'cred123')
    assert.equal(normalizeCred('null'), 'null') // syntactically fine; Skland will reject it
    for (const bad of ['', '   ', '""', '中文', 'a"b', ',token']) assert.equal(normalizeCred(bad), '', JSON.stringify(bad))
    assert.equal(normalizeCred('x'.repeat(4097)), '')
})

function fakeSkland(routes) {
    const calls = []
    const fetchImpl = async (url, init) => {
        calls.push({ url, init })
        const { pathname } = new URL(url)
        const handler = routes[pathname]
        if (!handler) throw new TypeError('network')
        const [status, body] = handler(url, init, calls)
        return { status, ok: status >= 200 && status < 300, json: async () => body }
    }
    return { fetchImpl, calls }
}

const refreshOk = () => [200, { code: 0, data: { token: 'tok' } }]

test('roles: refreshes a token, signs, sends the Cred only to Skland, parses roles', async () => {
    const { fetchImpl, calls } = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/game/player/binding': () => [200, { code: 0, data: { list: [
            { appCode: 'other', bindingList: [{ uid: '9' }] },
            { appCode: 'arknights', bindingList: [
                { uid: '111', nickName: 'Doctor', channelName: '官服', isDefault: false },
                { uid: '222', nickName: 'Main', channelName: 'B服', isDefault: true },
                { uid: 'x1' }, { uid: '111', nickName: 'dup' }
            ] }
        ] } }]
    })
    const roles = await createClient('cred-abc', { fetchImpl }).roles()
    assert.deepEqual(roles.map(role => role.uid), ['222', '111'])
    assert.equal(roles[1].name, 'Doctor')
    for (const { url, init } of calls) {
        assert.ok(url.startsWith(SKLAND_ORIGIN + '/'))
        assert.equal(init.headers.cred, 'cred-abc')
        assert.equal(init.credentials, 'omit')
        assert.equal(init.redirect, 'error')
    }
    assert.equal(calls[0].init.headers.token, undefined)
    assert.equal(calls[1].init.headers.token, 'tok')
})

test('history: sends the role header and keeps only records of the season', async () => {
    const { fetchImpl, calls } = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/game/garrison/guide/history-log': () => [200, { code: 0, data: { records: [
            { id: 'a', activityId: 's1' }, { id: 'b', activityId: 's2' }, null
        ] } }]
    })
    const records = await createClient('c', { fetchImpl }).history('123', 's1')
    assert.deepEqual(records.map(record => record.id), ['a'])
    assert.equal(calls[1].init.headers['sk-game-role'], '1_123_0')
    assert.match(calls[1].url, /\?seasonId=s1$/)
})

test('a rejection right after a fresh token is reported without another refresh', async () => {
    let refreshes = 0
    const { fetchImpl } = fakeSkland({
        '/api/v1/auth/refresh': () => { refreshes++; return refreshOk() },
        '/api/v1/game/player/binding': () => [401, { code: 10002, message: 'auth' }]
    })
    await assert.rejects(createClient('c', { fetchImpl }).roles(), error => error instanceof SklandError && error.kind === 'rejected')
    assert.equal(refreshes, 1)
})

test('a rejected cached token is refreshed once, then the call is retried', async () => {
    let refreshes = 0
    let bindings = 0
    const { fetchImpl } = fakeSkland({
        '/api/v1/auth/refresh': () => { refreshes++; return refreshOk() },
        '/api/v1/game/player/binding': () => ++bindings === 2
            ? [401, { code: 10002, message: 'auth' }]
            : [200, { code: 0, data: { list: [] } }]
    })
    const client = createClient('c', { fetchImpl })
    await client.roles() // mints and caches the token
    await client.roles() // cached token rejected: refresh, retry, succeed
    assert.equal(refreshes, 2)
    assert.equal(bindings, 3)
})

test('refresh failures and network errors are classified', async () => {
    const rejected = fakeSkland({ '/api/v1/auth/refresh': () => [200, { code: 10003 }] })
    await assert.rejects(createClient('c', { fetchImpl: rejected.fetchImpl }).roles(), { kind: 'rejected' })
    const offline = fakeSkland({})
    await assert.rejects(createClient('c', { fetchImpl: offline.fetchImpl }).roles(), { kind: 'network' })
    const clock = fakeSkland({ '/api/v1/auth/refresh': () => [200, { code: 10000, message: '请求时间戳异常' }] })
    await assert.rejects(createClient('c', { fetchImpl: clock.fetchImpl }).roles(), { kind: 'signature' })
})

test('createClient refuses a malformed Cred', () => {
    assert.throws(() => createClient(' spaced '), { kind: 'rejected' })
})

test('credFromCode posts the code to Skland and returns only a well-formed Cred', async () => {
    const calls = []
    const answer = body => async (url, options) => {
        calls.push({ url, options })
        return new Response(JSON.stringify(body), { status: 200 })
    }
    assert.equal(await credFromCode('ab+c/d9EF==', { fetchImpl: answer({ code: 0, data: { cred: 'x1' } }) }), 'x1')
    calls.length = 0
    const cred = await credFromCode('grant-code-123', { fetchImpl: answer({ code: 0, data: { cred: 'abcCRED', token: 't' } }), now: () => 1765500000000 })
    assert.equal(cred, 'abcCRED')
    assert.equal(calls[0].url, SKLAND_ORIGIN + '/web/v1/user/auth/generate_cred_by_code')
    assert.deepEqual(JSON.parse(calls[0].options.body), { kind: 1, code: 'grant-code-123' })
    assert.equal(calls[0].options.headers.timestamp, '1765500000')
    assert.equal(calls[0].options.credentials, 'omit')

    await assert.rejects(credFromCode('bad code', { fetchImpl: answer({}) }), { kind: 'rejected' })
    await assert.rejects(credFromCode(undefined, { fetchImpl: answer({}) }), { kind: 'rejected' })
    await assert.rejects(credFromCode('grant-code-123', { fetchImpl: answer({ code: null, data: { cred: 'abc' } }) }), { kind: 'server' })
    await assert.rejects(credFromCode('grant-code-123', { fetchImpl: answer({ code: 10002, message: 'invalid' }) }), { kind: 'rejected' })
    await assert.rejects(credFromCode('grant-code-123', { fetchImpl: answer({ code: 0, data: { cred: 'a"b' } }) }), { kind: 'server' })
    await assert.rejects(credFromCode('grant-code-123', { fetchImpl: async () => { throw new Error('x') } }), { kind: 'network' })
})

test('readAccountToken takes the info page, not a bare string', () => {
    const token = 'Ab+cD/eF12gH34iJ56kL=='
    const page = JSON.stringify({ code: 0, data: { content: token }, msg: '接口调用成功' })
    for (const good of [page, `  ${page}\n`, `Pretty-print\n${page}`, `content:\t"${token}"`, `"content":"${token}",`]) {
        assert.deepEqual(readAccountToken(good), { token }, good)
    }
    for (const signedOut of ['{"message":"Unauthorized","statusCode":401}', '{"status":3,"msg":"登录已过期，请重新登录"}', 'Unauthorized']) {
        assert.deepEqual(readAccountToken(signedOut), { error: 'login' }, signedOut)
    }
    const cred = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6' // a bare Cred must never be taken for a token
    for (const bad of ['', token, `"${token}"`, cred, '{not json', '{"data":{"content":"short"}}', '{"data":{"content":"ab=cd0123456789xyzw"}}']) {
        assert.deepEqual(readAccountToken(bad), { error: 'format' }, bad)
    }
})

test('skUserIdFrom reads the Skland account id from either user endpoint', () => {
    assert.equal(skUserIdFrom({ teenager: { userId: '1234567' } }), '1234567')
    assert.equal(skUserIdFrom({ user: { id: 7654321 } }), '7654321')
    assert.equal(skUserIdFrom({ teenager: { userId: '' }, user: { id: 'abc_9' } }), 'abc_9')
    for (const bad of [null, {}, { teenager: { userId: 'a b' } }, { user: { id: -1 } }, { userId: 'x'.repeat(65) }]) assert.equal(skUserIdFrom(bad), '')
})

test('userId: one teenager lookup per client, cached', async () => {
    const { fetchImpl, calls } = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/user/teenager': () => [200, { code: 0, data: { teenager: { userId: '555' } } }]
    })
    const client = createClient('c', { fetchImpl })
    assert.equal(await client.userId(), '555')
    assert.equal(await client.userId(), '555')
    assert.equal(calls.filter(call => new URL(call.url).pathname === '/api/v1/user/teenager').length, 1)
    assert.equal(calls.some(call => new URL(call.url).pathname === '/api/v1/user/me'), false)
})

test('userId: falls back to /user/me when teenager has no id, and fails without one', async () => {
    const { fetchImpl } = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/user/teenager': () => [200, { code: 0, data: { teenager: {} } }],
        '/api/v1/user/me': () => [200, { code: 0, data: { user: { id: '42' } } }]
    })
    assert.equal(await createClient('c', { fetchImpl }).userId(), '42')
    const none = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/user/teenager': () => [200, { code: 1, message: 'x' }],
        '/api/v1/user/me': () => [200, { code: 0, data: { user: {} } }]
    })
    await assert.rejects(createClient('c', { fetchImpl: none.fetchImpl }).userId(), error => error instanceof SklandError && error.kind === 'server')
})

test('userId: a rejected Cred is not masked by the fallback', async () => {
    const { fetchImpl, calls } = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/user/teenager': () => [401, { code: 10002 }]
    })
    await assert.rejects(createClient('c', { fetchImpl }).userId(), error => error.kind === 'rejected')
    assert.equal(calls.some(call => new URL(call.url).pathname === '/api/v1/user/me'), false)
})

test('rogue: signed query with game uid, Skland user id and theme; role header set', async () => {
    const { fetchImpl, calls } = fakeSkland({
        '/api/v1/auth/refresh': refreshOk,
        '/api/v1/game/arknights/rogue': () => [200, { code: 0, data: { topics: [] } }]
    })
    const data = await createClient('c', { fetchImpl }).rogue('123', '555', 'rogue_4')
    assert.deepEqual(data, { topics: [] })
    const call = calls.at(-1)
    const url = new URL(call.url)
    assert.equal(url.search, '?uid=123&targetUserId=555&topicId=rogue_4')
    assert.equal(call.init.headers['sk-game-role'], '1_123_0')
    assert.equal(call.init.headers.sign, expectedSign('tok', '/api/v1/game/arknights/rogue', 'uid=123&targetUserId=555&topicId=rogue_4', call.init.headers.timestamp))
})

test('rogue: refuses a malformed theme or user id without a request', async () => {
    const { fetchImpl, calls } = fakeSkland({})
    const client = createClient('c', { fetchImpl })
    await assert.rejects(client.rogue('123', '555', 'rogue 4&x=1'), error => error.kind === 'server')
    await assert.rejects(client.rogue('123', '', 'rogue_4'), error => error.kind === 'server')
    assert.equal(calls.length, 0)
})
