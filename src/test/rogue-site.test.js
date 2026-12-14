import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LANGUAGES } from '../public/i18n.js'
import { STRINGS } from '../public/strings.js'
import { ROGUE_STRINGS, rogueTranslate } from '../public/rogue/rogue-strings.js'

const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join(',')

test('rogue site: all four languages have the same keys and placeholders', () => {
    const keys = Object.keys(ROGUE_STRINGS.en).sort()
    for (const { code } of LANGUAGES) {
        assert.deepEqual(Object.keys(ROGUE_STRINGS[code]).sort(), keys, code)
        for (const key of keys) {
            assert.equal(placeholders(ROGUE_STRINGS[code][key]), placeholders(ROGUE_STRINGS.en[key]), `${code} ${key}`)
            assert.ok(ROGUE_STRINGS[code][key].trim(), `${code} ${key} empty`)
        }
    }
})

test('rogue site: a key that replaces a shared one keeps its placeholders', () => {
    for (const key of Object.keys(ROGUE_STRINGS.en).filter(key => key in STRINGS.en)) {
        assert.equal(placeholders(ROGUE_STRINGS.en[key]), placeholders(STRINGS.en[key]), key)
    }
})

test('rogue site: English never repeats the Chinese text of a key', () => {
    const han = /[一-鿿]/
    const copied = Object.keys(ROGUE_STRINGS.en)
        .filter(key => han.test(ROGUE_STRINGS['zh-Hant'][key]) && ROGUE_STRINGS.en[key] === ROGUE_STRINGS['zh-Hant'][key])
    assert.deepEqual(copied, [])
})

test('rogue site: every text key in the page and the scripts has a translation', () => {
    const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
    const page = read('../public/rogue/index.html')
    const scripts = read('../public/rogue/app.js') + read('../public/rogue/view.js')
    const keys = new Set([
        ...[...page.matchAll(/data-i18n(?:-label|-placeholder)?="([^"]+)"/g)].map(match => match[1]),
        ...[...scripts.matchAll(/\bt\('([a-zA-Z0-9.]+)'/g)].map(match => match[1])
    ])
    assert.ok(keys.size > 40)
    for (const { code } of LANGUAGES) {
        for (const key of keys) assert.ok(ROGUE_STRINGS[code][key] ?? STRINGS[code][key], `${code} ${key}`)
    }
})

test('rogue site: this site wins, then the shared text, then English, then the key', () => {
    assert.equal(rogueTranslate('en', 'app.title'), 'Integrated Strategies Report')
    assert.equal(rogueTranslate('ja', 'roles.uid', { uid: 7 }), STRINGS.ja['roles.uid'].replace('{uid}', '7'))
    assert.equal(rogueTranslate('xx', 'rogue.runs', { n: 2 }), '2 runs')
    assert.equal(rogueTranslate('en', 'no.such.key'), 'no.such.key')
})
