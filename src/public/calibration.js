// Opt-in anonymous calibration upload: a coarse per-player summary of the stored matches,
// sent to this site's /api/calibration so the radar anchors can rest on more than one
// player. Design and the payload rules: docs/accounts-and-data.md, sections 3 and 4.
// Nothing here reads uids, names, match ids or times into the payload: every value is a
// proportion, a bucket or a coarsened quantile, under keys from fixed lists.

import { SOLO_ROUND_CAP, dayKey, nameIndex, rated, readMatch, synergyPoints } from './report-core.js'

// 2 (2026-12-14): synergy counts 绝技 at half weight (SYNERGY_WEIGHT in report-core.js).
// 3 (2026-12-15): time per round and results split by solo / team, which the radar now
// scores on separate scales; same kinds of figures, so consent stays at version 1.
export const SCHEMA = 3
export const CONSENT_VERSION = 1 // bump when the payload changes: everyone is asked again
export const CONSENT_KEY = 'abr.calib'
export const MIN_RATED = 10 // no upload below this many rated matches
export const MIN_NEW = 5 // new rated matches needed before the next upload
export const UPLOAD_INTERVAL = 7 * 86_400_000 // at most weekly
export const MIN_STRATUM = 3 // fewer values would leak single matches
export const MAX_BODY = 4096 // bytes; the server refuses larger bodies

const DIFFICULTIES = ['FUNNY', 'NORMAL', 'HARD', 'ABYSS', 'FAST']
const MODES = ['SINGLE', 'MULTI']
// Upper bounds the server enforces, per stats key. A stratum holding any value outside
// [0, bound] is left out rather than trimmed, so it is never biased by what was cut.
const BOUNDS = {
    killsPerRound: 500,
    secondsPerRound: 3600,
    activeAlliances: 20,
    topLayer: 200,
    squadQuality: 1,
    squadSize: 30,
    synergy: 100,
    roundsInterrupted: 100
}

// ---------- payload ----------

const difficultyKey = difficulty => (DIFFICULTIES.includes(difficulty) ? difficulty : 'OTHER')
const modeKey = mode => (MODES.includes(mode) ? mode : 'OTHER')

/** Counts as proportions rounded to 2 decimals that sum to exactly 1 (largest remainder). */
export function proportions(counts) {
    const entries = Object.entries(counts)
    const total = entries.reduce((sum, [, n]) => sum + n, 0)
    if (!total) return Object.fromEntries(entries.map(([key]) => [key, 0]))
    const parts = entries.map(([key, n], index) => {
        const exact = n * 100 / total
        return { key, index, units: Math.floor(exact), rest: exact - Math.floor(exact) }
    })
    let left = 100 - parts.reduce((sum, part) => sum + part.units, 0)
    for (const part of [...parts].sort((a, b) => b.rest - a.rest || a.index - b.index)) {
        if (left <= 0) break
        part.units++
        left--
    }
    return Object.fromEntries(parts.map(part => [part.key, part.units / 100]))
}

/** Two significant digits; monotonic, so p25 <= p50 <= p75 survives it. */
// The server refuses non-zero values under 0.01, so tiny ones round to 0 or 0.01.
export const significant = value => (value < 0.005 ? 0 : value < 0.01 ? 0.01 : Number(value.toPrecision(2)))

/** { p25, p50, p75 } coarsened, or null with fewer than 3 values or any out of bounds. */
export function quartiles(values, bound) {
    if (values.length < MIN_STRATUM) return null
    if (!values.every(value => Number.isFinite(value) && value >= 0 && value <= bound)) return null
    const sorted = [...values].sort((a, b) => a - b)
    // Nearest rank, as report-core's calibration() takes its percentiles.
    const at = p => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1) + 0.5))]
    return { p25: significant(at(0.25)), p50: significant(at(0.5)), p75: significant(at(0.75)) }
}

