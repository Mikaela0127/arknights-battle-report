import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePath, server } from '../server.js'

test('paths cannot leave the public folder', () => {
    assert.match(resolvePath('/'), /public\/index\.html$/)
    assert.match(resolvePath('/app.js?x=1'), /public\/app\.js$/)
    for (const bad of ['/../server.js', '/%2e%2e/server.js', '/..%2fpackage.json', '/%00', '/%E0%A4%A']) {
        const file = resolvePath(bad)
        assert.ok(file === null || !/server\.js|package\.json/.test(file), bad)
    }
})

test('serves pages with security headers and refuses other methods', async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    after(() => server.close())
    const base = `http://127.0.0.1:${server.address().port}`
    const page = await fetch(base + '/')
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-security-policy'), /connect-src 'self' https:\/\/zonai\.skland\.com;/)
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff')
    assert.equal((await fetch(base + '/../server.js')).status, 404)
    assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405)
})
