// Strict check of an anonymous calibration upload (payload schema 1). The browser sends
// only coarse, player-level aggregates; anything outside the schema is refused, so an
// old or modified client cannot slip in identifying fields or impossible values.
// See docs/accounts-and-data.md, section 3.

/** A submission secret: 256 random bits as lowercase hex. Only its SHA-256 is stored. */
export const SECRET = /^[0-9a-f]{64}$/

// 1: original; 2 (2026-12-14): synergy counts 绝技 at half weight; 3 (2026-12-15): time
// per round and results split by solo / team (`secondsPerRoundByMode`, `resultsByMode`).
// All are accepted.
export const SCHEMAS = new Set([1, 2, 3])
const MATCH_TIERS = new Set(['10-24', '25-49', '50-99', '100+'])
const PER_ACTIVE_DAY = new Set(['1', '2-3', '4-7', '8+'])
const DIFFICULTIES = new Set(['FUNNY', 'NORMAL', 'HARD', 'ABYSS', 'FAST', 'OTHER'])
const RESULTS = ['cleared', 'interrupted', 'unknown']
// A closed list: free-form keys would let a modified client store arbitrary text.
const MODES = new Set(['SINGLE', 'MULTI', 'OTHER'])
const TOP_KEYS = ['schema', 'matchTier', 'perActiveDay', 'modes', 'difficulties', 'results', 'stats']
const TOP_KEYS_3 = [...TOP_KEYS, 'resultsByMode']
// Modes with their own strata (schema 3): OTHER has none.
const SPLIT_MODES = new Set(['SINGLE', 'MULTI'])
const QUARTILES = ['p25', 'p50', 'p75']
const SUM_TOLERANCE = 0.02
// Float noise from rounding is around 1e-15; anything larger is an unrounded value.
const EPSILON = 1e-12

// Inclusive upper bounds, from what the game allows.
const STAT_BOUNDS = {
    killsPerRound: 500,
    secondsPerRound: 3600,
    activeAlliances: 20,
    topLayer: 200,
    squadQuality: 1, // a 0–1 score
    squadSize: 30,
    synergy: 100,
    roundsInterrupted: 100
}
// Per-difficulty strata and the bound each of their quartile sets takes.
const STAT_BY_DIFFICULTY = {
    secondsPerRoundByDifficulty: STAT_BOUNDS.secondsPerRound,
    killsPerRoundByDifficulty: STAT_BOUNDS.killsPerRound,
    roundsCleared: STAT_BOUNDS.roundsInterrupted
}

// Per-mode strata (schema 3 only) and the bound per mode: solo time per round is capped at
// 600 s by the client (SOLO_ROUND_CAP in report-core.js), so nothing above it is accepted.
const STAT_BY_MODE = { secondsPerRoundByMode: { SINGLE: 600, MULTI: STAT_BOUNDS.secondsPerRound } }

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype
const isNumber = value => typeof value === 'number' && Number.isFinite(value)
const hasOnly = (object, allowed) => Object.keys(object).every(key => allowed.has(key))
const hasExactly = (object, keys) => {
    const own = Object.keys(object)
    return own.length === keys.length && keys.every(key => Object.hasOwn(object, key))
}

/** A proportion: in [0, 1] and rounded to 2 decimals (float noise tolerated). */
function isProportion(value) {
    if (!isNumber(value) || value < 0 || value > 1) return false
    return Math.abs(value * 100 - Math.round(value * 100)) <= 100 * EPSILON
}

/** A non-negative number with at most 2 significant digits (float noise tolerated). */
function isCoarse(value) {
    if (!isNumber(value) || value < 0) return false
    if (value === 0) return true
    if (value < 0.01) return false // no game figure is that small; such values could carry hidden bits
    return Math.abs(value - Number(value.toPrecision(2))) <= value * EPSILON
}

/** Values of a proportion map: each a proportion, together 1 within the tolerance. */
function proportions(object) {
    const values = Object.values(object)
    if (!values.every(isProportion)) return false
    const sum = values.reduce((total, value) => total + value, 0)
    return Math.abs(sum - 1) <= SUM_TOLERANCE + EPSILON
}

function quartiles(q, bound) {
    if (!isRecord(q) || !hasExactly(q, QUARTILES)) return false
    const [p25, p50, p75] = QUARTILES.map(key => q[key])
    return [p25, p50, p75].every(isCoarse) && p25 <= p50 && p50 <= p75 && p75 <= bound
}