/** Per mode (SINGLE, MULTI), quartiles of the values `pick` returns; OTHER is left out. */
function byMode(games, pick, bound) {
    const out = {}
    for (const mode of MODES) {
        const q = quartiles(games.filter(match => match.mode === mode).map(pick).filter(value => value !== null), bound)
        if (q) out[mode] = q
    }
    return Object.keys(out).length ? out : null
}

/** Result shares per mode with at least MIN_STRATUM matches (possibly empty). */
function resultsByMode(games) {
    const out = {}
    for (const mode of MODES) {
        const list = games.filter(match => match.mode === mode)
        if (list.length < MIN_STRATUM) continue
        out[mode] = proportions({
            cleared: list.filter(match => match.won === true).length,
            interrupted: list.filter(match => match.won === false).length,
            unknown: list.filter(match => match.won === null).length
        })
    }
    return out
}

/** Per difficulty key, quartiles of the values `pick` returns (null values skipped). */
function byDifficulty(games, pick, bound) {
    const groups = new Map()
    for (const match of games) {
        const value = pick(match)
        if (value === null) continue
        const key = difficultyKey(match.difficulty)
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(value)
    }
    const out = {}
    for (const key of [...DIFFICULTIES, 'OTHER']) {
        const q = groups.has(key) ? quartiles(groups.get(key), bound) : null
        if (q) out[key] = q
    }
    return Object.keys(out).length ? out : null
}

function matchTier(n) {
    if (n < 25) return '10-24'
    if (n < 50) return '25-49'
    if (n < 100) return '50-99'
    return '100+'
}

/** Median rated matches per active local day, rounded down, as a bucket. */
function perActiveDay(games) {
    const days = new Map()
    for (const match of games) {
        if (match.end === null) continue
        const key = dayKey(match.end)
        days.set(key, (days.get(key) ?? 0) + 1)
    }
    const counts = [...days.values()].sort((a, b) => a - b)
    if (!counts.length) return '1'
    const middle = Math.floor(counts.length / 2)
    const median = Math.floor(counts.length % 2 ? counts[middle] : (counts[middle - 1] + counts[middle]) / 2)
    if (median <= 1) return '1'
    if (median <= 3) return '2-3'
    if (median <= 7) return '4-7'
    return '8+'
}

/** Mode proportions over SINGLE, MULTI and OTHER (the server accepts no other keys). */
function modeShares(games) {
    const counts = new Map()
    for (const match of games) {
        const key = modeKey(match.mode)
        counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const entries = [...counts].sort((a, b) => a[0].localeCompare(b[0]))
    return proportions(Object.fromEntries(entries))
}

/** Squad quality 0–1, the measure the radar's build axis averages (as in report-core). */
function squadQuality(squad) {
    const mean = values => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null)
    const tier = mean(squad.map(op => op.tier).filter(value => value !== null))
    const merge = mean(squad.map(op => op.merge).filter(value => value !== null))
    const equips = mean(squad.map(op => op.equips))
    const parts = [
        tier === null ? null : (Math.min(Math.max(tier, 1), 6) - 1) / 5,
        merge === null ? null : Math.min(merge, 2) / 2,
        Math.min(equips, 3) / 3
    ].filter(value => value !== null)
    return mean(parts)
}

/** Rated matches (tutorials left out) among stored records. */
export function ratedCount(stored) {
    return rated(readAll(stored)).length
}

const readAll = stored => (Array.isArray(stored) ? stored : [])
    .filter(match => match && typeof match === 'object').map(readMatch)

/**
 * The calibration payload (schema 1) for one player's stored matches, or null below
 * MIN_RATED rated matches. Only own-match figures: teammates' data is never read.
 */
