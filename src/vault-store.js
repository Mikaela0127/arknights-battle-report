// Storage for recovery-code backups. Each vault is one opaque blob: the browser encrypts
// the archive with a key derived from the player's recovery code before upload, so this
// server never sees a match, a uid or the code. A vault is found by an id that the
// browser also derives from the code; files are named by the id's SHA-256, so a copy of
// the folder alone gives no way to fetch, overwrite or delete a vault.
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, open, readFile, readdir, rename, stat, unlink, utimes } from 'node:fs/promises'
import { join } from 'node:path'

export const VAULT_ID = /^[0-9a-f]{64}$/
const FILE = /^[0-9a-f]{64}$/
const DAY = 24 * 60 * 60_000

export class VaultError extends Error {
    constructor(status, reason) {
        super(reason)
        this.status = status
        this.reason = reason
    }
}

const sha256 = data => createHash('sha256').update(data).digest('hex')
export const etagOf = data => `"${sha256(data).slice(0, 32)}"`

/**
 * Opens (and creates) the vault folder. All changes go through one queue, so two
 * requests never write at once, and each write lands whole (temp file, fsync, rename).
 */
export async function createVaultStore({
    dir, maxBlob = 1024 * 1024, maxVaults = 2000, maxBytes = 512 * 1024 * 1024,
    ttlMs = 180 * DAY, now = Date.now
}) {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const sizes = new Map() // file name → bytes
    for (const name of await readdir(dir)) {
        if (FILE.test(name)) sizes.set(name, (await stat(join(dir, name))).size)
        else if (name.includes('.tmp-')) await unlink(join(dir, name)).catch(() => {}) // left by a crash
    }
    let total = [...sizes.values()].reduce((sum, size) => sum + size, 0)
    let queue = Promise.resolve()
    const serial = task => {
        const run = queue.then(task)
        queue = run.catch(() => {})
        return run
    }
    const fileFor = id => {
        if (!VAULT_ID.test(id)) throw new VaultError(400, 'id')
        return sha256(id)
    }

    async function current(name) {
        try {
            return await readFile(join(dir, name))
        } catch (error) {
            if (error.code === 'ENOENT') return null
            throw error
        }
    }

    async function writeWhole(name, data) {
        const temp = join(dir, `${name}.tmp-${randomBytes(6).toString('hex')}`)
        const handle = await open(temp, 'wx', 0o600)
        try {
            try {
                await handle.writeFile(data)
                await handle.sync()
            } finally {
                await handle.close()
            }
            await rename(temp, join(dir, name))
        } catch (error) {
            await unlink(temp).catch(() => {}) // a full disk must not leave the half-written file
            throw error
        }
    }

    async function remove(name) {
        await unlink(join(dir, name)).catch(error => { if (error.code !== 'ENOENT') throw error })
        total -= sizes.get(name) ?? 0
        sizes.delete(name)
    }

    return {
        /** The vault's blob and ETag, or null. Reading counts as use for expiry. */
        get: id => serial(async () => {
            const name = fileFor(id)
            const data = await current(name)
            if (!data) return null
            const path = join(dir, name)
            const { mtimeMs } = await stat(path)
            if (now() - mtimeMs > DAY) await utimes(path, new Date(now()), new Date(now())).catch(() => {})
            return { data, etag: etagOf(data) }
        }),

        /**
         * Stores data if the condition holds: ifNoneMatch '*' creates a new vault,
         * ifMatch replaces the version the client last saw. Returns the new ETag.
         */
        put: (id, data, { ifMatch = '', ifNoneMatch = '' } = {}) => serial(async () => {
            const name = fileFor(id)
            if (!data.length || data.length > maxBlob) throw new VaultError(413, 'size')
            if (!ifMatch && ifNoneMatch !== '*') throw new VaultError(428, 'condition')
            const old = await current(name)
            if (ifNoneMatch === '*' && old) throw new VaultError(412, 'exists')
            if (ifMatch && (!old || etagOf(old) !== ifMatch)) throw new VaultError(412, 'changed')
            if (!old && sizes.size >= maxVaults) throw new VaultError(507, 'full')
            const before = sizes.get(name) ?? 0
            if (total - before + data.length > maxBytes) throw new VaultError(507, 'full')
            await writeWhole(name, data)
            total += data.length - before
            sizes.set(name, data.length)
            return etagOf(data)
        }),

        /** Deletes the vault; true if there was one. */
        delete: id => serial(async () => {
            const name = fileFor(id)
            if (!sizes.has(name)) return false
            await remove(name)
            return true
        }),

        /** Deletes vaults nobody wrote or read for ttlMs. Returns how many. */
        sweep: () => serial(async () => {
            let removed = 0
            for (const name of [...sizes.keys()]) {
                const info = await stat(join(dir, name)).catch(() => null)
                if (!info || now() - info.mtimeMs > ttlMs) {
                    await remove(name)
                    removed++
                }
            }
            return removed
        }),

        stats: () => ({ vaults: sizes.size, bytes: total })
    }
}
