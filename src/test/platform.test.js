import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSnippet, detectPlatform } from '../public/platform.js'

const ua = {
    chromeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
    chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
    firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
    safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
}

test('detects browser and OS', () => {
    assert.equal(detectPlatform({ userAgent: ua.chromeWin }), 'chromiumWin')
    assert.equal(detectPlatform({ userAgent: ua.edgeWin }), 'chromiumWin')
    assert.equal(detectPlatform({ userAgent: ua.chromeMac }), 'chromiumMac')
    assert.equal(detectPlatform({ userAgent: ua.firefoxLinux }), 'firefoxWin')
    assert.equal(detectPlatform({ userAgent: ua.firefoxMac }), 'firefoxMac')
    assert.equal(detectPlatform({ userAgent: ua.safariMac }), 'safari')
    assert.equal(detectPlatform({ userAgent: ua.safariMac, maxTouchPoints: 5 }), 'mobile') // iPadOS
    assert.equal(detectPlatform({ userAgent: ua.iphone }), 'mobile')
    assert.equal(detectPlatform({ userAgent: ua.android }), 'mobile')
    assert.equal(detectPlatform({ userAgent: '' }), 'chromiumWin')
})

function runSnippet(snippet, stored) {
    const out = { copied: null, log: null, warn: null }
    const run = new Function('copy', 'console', 'localStorage', snippet)
    run(value => { out.copied = value }, { log: m => { out.log = m }, warn: m => { out.warn = m } },
        { getItem: key => key === 'SK_OAUTH_CRED_KEY' ? stored : 'other-key-read' })
    return out
}

test('snippet copies the Cred and prints the success message', () => {
    const out = runSnippet(buildSnippet('ok "quoted") + alert(1) //', 'missing'), 'cred-1')
    assert.deepEqual(out, { copied: 'cred-1', log: 'ok "quoted") + alert(1) //', warn: null })
})

test('snippet warns and copies nothing without a Cred', () => {
    const out = runSnippet(buildSnippet('ok', "找不到 'Cred'\n"), null)
    assert.deepEqual(out, { copied: null, log: null, warn: "找不到 'Cred'\n" })
})

test('snippet reads only the Cred key', () => {
    assert.equal((buildSnippet('a', 'b').match(/localStorage\.getItem/g) || []).length, 1)
    assert.match(buildSnippet('a', 'b'), /getItem\('SK_OAUTH_CRED_KEY'\)/)
    assert.doesNotMatch(buildSnippet('a', 'b'), /fetch|XMLHttpRequest|SK_TOKEN/)
})

test('the snippet stays one line when a message holds U+2028 or U+2029', () => {
    const snippet = buildSnippet('a\u2028b', 'c\u2029d')
    assert.ok(!/[\u2028\u2029\n]/.test(snippet))
})