export function calibrationPayload(stored, resources = []) {
    const games = rated(readAll(stored))
    if (games.length < MIN_RATED) return null
    const withRounds = games.filter(match => match.rounds > 0)
    const withBonds = games.filter(match => match.bonds)
    const withSquad = games.filter(match => match.squad)
    // Synergy and squad quality as the radar reads them: outside 极速, whose short runs
    // end before alliances stack and squads merge.
    const developed = games.filter(match => match.difficulty !== 'FAST')
    const charBonds = nameIndex(Array.isArray(resources) ? resources : []).charBonds

    // Fixed key order, so the payload does not show which difficulty was played first.
    const difficulties = {}
    for (const key of [...DIFFICULTIES, 'OTHER']) {
        const n = games.filter(match => difficultyKey(match.difficulty) === key).length
        if (n) difficulties[key] = n
    }
    const killsPerRound = match => (match.kills === null ? null : match.kills / match.rounds)
    const secondsPerRound = match => (match.duration === null ? null : match.duration / match.rounds)
    const values = (list, pick) => list.map(pick).filter(value => value !== null)

    const stats = {
        killsPerRound: quartiles(values(withRounds, killsPerRound), BOUNDS.killsPerRound),
        secondsPerRound: quartiles(values(withRounds, secondsPerRound), BOUNDS.secondsPerRound),
        activeAlliances: quartiles(withBonds.map(match => match.bonds.length), BOUNDS.activeAlliances),
        topLayer: quartiles(withBonds.map(match => Math.max(0, ...match.bonds.map(bond => bond.layer))), BOUNDS.topLayer),
        squadQuality: quartiles(values(developed.filter(match => match.squad), match => squadQuality(match.squad)), BOUNDS.squadQuality),
        squadSize: quartiles(withSquad.map(match => match.squad.length), BOUNDS.squadSize),
        synergy: quartiles(developed.filter(match => match.bonds).map(match => synergyPoints(match, charBonds)), BOUNDS.synergy),
        roundsInterrupted: quartiles(withRounds.filter(match => match.won === false).map(match => match.rounds), BOUNDS.roundsInterrupted),
        secondsPerRoundByDifficulty: byDifficulty(withRounds, secondsPerRound, BOUNDS.secondsPerRound),
        killsPerRoundByDifficulty: byDifficulty(withRounds, killsPerRound, BOUNDS.killsPerRound),
        roundsCleared: byDifficulty(withRounds, match => (match.won === true ? match.rounds : null), BOUNDS.roundsInterrupted),
        // Outside 极速, as the radar's Tempo; solo capped as the radar caps it.
        secondsPerRoundByMode: byMode(withRounds.filter(match => match.difficulty !== 'FAST'),
            match => (match.duration === null ? null : match.mode === 'SINGLE'
                ? Math.min(match.duration / match.rounds, SOLO_ROUND_CAP) : match.duration / match.rounds),
            BOUNDS.secondsPerRound)
    }
    return {
        schema: SCHEMA,
        matchTier: matchTier(games.length),
        perActiveDay: perActiveDay(games),
        modes: modeShares(games),
        difficulties: proportions(difficulties),
        results: proportions({
            cleared: games.filter(match => match.won === true).length,
            interrupted: games.filter(match => match.won === false).length,
            unknown: games.filter(match => match.won === null).length
        }),
        resultsByMode: resultsByMode(games),
        stats: Object.fromEntries(Object.entries(stats).filter(([, value]) => value !== null))
    }
}

// ---------- consent state ----------

const SECRET = /^[0-9a-f]{64}$/
export const validSecret = value => typeof value === 'string' && SECRET.test(value)

/** 32 random bytes as lowercase hex: the key that lets this browser replace or delete its row. */
export function newSecret() {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32))
    return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

/** The stored consent state, cleaned; null when nothing usable is stored. */
export function readConsent(storage) {
    let parsed = null
    try {
        parsed = JSON.parse(storage?.getItem(CONSENT_KEY) ?? 'null')
    } catch {
        return null
    }
    if (!parsed || typeof parsed !== 'object' || !Number.isSafeInteger(parsed.version)) return null
    if (parsed.choice !== 'yes' && parsed.choice !== 'no') return null
    const state = { version: parsed.version, choice: parsed.choice }
    if (validSecret(parsed.secret)) state.secret = parsed.secret
    if (state.secret && Number.isFinite(parsed.lastUpload) && parsed.lastUpload > 0) state.lastUpload = parsed.lastUpload
    if (state.secret && Number.isSafeInteger(parsed.lastCount) && parsed.lastCount >= 0) state.lastCount = parsed.lastCount
    return state
}

