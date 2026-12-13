// Storage for anonymous calibration uploads: one JSON map file (calibration.json) keyed
// by slot = SHA-256(submission secret). The secret stays in the player's browser and is
// never stored, so a copy of the file alone cannot overwrite or delete anyone's row.
// Each row keeps only the payload and a server-set 'YYYY-MM' used for expiry: no secret,
// no address, no User-Agent, no exact time.
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, open, readFile, readdir, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { SECRET, canonicalPayload, validatePayload } from './calibration-validate.js'

const FILE = 'calibration.json'
const SLOT = /^[0-9a-f]{64}$/
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/

export class CalibrationError extends Error {
    constructor(status, reason) {
        super(reason)
        this.status = status
        this.reason = reason
    }
}

const sha256 = data => createHash('sha256').update(data).digest('hex')
const monthOf = time => new Date(time).toISOString().slice(0, 7)
const monthIndex = month => {
    const [, year, number] = MONTH.exec(month)
    return Number(year) * 12 + Number(number) - 1
}

/**
 * Opens (and creates) the calibration folder and loads the map. All changes go through
 * one queue, so two requests never write at once, and each write lands whole (temp
 * file, fsync, rename). A file that cannot be read as a map is an error, never
 * silently replaced; a row in it without a valid slot and month cannot expire, so it
 * is dropped on load and gone at the next write.
 */
export async function createCalibrationStore({ dir, maxSlots = 5000, retentionMonths = 6, now = Date.now }) {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    for (const name of await readdir(dir)) {
        if (name.startsWith(`${FILE}.tmp-`)) await unlink(join(dir, name)).catch(() => {}) // left by a crash
    }
    const rows = new Map() // slot → { month, payload }
    let text = null
    try {
        text = await readFile(join(dir, FILE), 'utf8')
    } catch (error) {
        if (error.code !== 'ENOENT') throw error
    }
    if (text !== null) {
        const saved = JSON.parse(text)
        if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) throw new Error(`${FILE} is not a map`)
        for (const [slot, row] of Object.entries(saved)) {
            if (SLOT.test(slot) && row && typeof row === 'object' && typeof row.month === 'string' && MONTH.test(row.month)) {
                rows.set(slot, { month: row.month, payload: row.payload })
            }
        }
    }

    let queue = Promise.resolve()
    const serial = task => {
        const run = queue.then(task)
        queue = run.catch(() => {})
        return run
    }
    const slotFor = secret => {
        if (typeof secret !== 'string' || !SECRET.test(secret)) throw new CalibrationError(400, 'secret')
        return sha256(secret)
    }

    async function save() {
        // Sorted by slot, so the file does not show the order rows were written in.
        const data = JSON.stringify(Object.fromEntries([...rows].sort(([a], [b]) => (a < b ? -1 : 1))))
        const temp = join(dir, `${FILE}.tmp-${randomBytes(6).toString('hex')}`)
        const handle = await open(temp, 'wx', 0o600)
        try {
            try {
                await handle.writeFile(data)
                await handle.sync()
            } finally {
                await handle.close()
            }
            await rename(temp, join(dir, FILE))
        } catch (error) {
            await unlink(temp).catch(() => {}) // a full disk must not leave the half-written file
            throw error
        }
    }

    /** Applies change to the map and saves; puts the map back if the save fails. */
    async function commit(slot, next) {
        const before = rows.get(slot)
        if (next) rows.set(slot, next)
        else rows.delete(slot)
        try {
            await save()
        } catch (error) {
            if (before) rows.set(slot, before)
            else rows.delete(slot)
            throw error
        }
    }

    return {
        /** Stores the payload in the secret's slot, replacing any earlier upload. */
        put: (secret, payload) => serial(async () => {
            const slot = slotFor(secret)
            if (!validatePayload(payload)) throw new CalibrationError(400, 'payload')
            if (!rows.has(slot) && rows.size >= maxSlots) throw new CalibrationError(507, 'full')
            await commit(slot, { month: monthOf(now()), payload: canonicalPayload(payload) })
        }),

        /** Deletes the secret's row; true if there was one. */
        delete: secret => serial(async () => {
            const slot = slotFor(secret)
            if (!rows.has(slot)) return false
            await commit(slot, null)
            return true
        }),

        /**
         * Removes rows from retentionMonths or more calendar months ago: a row written
         * in January goes at the first sweep in July. Returns how many.
         */
        sweep: () => serial(async () => {
            const current = monthIndex(monthOf(now()))
            const expired = [...rows].filter(([, row]) => current - monthIndex(row.month) >= retentionMonths)
            if (!expired.length) return 0
            for (const [slot] of expired) rows.delete(slot)
            try {
                await save()
            } catch (error) {
                for (const [slot, row] of expired) rows.set(slot, row)
                throw error
            }
            return expired.length
        }),

        stats: () => ({ slots: rows.size })
    }
}
