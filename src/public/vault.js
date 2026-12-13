// Recovery-code backup. The code is 120 random bits plus a 16-bit check; everything else is derived from it
// in the browser: the vault id the server files the backup under, and the AES-256-GCM
// key the archive is encrypted with before upload. The server holds only ciphertext and
// cannot read, recover or reset a code. Lose the code, lose the backup.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford base32: no I, L, O, U
const SEED_BYTES = 15
const CHECK_BYTES = 2 // a typo slips through about once in 65,536
const CODE_CHARS = 28 // 17 bytes = 136 bits → 28 characters
const FORMAT = 1
const IV_BYTES = 12
export const MAX_SEALED = 1024 * 1024 // the server's limit; a year of matches is well under 100 KB

const encoder = new TextEncoder()
const subtle = () => globalThis.crypto.subtle

async function checkBytes(seed) {
    return [...new Uint8Array(await subtle().digest('SHA-256', seed)).slice(0, CHECK_BYTES)]
}

function toBase32(bytes) {
    let bits = 0
    let value = 0
    let out = ''
    for (const byte of bytes) {
        value = (value << 8) | byte
        bits += 8
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31]
            bits -= 5
        }
        value &= (1 << bits) - 1
    }
    if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
    return out
}

function fromBase32(text) {
    let bits = 0
    let value = 0
    const out = []
    for (const char of text) {
        const digit = ALPHABET.indexOf(char)
        if (digit < 0) return null
        value = (value << 5) | digit
        bits += 5
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255)
            bits -= 8
        }
        value &= (1 << bits) - 1
    }
    // 28 characters carry 140 bits for 136: the 4 left over must be zero, so a typo in
    // the last character cannot pass unnoticed.
    return value === 0 ? Uint8Array.from(out) : null
}

/** A new code, shown in groups of four: XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX. */
export async function newRecoveryCode() {
    const seed = globalThis.crypto.getRandomValues(new Uint8Array(SEED_BYTES))
    const chars = toBase32([...seed, ...await checkBytes(seed)])
    return chars.match(/.{4}/g).join('-')
}

/**
 * The seed in a typed or pasted code, or null if it is not a valid code. Case, spaces
 * and dashes do not matter, and the letters O, I and L are read as 0, 1 and 1.
 */
export async function readRecoveryCode(text) {
    const chars = String(text ?? '').toUpperCase().replace(/[\s-]/g, '')
        .replace(/O/g, '0').replace(/[IL]/g, '1')
    if (chars.length !== CODE_CHARS) return null
    const bytes = fromBase32(chars)
    if (!bytes || bytes.length < SEED_BYTES + CHECK_BYTES) return null
    const seed = bytes.slice(0, SEED_BYTES)
    const check = await checkBytes(seed)
    return check.every((byte, index) => bytes[SEED_BYTES + index] === byte) ? seed : null
}

/** The code in its display form, from a valid seed. */
export async function formatRecoveryCode(seed) {
    return toBase32([...seed, ...await checkBytes(seed)]).match(/.{4}/g).join('-')
}

/** The vault id (hex) and encryption key for a seed. */
export async function deriveVault(seed) {
    const base = await subtle().importKey('raw', seed, 'HKDF', false, ['deriveBits', 'deriveKey'])
    const params = info => ({ name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('arknights-battle-report vault v1'), info: encoder.encode(info) })
    const idBits = await subtle().deriveBits(params('id'), base, 256)
    const key = await subtle().deriveKey(params('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const id = [...new Uint8Array(idBits)].map(byte => byte.toString(16).padStart(2, '0')).join('')
    return { id, key }
}

const MAX_PLAIN = 64 * 1024 * 1024 // a backup from someone else's code must not exhaust the tab

async function gzip(bytes, direction) {
    const stream = new Blob([bytes]).stream().pipeThrough(direction === 'in' ? new CompressionStream('gzip') : new DecompressionStream('gzip'))
    const reader = stream.getReader()
    const parts = []
    let size = 0
    for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        if (size > MAX_PLAIN) {
            await reader.cancel()
            throw new Error('vault too large')
        }
        parts.push(value)
    }
    const out = new Uint8Array(size)
    let offset = 0
    for (const part of parts) {
        out.set(part, offset)
        offset += part.length
    }
    return out
}

// Binds the format byte and the vault id to the ciphertext.
const aad = id => Uint8Array.from([FORMAT, ...encoder.encode(id)])

/** Encrypts a JSON value for the vault: format byte, IV, then AES-GCM(gzip(JSON)). */
export async function seal({ id, key }, value) {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES))
    const plain = await gzip(encoder.encode(JSON.stringify(value)), 'in')
    const cipher = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad(id) }, key, plain))
    const out = new Uint8Array(1 + IV_BYTES + cipher.length)
    out[0] = FORMAT
    out.set(iv, 1)
    out.set(cipher, 1 + IV_BYTES)
    return out
}

/** Decrypts what seal made; throws if the key is wrong or the data was changed. */
export async function unseal({ id, key }, bytes) {
    if (bytes.length <= 1 + IV_BYTES || bytes[0] !== FORMAT) throw new Error('vault format')
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: bytes.slice(1, 1 + IV_BYTES), additionalData: aad(id) },
        key, bytes.slice(1 + IV_BYTES))
    return JSON.parse(new TextDecoder().decode(await gzip(new Uint8Array(plain), 'out')))
}

export class VaultFailure extends Error {
    constructor(kind) {
        super(kind)
        this.kind = kind // 'network' | 'conflict' | 'full' | 'busy' | 'unavailable' | 'size' | 'server'
    }
}

/**
 * HTTP calls to this site's /api/vault. The id goes in a header, not the URL: it is the
 * only key to a vault, and URLs end up in access logs.
 */
export function createVaultApi(fetchImpl = globalThis.fetch.bind(globalThis)) {
    const call = async (id, init, missingOk = false) => {
        let res
        try {
            res = await fetchImpl('/api/vault', { cache: 'no-store', ...init, headers: { ...init.headers, 'X-Vault-Id': id } })
        } catch {
            throw new VaultFailure('network')
        }
        if (res.ok || (missingOk && res.status === 404)) return res
        throw new VaultFailure({ 412: 'conflict', 413: 'size', 429: 'busy', 503: 'unavailable', 507: 'full' }[res.status] ?? 'server')
    }
    return {
        /** { bytes, etag } or null if there is no backup under this id. */
        async pull(id) {
            const res = await call(id, {}, true)
            if (res.status === 404) return null
            return { bytes: new Uint8Array(await res.arrayBuffer()), etag: res.headers.get('etag') ?? '' }
        },
        /** Uploads; etag '' creates a new vault. Returns the new ETag. */
        async push(id, bytes, etag) {
            const res = await call(id, {
                method: 'PUT', body: bytes,
                headers: { 'Content-Type': 'application/octet-stream', ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }) }
            })
            return res.headers.get('etag') ?? ''
        },
        async remove(id) {
            await call(id, { method: 'DELETE' }, true)
        }
    }
}
