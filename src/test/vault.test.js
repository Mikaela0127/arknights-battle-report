import { test } from 'node:test'
import assert from 'node:assert/strict'
import { VaultFailure, createVaultApi, deriveVault, formatRecoveryCode, newRecoveryCode, readRecoveryCode, seal, unseal } from '../public/vault.js'

test('a new code reads back, in any case and with O/I/L typos', async () => {
    const code = await newRecoveryCode()
    assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/)
    const seed = await readRecoveryCode(code)
    assert.equal(seed.length, 15)
    assert.equal(await formatRecoveryCode(seed), code)
    const sloppy = ` ${code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l')} `
    assert.deepEqual(await readRecoveryCode(sloppy), seed)
})

test('a mistyped or truncated code is refused', async () => {
    // A fixed seed: with a random one, the check misses about 1 typo in 65,536.
    const code = await formatRecoveryCode(new Uint8Array(15).fill(7))
    const plain = code.replace(/-/g, '')
    const swapped = plain.slice(0, 5) + (plain[5] === 'A' ? 'B' : 'A') + plain.slice(6)
    assert.equal(await readRecoveryCode(swapped), null)
    assert.equal(await readRecoveryCode(plain.slice(0, -1)), null)
    // The last character holds one data bit and four zero bits; changing a zero bit is caught.
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
    const last = alphabet[alphabet.indexOf(plain.at(-1)) ^ 1]
    assert.equal(await readRecoveryCode(plain.slice(0, -1) + last), null)
    assert.equal(await readRecoveryCode(plain + '0'), null)
    assert.equal(await readRecoveryCode('U'.repeat(28)), null)
    assert.equal(await readRecoveryCode(''), null)
})

test('the same seed gives the same vault; another seed another one', async () => {
    const seed = await readRecoveryCode(await newRecoveryCode())
    const a = await deriveVault(seed)
    const b = await deriveVault(seed.slice())
    const other = await deriveVault(await readRecoveryCode(await newRecoveryCode()))
    assert.match(a.id, /^[0-9a-f]{64}$/)
    assert.equal(a.id, b.id)
    assert.notEqual(a.id, other.id)
})

test('seal and unseal round-trip; wrong key, wrong id or changed bytes fail', async () => {
    const vault = await deriveVault(await readRecoveryCode(await newRecoveryCode()))
    const value = { format: 'x', matches: [{ uid: '1', id: 'm', raw: { text: '中文' } }] }
    const sealed = await seal(vault, value)
    assert.deepEqual(await unseal(vault, sealed), value)
    const twice = await seal(vault, value)
    assert.notDeepEqual(twice, sealed) // fresh IV each time
    const other = await deriveVault(await readRecoveryCode(await newRecoveryCode()))
    await assert.rejects(unseal(other, sealed))
    await assert.rejects(unseal({ id: other.id, key: vault.key }, sealed))
    const changed = sealed.slice()
    changed[changed.length - 1] ^= 1
    await assert.rejects(unseal(vault, changed))
    const format = sealed.slice()
    format[0] = 2
    await assert.rejects(unseal(vault, format))
})

test('the API maps statuses and sends the right condition', async () => {
    const calls = []
    const reply = (status, headers = {}) => async (url, init) => {
        calls.push({ url, init })
        return new Response(status === 200 ? new Uint8Array([1, 2]) : null, { status, headers })
    }
    let api = createVaultApi(reply(404))
    assert.equal(await api.pull('ab'), null)
    assert.equal(calls.at(-1).url, '/api/vault') // the id never goes in the URL
    assert.equal(calls.at(-1).init.headers['X-Vault-Id'], 'ab')
    api = createVaultApi(reply(200, { etag: '"e1"' }))
    assert.deepEqual(await api.pull('ab'), { bytes: new Uint8Array([1, 2]), etag: '"e1"' })
    assert.equal(await api.push('ab', new Uint8Array([1]), ''), '"e1"')
    assert.equal(calls.at(-1).init.headers['If-None-Match'], '*')
    await api.push('ab', new Uint8Array([1]), '"e0"')
    assert.equal(calls.at(-1).init.headers['If-Match'], '"e0"')
    api = createVaultApi(reply(404))
    await assert.rejects(api.push('ab', new Uint8Array([1]), ''), VaultFailure)
    api = createVaultApi(reply(412))
    await assert.rejects(api.push('ab', new Uint8Array([1]), '"e0"'), { kind: 'conflict' })
    api = createVaultApi(reply(429))
    await assert.rejects(api.remove('ab'), { kind: 'busy' })
    api = createVaultApi(async () => { throw new TypeError('offline') })
    await assert.rejects(api.pull('ab'), { kind: 'network' })
})
