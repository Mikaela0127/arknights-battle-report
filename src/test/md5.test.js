import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { md5Hex } from '../public/md5.js'

const nodeMd5 = text => createHash('md5').update(Buffer.from(text, 'utf8')).digest('hex')

test('matches RFC 1321 test suite', () => {
    assert.equal(md5Hex(''), 'd41d8cd98f00b204e9800998ecf8427e')
    assert.equal(md5Hex('abc'), '900150983cd24fb0d6963f7d28e17f72')
    assert.equal(md5Hex('message digest'), 'f96b697d7cb7938d525a2f31aaf161d0')
})

test('matches node:crypto across lengths and non-ASCII text', () => {
    for (let length = 0; length <= 200; length++) {
        const text = Array.from({ length }, (_, i) => String.fromCharCode(33 + ((i * 7 + length) % 94))).join('')
        assert.equal(md5Hex(text), nodeMd5(text), `length ${length}`)
    }
    for (const text of ['卫戍协议', '衛戍協議 ⌘⌥J', '😀'.repeat(40)]) assert.equal(md5Hex(text), nodeMd5(text))
})
