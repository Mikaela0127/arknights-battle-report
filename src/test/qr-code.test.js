import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { capacity, encodeQr, qrPath } from '../public/qr-code.js'

const fingerprint = ({ modules }) =>
    createHash('sha256').update(modules.map(row => Array.from(row).join('')).join('\n')).digest('hex')

// Expected matrices come from an independent encoder (qrcode 1.5.4, byte mode, level M,
// mask forced); all 8 masks of 8 texts across versions 1-6 matched when this was written.
test('matrices match an independent encoder', () => {
    const cases = [
        ['hypergryph://scan_login?scanId=0123456789abcdef0123456789abcdef', 6, 5,
            '7a24e4f652394faea8542a87741e0f9c06d8f7d98fab4c006203276e35d9e855'],
        ['中文測試二維碼', 3, 2, 'cd0df6c193340a1784840d27beba5d80906a4097e16b92856dd57ffb8287183d'],
        ['y'.repeat(106), 0, 6, '7a8f7e43035551bf9793b06b617cc80c1782d291d88f1126ef4c27a8ee8791e2']
    ]
    for (const [text, mask, version, hash] of cases) {
        const qr = encodeQr(text, { mask })
        assert.equal(qr.version, version)
        assert.equal(qr.size, version * 4 + 17)
        assert.equal(fingerprint(qr), hash, text.slice(0, 12))
    }
})

test('picks the smallest version and a mask, refuses long text', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6].map(capacity), [14, 26, 42, 62, 84, 106])
    assert.equal(encodeQr('x'.repeat(14)).version, 1)
    assert.equal(encodeQr('x'.repeat(15)).version, 2)
    const qr = encodeQr('hypergryph://scan_login?scanId=' + 'f'.repeat(32))
    assert.ok(qr.mask >= 0 && qr.mask < 8)
    assert.throws(() => encodeQr('x'.repeat(107)), RangeError)
})

test('path draws one square per dark module inside the quiet zone', () => {
    const qr = encodeQr('A', { mask: 0 })
    const dark = qr.modules.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0)
    const path = qrPath(qr)
    assert.equal(path.split('M').length - 1, dark)
    assert.match(path, /^M4 4h1v1h-1z/) // top-left finder corner, offset by 4
})
