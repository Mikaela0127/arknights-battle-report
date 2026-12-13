import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wrap } from '../public/share-card.js'

// Every character is 10 units wide.
const ctx = { measureText: text => ({ width: [...text].length * 10 }) }

test('wrap breaks CJK anywhere but keeps closing punctuation with its character', () => {
    assert.deepEqual(wrap(ctx, '你更常獨自出戰，按自己的節奏', 70), ['你更常獨自出', '戰，按自己的節', '奏'])
})

test('wrap breaks other scripts between words', () => {
    assert.deepEqual(wrap(ctx, 'You mostly play solo and set your pace', 160), ['You mostly play', 'solo and set', 'your pace'])
})

test('wrap keeps an over-long word whole and drops empty input', () => {
    assert.deepEqual(wrap(ctx, 'Supercalifragilistic word', 100), ['Supercalifragilistic', 'word'])
    assert.deepEqual(wrap(ctx, '   ', 100), [])
})