export function writeConsent(storage, state) {
    try {
        if (state) storage?.setItem(CONSENT_KEY, JSON.stringify(state))
        else storage?.removeItem(CONSENT_KEY)
    } catch { /* storage blocked: the choice lasts this visit */ }
}

/** True while no choice is stored for the current consent version: the first import waits. */
export const needsConsent = state => !state || state.version !== CONSENT_VERSION || (state.choice !== 'yes' && state.choice !== 'no')

/** Consent given: keep the slot secret if there is one, else make a new one. */
export function agree(state) {
    if (state?.secret && validSecret(state.secret)) {
        const kept = { version: CONSENT_VERSION, choice: 'yes', secret: state.secret }
        if (state.lastUpload) kept.lastUpload = state.lastUpload
        if (state.lastCount !== undefined) kept.lastCount = state.lastCount
        return kept
    }
    return { version: CONSENT_VERSION, choice: 'yes', secret: newSecret() }
}

/** Consent declined or withdrawn; the secret stays until its row is deleted. */
export function decline(state) {
    return state?.secret && validSecret(state.secret)
        ? { version: CONSENT_VERSION, choice: 'no', secret: state.secret }
        : { version: CONSENT_VERSION, choice: 'no' }
}

/**
 * Whether to upload now: consent given for this version, at least MIN_RATED rated
 * matches, and either never uploaded or a week since the last upload with at least
 * MIN_NEW rated matches more than then.
 */
export function shouldUpload(state, count, now) {
    if (needsConsent(state) || state.choice !== 'yes' || !validSecret(state.secret)) return false
    if (!(count >= MIN_RATED)) return false
    if (!state.lastUpload) return true
    return now - state.lastUpload >= UPLOAD_INTERVAL && count - (state.lastCount ?? 0) >= MIN_NEW
}

// ---------- server ----------

export class CalibrationFailure extends Error {
    constructor(kind) {
        super(kind)
        this.kind = kind // 'network' | 'invalid' | 'origin' | 'size' | 'busy' | 'unavailable' | 'full' | 'server'
    }
}

const FAILURES = { 400: 'invalid', 403: 'origin', 413: 'size', 415: 'invalid', 429: 'busy', 503: 'unavailable', 507: 'full' }

/** HTTP calls to this site's /api/calibration. The secret goes in the body, never the URL. */
export function createCalibrationApi(fetchImpl = globalThis.fetch?.bind(globalThis)) {
    const call = async (method, body) => {
        const text = JSON.stringify(body)
        if (new TextEncoder().encode(text).length >= MAX_BODY) throw new CalibrationFailure('size')
        let res
        try {
            res = await fetchImpl('/api/calibration', {
                method, body: text, headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin', cache: 'no-store', redirect: 'error'
            })
        } catch {
            throw new CalibrationFailure('network')
        }
        if (!res.ok) throw new CalibrationFailure(FAILURES[res.status] ?? 'server')
        return res.json().catch(() => null)
    }
    return {
        /** Replaces this slot's row with the payload. */
        async upload(secret, payload) {
            if (!validSecret(secret)) throw new CalibrationFailure('invalid')
            const data = await call('POST', { secret, payload })
            if (data?.ok !== true) throw new CalibrationFailure('server')
        },
        /** Deletes this slot's row; true if there was one. */
        async remove(secret) {
            if (!validSecret(secret)) throw new CalibrationFailure('invalid')
            const data = await call('DELETE', { secret })
            if (typeof data?.deleted !== 'boolean') throw new CalibrationFailure('server')
            return data.deleted
        }
    }
}