/** Why the payload is refused, or null when it is valid. */
export function payloadProblem(p) {
    if (!isRecord(p)) return 'not an object'
    if (!SCHEMAS.has(p.schema)) return 'schema'
    if (!hasExactly(p, p.schema >= 3 ? TOP_KEYS_3 : TOP_KEYS)) return 'keys'
    if (!MATCH_TIERS.has(p.matchTier)) return 'matchTier'
    if (!PER_ACTIVE_DAY.has(p.perActiveDay)) return 'perActiveDay'

    const { modes, difficulties, results, stats } = p
    if (!isRecord(modes)) return 'modes'
    const modeKeys = Object.keys(modes)
    if (modeKeys.length < 1 || !modeKeys.every(key => MODES.has(key))) return 'modes'
    if (!proportions(modes)) return 'modes'

    if (!isRecord(difficulties)) return 'difficulties'
    const difficultyKeys = Object.keys(difficulties)
    if (difficultyKeys.length < 1 || !hasOnly(difficulties, DIFFICULTIES)) return 'difficulties'
    if (!proportions(difficulties)) return 'difficulties'

    if (!isRecord(results) || !hasExactly(results, RESULTS) || !proportions(results)) return 'results'
    if (p.schema >= 3) {
        const split = p.resultsByMode
        if (!isRecord(split) || !hasOnly(split, SPLIT_MODES)) return 'resultsByMode'
        for (const value of Object.values(split)) {
            if (!isRecord(value) || !hasExactly(value, RESULTS) || !proportions(value)) return 'resultsByMode'
        }
    }

    if (!isRecord(stats)) return 'stats'
    for (const [key, value] of Object.entries(stats)) {
        if (Object.hasOwn(STAT_BOUNDS, key)) {
            if (!quartiles(value, STAT_BOUNDS[key])) return `stats.${key}`
        } else if (Object.hasOwn(STAT_BY_DIFFICULTY, key)) {
            if (!isRecord(value)) return `stats.${key}`
            const keys = Object.keys(value)
            if (keys.length < 1 || !hasOnly(value, DIFFICULTIES)) return `stats.${key}`
            if (!keys.every(difficulty => quartiles(value[difficulty], STAT_BY_DIFFICULTY[key]))) return `stats.${key}`
        } else if (p.schema >= 3 && Object.hasOwn(STAT_BY_MODE, key)) {
            if (!isRecord(value)) return `stats.${key}`
            const keys = Object.keys(value)
            if (keys.length < 1 || !hasOnly(value, SPLIT_MODES)) return `stats.${key}`
            if (!keys.every(mode => quartiles(value[mode], STAT_BY_MODE[key][mode]))) return `stats.${key}`
        } else {
            return 'stats keys'
        }
    }
    return null
}

/** True when p is a valid schema-1 calibration payload. */
export function validatePayload(p) {
    return payloadProblem(p) === null
}

const snapProportion = value => Math.round(value * 100) / 100 || 0 // never -0
const snapCoarse = value => value === 0 ? 0 : Number(value.toPrecision(2))
// Keys come out sorted, so the order a client sent them in cannot carry hidden data.
const sortedEntries = object => Object.entries(object).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
const snapMap = (object, snap) => Object.fromEntries(sortedEntries(object).map(([key, value]) => [key, snap(value)]))
const snapQuartiles = q => Object.fromEntries(QUARTILES.map(key => [key, snapCoarse(q[key])]))

/**
 * A fresh copy of a valid payload with every number snapped to the rounding the
 * schema asks for, so the float noise the check tolerates cannot carry extra digits
 * into storage. Call only after validatePayload(p) is true.
 */
export function canonicalPayload(p) {
    const stats = {}
    for (const [key, value] of sortedEntries(p.stats)) {
        stats[key] = Object.hasOwn(STAT_BOUNDS, key) ? snapQuartiles(value) : snapMap(value, snapQuartiles)
    }
    const out = {
        schema: p.schema,
        matchTier: p.matchTier,
        perActiveDay: p.perActiveDay,
        modes: snapMap(p.modes, snapProportion),
        difficulties: snapMap(p.difficulties, snapProportion),
        results: snapMap(p.results, snapProportion),
        stats
    }
    if (p.schema >= 3) {
        out.resultsByMode = Object.fromEntries(sortedEntries(p.resultsByMode).map(([mode, value]) => [mode, snapMap(value, snapProportion)]))
    }
    return out
}
