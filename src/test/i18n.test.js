import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LANGUAGES, detectLanguage, initialLanguage, translate } from '../public/i18n.js'
import { STRINGS } from '../public/strings.js'

test('detects the language from the browser list', () => {
    assert.equal(detectLanguage(['zh-TW']), 'zh-Hant')
    assert.equal(detectLanguage(['zh-HK', 'en']), 'zh-Hant')
    assert.equal(detectLanguage(['zh-Hant-TW']), 'zh-Hant')
    assert.equal(detectLanguage(['zh-CN']), 'zh-Hans')
    assert.equal(detectLanguage(['zh']), 'zh-Hans')
    assert.equal(detectLanguage(['zh-Hans-HK']), 'zh-Hans')
    assert.equal(detectLanguage(['ja-JP']), 'ja')
    assert.equal(detectLanguage(['fr-FR', 'ja']), 'ja')
    assert.equal(detectLanguage(['fr-FR']), 'en')
    assert.equal(detectLanguage([]), 'en')
})

test('a saved choice wins over the system language; bad values are ignored', () => {
    const storage = value => ({ getItem: () => value })
    assert.equal(initialLanguage(storage('ja'), { languages: ['zh-CN'] }), 'ja')
    assert.equal(initialLanguage(storage('xx'), { languages: ['zh-CN'] }), 'zh-Hans')
    assert.equal(initialLanguage({ getItem() { throw new Error('blocked') } }, { language: 'zh-TW' }), 'zh-Hant')
})

test('all four languages have the same keys and placeholders', () => {
    const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join(',')
    const keys = Object.keys(STRINGS.en).sort()
    for (const { code } of LANGUAGES) {
        assert.deepEqual(Object.keys(STRINGS[code]).sort(), keys, code)
        for (const key of keys) {
            assert.equal(placeholders(STRINGS[code][key]), placeholders(STRINGS.en[key]), `${code} ${key}`)
            assert.ok(STRINGS[code][key].trim(), `${code} ${key} empty`)
        }
    }
})

test('English never repeats the Chinese text of a key', () => {
    const han = /[一-鿿]/
    const copied = Object.keys(STRINGS.en).filter(key => han.test(STRINGS['zh-Hant'][key]) && STRINGS.en[key] === STRINGS['zh-Hant'][key])
    assert.deepEqual(copied, [])
})

test('translate fills placeholders and falls back', () => {
    assert.equal(translate('en', 'archive.count', { n: 3 }), '3 matches stored in this browser.')
    assert.equal(translate('en', 'no.such.key'), 'no.such.key')
})
