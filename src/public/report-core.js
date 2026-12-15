// Home-page report: pure functions from stored matches to the figures the page draws.
// Design and the meaning of every measure: docs/report-design.md.

const DAY = 86_400_000
export const MIN_SAMPLE = 10
export const RANGES = ['week', 'month', 'season', 'year', 'all']
import { ALLIANCE_TIERS } from './alliance-tiers.js'

// Kills and bosses are not axes: enemy counts per round are random, and a cleared match
// is exactly one where the round-14 boss fell, so both would repeat luck or the win rate.
export const AXES = ['win', 'challenge', 'tempo', 'synergy', 'build', 'activity']
const DIFFICULTY_INDEX = { TRAINING: 0, FUNNY: 1, NORMAL: 2, HARD: 3, ABYSS: 4 }

/**
 * Fixed scales: [measure, score] anchors, piecewise linear, clamped to 0–100; changing
 * them changes every score. Calibrated 2026-12-12 on one player's 100 matches (54 solo,
 * 46 team; 46 终极, 53 极速): the player's median lands near the middle of each scale.
 * Tempo, Synergy and Build blended 2026-12-14 with 4 anonymous uploads (early rule, k = 10:
 * each scale moved 4/14 of the way to the cohort median; `src/calibration-anchors.js`).
 */
export const ANCHORS = {
    tempo: [[394, 0], [294, 25], [214, 55], [154, 80], [104, 100]], // seconds per round outside 极速, team
    // Solo (2026-12-15, first guesses until schema-3 uploads split by mode): solo prep has no
    // timer and can be paused, so solo time per round is thinking time, longer and open-ended.
    // It is read as the median match, each capped at SOLO_ROUND_CAP, on its own wider scale.
    tempoSolo: [[780, 0], [540, 25], [330, 55], [220, 80], [140, 100]],
    // Clear rate (shrunk towards one half as for team): solo runs end early far more often,
    // so a solo clear rate counts for more than the same team rate. Team stays the rate itself.
    winSolo: [[0, 0], [0.3, 40], [0.5, 62], [0.75, 86], [1, 100]],
    // Synergy and Build leave out 极速: its 9-round runs end before alliances stack and
    // squads merge, so mixing it in would measure how often one plays 极速 (calibration v3:
    // 52 of 64 clears were 极速). Medians below are the user's 终极 matches.
    // Sum of alliance tiers per match (`synergyPoints`); calibration v5: median 6, p25 5,
    // p75 8, max 10 outside 极速 (47 matches); squads explained 96% of people-count tiers.
    // Moved down 0.5 on 2026-12-14 when 绝技 went to half weight (it is in nearly every
    // match, worth at least 0.5 less now); schema-2 uploads will recalibrate it.
    synergy: [[-0.2, 0], [2.8, 25], [5.8, 55], [8.8, 85], [11.8, 100]],
    build: [[0.12, 0], [0.22, 30], [0.31, 55], [0.4, 80], [0.5, 100]], // squad quality 0–1 outside 极速
    activityPerDay: [[1, 0], [3, 35], [6, 65], [10, 90], [15, 100]] // matches per active day (median 5)
}
export const GRADES = [['S', 75], ['A', 60], ['B', 45], ['C', -Infinity]]

// Seconds per round above this in one solo match count as this: a paused match does not
// keep adding. Also below the scale's zero, so solo Tempo never falls to 0 from pauses.
export const SOLO_ROUND_CAP = 600
/** Solo and team are scored on their own scales; anything not SINGLE is timed like team. */
export const isSolo = match => match.mode === 'SINGLE'
const MODE_MIN = 3 // timed matches a mode needs before Tempo scores it; Win scores any mode

// ---------- reading one match ----------

const number = value => {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
}
const count = value => {
    const parsed = number(value)
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}
const id = value => typeof value === 'string' && value.trim() ? value.trim()
    : Number.isSafeInteger(value) && value >= 0 ? String(value) : null
const flag = value => {
    if (typeof value === 'boolean') return value
    const parsed = number(value)
    return parsed === null || parsed < 0 ? null : parsed > 0
}
const timeMs = value => {
    const time = number(value)
    if (time === null || time <= 0) return null
    return time < 1e12 ? time * 1000 : time
}

function readBonds(value) {
    if (!Array.isArray(value)) return null
    const layers = new Map()
    for (const entry of value) {
        const bondId = id(entry?.bondId)
        if (bondId === null || flag(entry?.activate) !== true) continue
        const layer = count(entry.layer) ?? 0
        layers.set(bondId, Math.max(layers.get(bondId) ?? 0, layer))
    }
    return [...layers].map(([bondId, layer]) => ({ id: bondId, layer }))
}

function readBosses(value) {
    const entries = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : null
    if (!entries) return null
    const kills = { normal: 0, hidden: 0 }
    for (const entry of entries) {
        if (flag(entry?.isKilled) !== true) continue
        kills[flag(entry.isHidden) ? 'hidden' : 'normal']++
    }
    return kills
}

function readSquad(value) {
    if (!Array.isArray(value) || !value.length) return null
    const operators = value.filter(item => item && typeof item === 'object' && id(item.charId)).map(item => ({
        id: id(item.charId),
        tier: count(item.chessInfo?.chessLevel),
        merge: count(item.mergeLevel),
        equips: Array.isArray(item.equips) ? item.equips.length : 0
    }))
    return operators.length ? operators : null
}

/** One stored match as the figures the report uses; null where the record does not say. */
export function readMatch(match) {
    const raw = match.raw ?? {}
    const end = timeMs(raw.gameEndTs) ?? timeMs(match.endTs)
    const start = timeMs(raw.gameStartTs)
    const duration = start && end && end > start && end - start < DAY ? (end - start) / 1000 : null
    const result = typeof raw.completeState === 'boolean' ? raw.completeState : number(raw.completeState)
    const mode = id(raw.modeType) ?? ''
    return {
        uid: match.uid,
        id: id(match.id) ?? '',
        seasonId: match.seasonId || id(raw.activityId) || '',
        start, end, duration,
        mode,
        difficulty: mode === 'LOCAL' ? 'TRAINING' : id(raw.modeDifficulty) ?? '',
        won: result === null ? null : Boolean(result),
        rounds: typeof raw.passRound === 'boolean' ? null : count(raw.passRound),
        kills: count(raw.killCnt),
        bosses: readBosses(raw.acBossInfo),
        trophyBefore: count(raw.trophyBefore),
        trophyAfter: count(raw.trophyAfter),
        strategy: id(raw.bandId),
        bonds: readBonds(raw.bondInfo),
        squad: readSquad(raw.chessSquad)
    }
}

// ---------- ranges ----------

const startOfDay = ms => {
    const date = new Date(ms)
    date.setHours(0, 0, 0, 0)
    return date.getTime()
}
/** Calendar days, not 24-hour steps, so daylight-saving changes stay on midnight. */
const addDays = (ms, n) => {
    const date = new Date(startOfDay(ms))
    date.setDate(date.getDate() + n)
    return date.getTime()
}
const daysBetween = (from, to) => Math.round((startOfDay(to) - startOfDay(from)) / DAY)
const SEASON_IDLE_DAYS = 14
export const dayKey = ms => {
    const date = new Date(ms)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Matches (as read by readMatch) in the range, newest last, plus the range's bounds. */
export function selectRange(matches, range, now) {
    const timed = matches.filter(match => match.end !== null).sort((a, b) => a.end - b.end || a.id.localeCompare(b.id))
    const today = startOfDay(now)
    const back = { week: 6, month: 29, year: 364 }[range]
    if (back !== undefined) {
        const from = addDays(today, -back)
        return { matches: timed.filter(match => match.end >= from && match.end < addDays(today, 1)), from, to: today, seasonId: '' }
    }
    const seasonId = range === 'season' ? timed.findLast(match => match.seasonId)?.seasonId ?? '' : ''
    const selected = range === 'season' ? timed.filter(match => match.seasonId === seasonId) : timed
    const from = selected.length ? startOfDay(selected[0].end) : today
    const lastDay = selected.length ? startOfDay(selected.at(-1).end) : today
    // A season that has not been played for a while ends at its last match, so its
    // activity does not decay with every day that passes after it.
    const to = range === 'season' && daysBetween(lastDay, today) > SEASON_IDLE_DAYS ? lastDay : Math.max(today, lastDay)
    return { matches: selected, from, to, seasonId }
}

// ---------- radar ----------

/** Piecewise linear between anchors (either direction), clamped to 0–100. */
export function scale(value, anchors) {
    const [first, last] = [anchors[0], anchors.at(-1)]
    const rising = last[0] > first[0]
    const points = rising ? anchors : [...anchors].reverse()
    if (value <= points[0][0]) return points[0][1]
    if (value >= points.at(-1)[0]) return points.at(-1)[1]
    for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1]
        const [x1, y1] = points[i]
        if (value <= x1) return y0 + (y1 - y0) * (value - x0) / (x1 - x0)
    }
    return points.at(-1)[1]
}

/** Scores weighted by their n: { score }. Falsy parts are left out. */
const blend = parts => {
    const used = parts.filter(Boolean)
    const n = used.reduce((sum, part) => sum + part.n, 0)
    return { score: used.reduce((sum, part) => sum + part.score * part.n, 0) / n }
}
const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
const median = values => {
    if (!values.length) return null
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function squadQuality(squad) {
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

/** The matches that count for radar and evaluation: tutorial matches are left out. */
export const rated = matches => matches.filter(match => match.mode !== 'LOCAL')

/** Each axis: { value, score } or null when the range has no data for it. */
export function radar(matches, { from, to, firstStored = null, charBonds = new Map() }) {
    const games = rated(matches)
    const known = games.filter(match => match.won !== null)
    const wins = known.filter(match => match.won).length
    const axes = {}
    // Win and Tempo: solo and team each on their own scale, then weighted by match count, so
    // a player of one mode is never measured by the other's (docs/play-style-v2.md, "Modes").
    // Each mode takes its share of the 5 pseudo-matches, so a mixed player is not shrunk twice.
    const winOf = (list, anchors) => {
        const n = list.length
        const prior = 5 * n / known.length
        const shrunk = (list.filter(match => match.won).length + prior / 2) / (n + prior)
        return { n, score: anchors ? scale(shrunk, anchors) : 100 * shrunk }
    }
    const knownSolo = known.filter(isSolo)
    const knownTeam = known.filter(match => !isSolo(match))
    axes.win = known.length ? {
        value: wins / known.length,
        ...blend([knownSolo.length && winOf(knownSolo, ANCHORS.winSolo), knownTeam.length && winOf(knownTeam, null)])
    } : null

    const difficulty = games.map(match => DIFFICULTY_INDEX[match.difficulty]).filter(value => value !== undefined)
    axes.challenge = difficulty.length ? { value: mean(difficulty), score: mean(difficulty) / 4 * 100 } : null

    // Ratios of totals, so short interrupted runs do not outweigh full ones.
    const withRounds = games.filter(match => match.rounds > 0)
    const ratio = (items, part) => {
        const rounds = items.reduce((sum, match) => sum + match.rounds, 0)
        return rounds ? items.reduce((sum, match) => sum + part(match), 0) / rounds : null
    }
    // 极速 rounds are short by design, so tempo looks only at the other difficulties.
    const timed = withRounds.filter(match => match.duration !== null && match.difficulty !== 'FAST')
    const timedSolo = timed.filter(isSolo)
    const timedTeam = timed.filter(match => !isSolo(match))
    const soloPerRound = timedSolo.length >= MODE_MIN
        ? median(timedSolo.map(match => Math.min(match.duration / match.rounds, SOLO_ROUND_CAP))) : null
    const teamPerRound = timedTeam.length >= MODE_MIN ? ratio(timedTeam, match => match.duration) : null
    const tempoParts = [
        soloPerRound !== null && { n: timedSolo.length, value: soloPerRound, score: scale(soloPerRound, ANCHORS.tempoSolo) },
        teamPerRound !== null && { n: timedTeam.length, value: teamPerRound, score: scale(teamPerRound, ANCHORS.tempo) }
    ]
    const tempoCount = tempoParts.reduce((sum, part) => sum + (part ? part.n : 0), 0)
    // value: seconds per round of the larger mode (each mode reads it its own way).
    axes.tempo = tempoCount >= 5 ? {
        value: tempoParts.filter(Boolean).sort((a, b) => b.n - a.n)[0].value,
        solo: soloPerRound, team: teamPerRound,
        ...blend(tempoParts)
    } : null

    // Synergy: the tiers a match's alliances reached (see allianceTier). Core and additional
    // alliances count alike, since a build can win on additional ones alone; 绝技 counts
    // half (SYNERGY_WEIGHT).
    const developed = games.filter(match => match.difficulty !== 'FAST')
    const withBonds = developed.filter(match => match.bonds)
    const synergy = withBonds.map(match => synergyPoints(match, charBonds))
    axes.synergy = synergy.length >= 5 ? { value: mean(synergy), score: scale(mean(synergy), ANCHORS.synergy) } : null

    const squads = developed.filter(match => match.squad).map(match => squadQuality(match.squad)).filter(value => value !== null)
    axes.build = squads.length >= MIN_SAMPLE ? { value: mean(squads), score: scale(mean(squads), ANCHORS.build) } : null

    const days = new Map()
    for (const match of games) {
        const key = dayKey(match.end)
        days.set(key, (days.get(key) ?? 0) + 1)
    }
    // Days before the first stored match cannot have data, so they do not count as idle.
    const counted = firstStored === null ? from : Math.max(from, startOfDay(firstStored))
    const spanDays = Math.max(1, daysBetween(counted, to) + 1)
    if (days.size) {
        const perDay = games.length / days.size
        const share = Math.min(1, days.size / spanDays)
        axes.activity = { value: perDay, score: (scale(perDay, ANCHORS.activityPerDay) + share * 100) / 2 }
    } else axes.activity = null

    return { axes, sample: games.length, squadSample: squads.length, enough: games.length >= MIN_SAMPLE }
}

export function grade(axes) {
    const scores = AXES.map(axis => axes[axis]?.score).filter(score => score !== undefined && score !== null)
    if (!scores.length) return null
    const average = mean(scores)
    return GRADES.find(([, min]) => average >= min)[0]
}

// ---------- evaluation ----------
// Play style v2 (docs/play-style-v2.md): six tiered dimensions, a title from the most
// extreme one, and overrides for a very low win score (區) and one dominant nation.

/** Core nation alliances that can name a player; the value is the string suffix. */
export const NATIONS = {
    yanShip: 'yan', sargonShip: 'sargon', victoriaShip: 'victoria', kjeragShip: 'kjerag', egirShip: 'aegir',
    siracusaShip: 'siracusa', kazimierzShip: 'kazimierz', ursusShip: 'ursus', iberiaShip: 'iberia', lethaniaShip: 'leithanien'
}
/** Dimensions that can supply the title's modifier, in tie-break order. */
export const LEAD_ORDER = ['challenge', 'tenacity', 'strategy', 'tempo']
const MINUTE = 60_000

const tierOf = (tier, rank) => ({ tier, rank })
const shareOf = (part, whole) => (whole ? part / whole : 0)

/** Typical cleared rounds by difficulty, falling back to all cleared runs. */
function typicalRounds(games) {
    const roundsOf = list => list.filter(match => match.rounds > 0).map(match => match.rounds)
    const cleared = games.filter(match => match.won)
    const all = median(roundsOf(cleared))
    const byDifficulty = new Map()
    for (const difficulty of new Set(cleared.map(match => match.difficulty))) {
        byDifficulty.set(difficulty, median(roundsOf(cleared.filter(match => match.difficulty === difficulty))))
    }
    return all ? difficulty => byDifficulty.get(difficulty) ?? all : null
}

// 標準 FUNNY, 險境 NORMAL, 絕境 HARD, 終極 ABYSS; 極速 FAST is left to tempo.
function challengeTier(games) {
    const graded = games.filter(match => ['FUNNY', 'NORMAL', 'HARD', 'ABYSS'].includes(match.difficulty))
    if (graded.length < 3) return null
    const share = difficulty => shareOf(graded.filter(match => match.difficulty === difficulty).length, graded.length)
    if (share('ABYSS') >= 0.55) return tierOf('abyss', share('ABYSS') >= 0.8 ? 3 : 2)
    if (share('HARD') + share('ABYSS') >= 0.55) return tierOf('peril', 1)
    if (share('FUNNY') >= 0.5) return tierOf('cozy', share('FUNNY') >= 0.8 ? 3 : 2)
    return tierOf('standard', 0)
}

// Skland records only cleared or interrupted, so an interrupted run may be a loss or a
// quit. One that ended in the first third of a typical cleared run counts as a reset.
function tenacityTier(games) {
    const known = games.filter(match => match.won !== null)
    if (known.length < 5) return null
    const rate = known.filter(match => !match.won).length / known.length
    // Solo runs are interrupted far more often, so both bars rise with the solo share
    // (first guesses: finisher under 15% team / 30% solo, reset-prone from 25% / 40%).
    const solo = shareOf(known.filter(isSolo).length, known.length)
    if (rate < 0.15 + 0.15 * solo) return tierOf('finisher', 2)
    // When an interruption happened needs its round count.
    const interrupted = known.filter(match => !match.won && match.rounds !== null)
    const typical = typicalRounds(games)
    if (interrupted.length < 3 || !typical) return null
    const early = shareOf(interrupted.filter(match => match.rounds <= typical(match.difficulty) / 3).length, interrupted.length)
    if (rate >= 0.25 + 0.15 * solo && early >= 0.65) return tierOf('reroller', 2)
    if (early < 0.35) return tierOf('bitter', 1)
    return tierOf('pragmatic', 0)
}

function tempoTier(games, axes) {
    const fast = shareOf(games.filter(match => match.difficulty === 'FAST').length, games.length)
    const score = axes.tempo?.score ?? null
    if (fast >= 0.45 || (score !== null && score >= 70)) return tierOf('blitz', 2)
    if (score === null) return null
    return score < 38 ? tierOf('deliberate', 2) : tierOf('measured', 0)
}

function strategyCounts(games) {
    const counts = new Map()
    for (const match of games) if (match.strategy) counts.set(match.strategy, (counts.get(match.strategy) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

function strategyTier(games) {
    const counts = strategyCounts(games)
    const total = counts.reduce((sum, [, n]) => sum + n, 0)
    if (total < 4) return null
    const s1 = counts[0][1] / total
    const s2 = (counts[0][1] + (counts[1]?.[1] ?? 0)) / total
    if (s1 >= 0.6) return tierOf('devoted', s1 >= 0.75 ? 3 : 2)
    if (s1 >= 0.4 || (s1 >= 0.35 && s2 >= 0.75)) return tierOf('signature', 1)
    if (s1 < 0.25 && counts.length >= 5) return tierOf('sampler', 2)
    return tierOf('flex', 0)
}

function coopTier(games) {
    const solo = games.filter(match => match.mode === 'SINGLE').length
    const team = games.filter(match => match.mode === 'MULTI').length
    if (!solo && !team) return null
    const share = solo / (solo + team)
    return share >= 0.75 ? 'solo' : share <= 0.25 ? 'team' : 'dual'
}

// Without enough saved squads for a build score, synergy alone decides.
function doctrineTier(axes) {
    const synergy = axes.synergy?.score ?? null
    const build = axes.build?.score ?? null
    if (synergy === null) return null
    if (build === null) return synergy >= 60 ? 'weaver' : 'improviser'
    if (synergy >= 68 && build >= 68 && Math.abs(synergy - build) < 15) return 'architect'
    if (synergy - build >= 12) return 'weaver'
    if (build - synergy >= 12) return 'forger'
    return 'improviser'
}

/** The core nation alliance active in far more matches than any other, or null. */
export function dominantNation(games) {
    const withBonds = games.filter(match => match.bonds)
    if (withBonds.length < 6) return null
    const counts = new Map()
    for (const match of withBonds) {
        for (const nation of new Set(match.bonds.map(bond => NATIONS[bond.id]).filter(Boolean))) {
            counts.set(nation, (counts.get(nation) ?? 0) + 1)
        }
    }
    const [first, second = [null, 0]] = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    if (!first) return null
    const [top, runnerUp] = [first[1] / withBonds.length, second[1] / withBonds.length]
    return top >= 0.45 && first[1] >= 1.8 * second[1] && top - runnerUp >= 0.2 ? first[0] : null
}

/** Whether one session (each match starting within 12 minutes of the previous end) ran 6 matches or 3.5 hours. */
function marathon(games) {
    const timed = games.filter(match => match.start !== null && match.end !== null).sort((a, b) => a.start - b.start)
    let first = null
    let count = 0
    let lastEnd = null
    for (const match of timed) {
        if (lastEnd === null || match.start - lastEnd > 12 * MINUTE) {
            first = match.start
            count = 0
            lastEnd = match.end
        }
        count++
        lastEnd = Math.max(lastEnd, match.end)
        if (count >= 6 || lastEnd - first >= 3.5 * 60 * MINUTE) return true
    }
    return false
}

/** Up to two stamps, in a fixed order: [key, params]. */
export function stamps(games) {
    const found = []
    const counts = strategyCounts(games)
    const total = counts.reduce((sum, [, n]) => sum + n, 0)
    if (total >= 5 && counts[0][1] / total >= 0.8) found.push(['devotee', { strategy: counts[0][0] }])
    const hidden = games.reduce((sum, match) => sum + (match.bosses?.hidden ?? 0), 0)
    const cleared = games.filter(match => match.won)
    if (hidden >= 5 && cleared.length && shareOf(cleared.filter(match => match.bosses?.hidden > 0).length, cleared.length) >= 0.35) {
        found.push(['hunter', { n: hidden }])
    }
    if (marathon(games)) found.push(['marathon', {}])
    const startTimes = games.map(match => match.start ?? match.end).filter(time => time !== null)
    const night = startTimes.filter(time => {
        const at = new Date(time)
        const minutes = at.getHours() * 60 + at.getMinutes()
        return minutes >= 60 && minutes < 330
    }).length
    if (startTimes.length >= 4 && night / startTimes.length >= 0.35) found.push(['night', { n: night }])
    return found.slice(0, 2)
}

/**
 * The play style of a range: { n, dims: { challenge, tenacity, tempo, strategy } as
 * { tier, rank } or null, coop, doctrine (tier names or null), lead (the dimension that
 * names the player, or null), qu, nation, stamps }. n < 3 means too few to evaluate.
 */
export function playStyle(matches, axes) {
    const games = rated(matches)
    const dims = {
        challenge: challengeTier(games),
        tenacity: tenacityTier(games),
        tempo: tempoTier(games, axes),
        strategy: strategyTier(games)
    }
    const lead = LEAD_ORDER.filter(key => dims[key])
        .reduce((best, key) => (best === null || dims[key].rank > dims[best].rank ? key : best), null)
    const known = games.filter(match => match.won !== null).length
    return {
        n: games.length,
        dims,
        coop: coopTier(games),
        doctrine: doctrineTier(axes),
        lead,
        qu: known >= 8 && axes.win !== null && axes.win !== undefined && axes.win.score < 30,
        nation: dominantNation(games),
        stamps: stamps(games)
    }
}

/**
 * The alliance side of the play style (docs/alliance-style.md), over the ten core (nation)
 * alliances only: additional ones such as 绝技 are side effects of the board, not a
 * choice of camp. { n, focus, depth as { tier, rank } or null, leads (['depth'] or []),
 * favourite ({ id, share } or null), nation, qu, top: up to three { id, n, share, wins,
 * known, bestTier } }. n counts matches with alliance data; under 3 is too few.
 */
export function allianceStyle(matches, axes, { allianceKind = new Map(), charBonds = new Map() } = {}) {
    const games = rated(matches)
    const withBonds = games.filter(match => match.bonds)
    const n = withBonds.length
    const isCore = bond => allianceKind.get(bond.id) === 1 || Object.hasOwn(NATIONS, bond.id)
    // Additional alliances for the second list; 绝技 is left out, as nearly every match has it.
    // Without season metadata, anything that is not a nation counts as additional.
    const isExtra = bond => !isCore(bond) && bond.id !== 'suntShip' && (!allianceKind.size || allianceKind.get(bond.id) === 2)
    const coreOf = match => match.bonds.filter(isCore)
    const rank = pickBonds => {
        const entries = new Map()
        for (const match of withBonds) {
            for (const bond of match.bonds.filter(pickBonds)) {
                const entry = entries.get(bond.id) ?? { id: bond.id, n: 0, wins: 0, known: 0, bestTier: 0 }
                entry.n++
                if (match.won !== null) { entry.known++; if (match.won) entry.wins++ }
                entry.bestTier = Math.max(entry.bestTier, allianceTier(match, bond, charBonds) ?? 1)
                entries.set(bond.id, entry)
            }
        }
        return [...entries.values()].sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
            .map(entry => ({ ...entry, share: shareOf(entry.n, n) }))
    }
    const ranked = rank(isCore)
    const top = ranked.slice(0, 3)
    const known = games.filter(match => match.won !== null).length
    const result = {
        n, focus: null, depth: null, leads: [], favourite: null, top, topExtra: rank(isExtra).slice(0, 3),
        coreCount: ranked.length,
        nation: dominantNation(games),
        qu: known >= 8 && axes.win !== null && axes.win !== undefined && axes.win.score < 30
    }
    if (n < 3) return result

    // Focus: how one core alliance stands out among the ten (owner, 2026-12-14/15). Shares
    // here are of core-alliance appearances, so an even spread puts each near 10%; with
    // fewer appearances than matches, matches are the base, so coreless matches still
    // dilute. Loyal needs a clear absolute lead. Favourite compares the top alliance with
    // the mean of the other core alliances (unplayed ones count as zero), not only with
    // the runner-up, so one alliance ahead of a scattered field is still named. Two close
    // leaders ahead of the rest make a pair (duo), named together in the title. Leads
    // also need two matches' margin, so a single match never decides. Roamer needs a
    // near-even spread over eight or more (effective number 1 / sum(p^2) of at least 7).
    // Every comparison runs on whole match counts, so an exact ratio (22 against 20 is
    // 1.1x) never loses to floating-point rounding.
    const withAny = withBonds.filter(match => coreOf(match).length).length
    const total = ranked.reduce((sum, entry) => sum + entry.n, 0)
    const base = Math.max(total, n)
    const coreKinds = Math.max(Object.keys(NATIONS).length, ranked.length)
    const [first = 0, second = 0, third = 0] = ranked.map(entry => entry.n)
    const effective = total ? 1 / ranked.reduce((sum, entry) => sum + shareOf(entry.n, total) ** 2, 0) : 0
    const loyal = 5 * first >= 2 * base && 5 * first >= 6 * second && first - second >= 2
    const duo = 5 * second >= 4 * first && 10 * second >= base && 10 * second >= 13 * third && second - third >= 2 &&
        2 * (coreKinds - 2) * second >= 3 * (total - first - second)
    const favourite = 25 * first >= 3 * base && 2 * (coreKinds - 1) * first >= 3 * (total - first) &&
        10 * first >= 11 * second && first - second >= 2
    if (10 * withAny < 3 * n) result.focus = tierOf('bare', 2)
    else if (loyal) result.focus = tierOf('loyal', 5 * first >= 3 * base ? 3 : 2)
    else if (duo) result.focus = tierOf('duo', 1)
    else if (favourite) result.focus = tierOf('favourite', 1)
    else if (ranked.length >= 8 && effective >= 7) result.focus = tierOf('roamer', 2)
    else result.focus = tierOf('balanced', 0)
    const share = top[0]?.share ?? 0
    if (top[0] && result.focus.tier !== 'bare') result.favourite = { id: top[0].id, share }

    // Depth: how often a core alliance reached tier 2 (six operators), outside 极速 (its
    // nine rounds end before squads grow) and only where the final squad shows the tier.
    // Core alliances come into their own at six, so most players reach it: deep needs
    // 70% and light means under 30% (owner, 2026-12-14).
    if (result.focus.tier !== 'bare') {
        const tiers = withBonds.filter(match => match.difficulty !== 'FAST')
            .map(match => coreOf(match).map(bond => allianceTier(match, bond, charBonds)))
            .filter(list => list.length && list.every(tier => tier !== null))
            .map(list => Math.max(...list))
        if (tiers.length >= 3) {
            const upper = shareOf(tiers.filter(tier => tier >= 2).length, tiers.length)
            result.depth = upper >= 0.7 ? tierOf('deep', 2) : upper < 0.3 ? tierOf('light', 2) : tierOf('steady', 0)
            result.leads = ['depth']
        }
    }
    return result
}

/** 32-bit FNV-1a of a string: a stable seed for picking among synonyms. */
export function seedOf(text) {
    let hash = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return hash
}

/** One of `variants`, the same for the same seed and slot; `offset` steps through them. */
export function pick(variants, seed, slot, offset = 0) {
    if (!variants.length) return ''
    return variants[(seedOf(`${seed}:${slot}`) + offset) % variants.length]
}

/** Up to three rule-based highlights, as [key, params] for translation. */
export function highlights(matches, strategyName = id => id) {
    const games = rated(matches)
    const found = []
    const byStrategy = new Map()
    for (const match of games) {
        if (!match.strategy || match.won === null) continue
        const entry = byStrategy.get(match.strategy) ?? { n: 0, wins: 0 }
        entry.n++
        if (match.won) entry.wins++
        byStrategy.set(match.strategy, entry)
    }
    const best = [...byStrategy].filter(([, entry]) => entry.n >= 5)
        .sort((a, b) => b[1].wins / b[1].n - a[1].wins / a[1].n || b[1].n - a[1].n)[0]
    if (best) found.push(['hl.strategy', { name: strategyName(best[0]), rate: best[1].wins / best[1].n, n: best[1].n }])
    const streak = longestStreak(games)
    if (streak >= 2) found.push(['hl.streak', { n: streak }])
    const hidden = games.reduce((sum, match) => sum + (match.bosses?.hidden ?? 0), 0)
    if (hidden > 0) found.push(['hl.hidden', { n: hidden }])
    const hours = new Map()
    for (const match of games) {
        const hour = new Date(match.start ?? match.end).getHours()
        hours.set(hour, (hours.get(hour) ?? 0) + 1)
    }
    const favourite = [...hours].sort((a, b) => b[1] - a[1])[0]
    if (games.length >= 5 && favourite) found.push(['hl.hour', { hour: favourite[0] }])
    return found.slice(0, 3)
}

// ---------- summary and most used ----------

export function longestStreak(matches) {
    let best = 0
    let run = 0
    for (const match of [...matches].sort((a, b) => a.end - b.end || a.id.localeCompare(b.id))) {
        if (match.won === null) continue
        run = match.won ? run + 1 : 0
        best = Math.max(best, run)
    }
    return best
}

export function summary(matches) {
    const known = matches.filter(match => match.won !== null)
    const wins = known.filter(match => match.won).length
    const latest = [...matches].reverse().find(match => match.trophyAfter !== null)
    const changes = matches.filter(match => match.trophyBefore !== null && match.trophyAfter !== null)
    const timed = matches.filter(match => match.duration !== null)
    return {
        matches: matches.length,
        wins,
        winRate: known.length ? wins / known.length : null,
        trophies: latest?.trophyAfter ?? null,
        trophyChange: changes.length ? changes.reduce((sum, match) => sum + match.trophyAfter - match.trophyBefore, 0) : null,
        playSeconds: timed.reduce((sum, match) => sum + match.duration, 0),
        playCovered: timed.length,
        streak: longestStreak(rated(matches)), // same rule as the highlight
        kills: matches.reduce((sum, match) => sum + (match.kills ?? 0), 0)
    }
}

export function mostUsed(matches, limit = 5) {
    const strategies = new Map()
    const alliances = new Map()
    const operators = new Map()
    let squads = 0
    for (const match of matches) {
        if (match.strategy) {
            const entry = strategies.get(match.strategy) ?? { id: match.strategy, n: 0, wins: 0, known: 0 }
            entry.n++
            if (match.won !== null) { entry.known++; if (match.won) entry.wins++ }
            strategies.set(match.strategy, entry)
        }
        for (const bond of match.bonds ?? []) {
            const entry = alliances.get(bond.id) ?? { id: bond.id, n: 0, layer: 0 }
            entry.n++
            entry.layer = Math.max(entry.layer, bond.layer)
            alliances.set(bond.id, entry)
        }
        if (match.squad) {
            squads++
            for (const operatorId of new Set(match.squad.map(op => op.id))) {
                const entry = operators.get(operatorId) ?? { id: operatorId, n: 0, wins: 0, known: 0 }
                entry.n++
                if (match.won !== null) { entry.known++; if (match.won) entry.wins++ }
                operators.set(operatorId, entry)
            }
        }
    }
    const top = map => [...map.values()].sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, limit)
    return { strategies: top(strategies), alliances: top(alliances), operators: top(operators), squads }
}

// ---------- activity grid ----------

/** Per local day: matches, wins, and play seconds over the matches with a duration. */
function perDay(matches) {
    const days = new Map()
    for (const match of matches) {
        const key = dayKey(match.end)
        const entry = days.get(key) ?? { n: 0, wins: 0, seconds: 0, timed: 0 }
        entry.n++
        if (match.won) entry.wins++
        if (match.duration !== null) { entry.seconds += match.duration; entry.timed++ }
        days.set(key, entry)
    }
    return days
}
const EMPTY_DAY = Object.freeze({ n: 0, wins: 0, seconds: 0, timed: 0 })

/**
 * Day cells from the Monday on or before `from` to `to`, in order (weeks of 7). Days
 * before `firstStored` (the earliest stored match of any range) are marked noData.
 */
export function dayGrid(matches, { from, to }, firstStored) {
    const counts = perDay(matches)
    const start = new Date(startOfDay(from))
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    const firstDay = firstStored === null ? null : startOfDay(firstStored)
    const days = []
    for (const date = start; date.getTime() <= to; date.setDate(date.getDate() + 1)) {
        const ms = date.getTime()
        const key = dayKey(ms)
        days.push({
            day: ms, key,
            inRange: ms >= startOfDay(from),
            noData: firstDay === null || ms < firstDay,
            ...(counts.get(key) ?? EMPTY_DAY)
        })
    }
    return days
}

/** Week view: the 7 days ending at `to`, oldest first. */
export function weekDays(matches, { to }) {
    const counts = perDay(matches)
    const days = []
    for (let back = 6; back >= 0; back--) {
        const date = new Date(to)
        date.setDate(date.getDate() - back)
        const key = dayKey(date.getTime())
        days.push({ day: startOfDay(date.getTime()), key, ...(counts.get(key) ?? EMPTY_DAY) })
    }
    return days
}

/** Shade 0–4 relative to the busiest cell (at least 4), GitHub style. */
export const shade = (n, max) => (n <= 0 ? 0 : Math.min(4, Math.ceil(4 * n / Math.max(4, max))))

// ---------- names from season metadata ----------

function indexBy(value, key) {
    if (Array.isArray(value)) return value.filter(item => item?.[key] != null).map(item => [String(item[key]), item])
    return value && typeof value === 'object' ? Object.entries(value) : []
}

/**
 * Tier of each activated alliance in a match (0, 1 or 2): by layers, or by how many
 * distinct operators of the alliance the final squad holds (`charBonds`: operator id →
 * alliance ids, from season metadata). Operators turned into an alliance by equipment are
 * not seen, so people-count tiers can read low; an activated alliance is at least tier 1
 * unless its first tier needs layers it did not reach. `null` without a squad to count.
 */
export function allianceTier(match, bond, charBonds) {
    const rule = ALLIANCE_TIERS[bond.id]
    if (!rule) return 1
    const [kind, first, second] = rule
    if (kind === 'none') return 1
    if (kind === 'stack') return bond.layer >= second ? 2 : bond.layer >= first ? 1 : 0
    if (!match.squad || !charBonds.size) return null
    const members = new Set(match.squad.filter(op => (kind !== 'golden' || (op.merge ?? 0) >= 1) && charBonds.get(op.id)?.includes(bond.id)).map(op => op.id))
    return members.size >= second ? 2 : 1
}

// 绝技 activates from any elite operators, so nearly every match has it; it says little
// about building around alliances and counts half (owner, 2026-12-14).
export const SYNERGY_WEIGHT = { suntShip: 0.5 }

/** Synergy points of a match: each activated alliance counts its tier (at least 1) times its weight. */
export function synergyPoints(match, charBonds) {
    return (match.bonds ?? []).reduce((sum, bond) => sum + (Object.hasOwn(SYNERGY_WEIGHT, bond.id) ? SYNERGY_WEIGHT[bond.id] : 1) * Math.max(1, allianceTier(match, bond, charBonds) ?? 1), 0)
}

/** Image hosts the page may load from (Hypergryph's CDNs); anything else is dropped. */
export function imageUrl(value) {
    if (typeof value !== 'string' || !value) return ''
    try {
        const url = new URL(value)
        // Same set as the CSP img-src: https, default port, a subdomain of these hosts.
        if (url.protocol !== 'https:' || url.port !== '') return ''
        return /\.(hycdn\.cn|hypergryph\.com|skland\.com)$/.test(url.hostname) ? url.href : ''
    } catch {
        return ''
    }
}

/** Display name of a strategy as the game shows it: character-strategy, e.g. 阿米娅-众志合一. */
export function strategyName(item) {
    const text = value => (typeof value === 'string' ? value.trim() : '')
    return [text(item?.initiatorName), text(item?.name)].filter(Boolean).join('-')
}

/**
 * Names and images for strategies, alliances and operators across all stored season
 * metadata; newer metadata wins. Alliances also carry their kind: 1 core, 2 additional.
 */
export function nameIndex(resources) {
    const names = { strategies: new Map(), alliances: new Map(), operators: new Map(), icons: { strategies: new Map(), alliances: new Map(), operators: new Map() }, allianceKind: new Map(), charBonds: new Map() }
    const sorted = [...resources].sort((a, b) => (a.fetchedAt ?? 0) - (b.fetchedAt ?? 0))
    for (const { data } of sorted) {
        for (const [key, item] of indexBy(data?.strategies, 'strategyId')) {
            const label = strategyName(item)
            if (label) names.strategies.set(key, label)
            const icon = imageUrl(item?.initiatorIconUrl) || imageUrl(item?.iconUrl) // the character's portrait first
            if (icon) names.icons.strategies.set(key, icon)
        }
        for (const [key, item] of indexBy(data?.bonds, 'bondId')) {
            if (item?.name) names.alliances.set(key, String(item.name))
            if (imageUrl(item?.iconUrl)) names.icons.alliances.set(key, imageUrl(item.iconUrl))
            if ([1, 2].includes(Number(item?.bondType))) names.allianceKind.set(key, Number(item.bondType))
        }
        for (const [key, item] of indexBy(data?.chars, 'charId')) {
            if (item?.name) names.operators.set(key, String(item.name))
            const bonds = Array.isArray(item?.bonds) ? item.bonds.map(bond => id(typeof bond === 'object' ? bond?.bondId ?? bond?.id : bond)).filter(Boolean) : []
            if (bonds.length) names.charBonds.set(key, bonds)
            if (imageUrl(item?.avatarUrl)) names.icons.operators.set(key, imageUrl(item.avatarUrl))
        }
    }
    return names
}

/**
 * Shape of stored game metadata (never player data): field names, image hosts, how many
 * alliances of each type, and short text fields of a few strategies.
 */
export function metadataShape(resources) {
    const keys = { strategies: new Set(), bonds: new Set(), chars: new Set() }
    const hosts = new Set()
    const strategyText = []
    const bondTypes = {}
    const bondsSeen = new Set()
    for (const { data } of resources) {
        for (const [kind, key] of [['strategies', 'strategyId'], ['bonds', 'bondId'], ['chars', 'charId']]) {
            for (const [itemId, item] of indexBy(data?.[kind], key)) {
                if (!item || typeof item !== 'object') continue
                for (const field of Object.keys(item)) keys[kind].add(field)
                for (const value of Object.values(item)) {
                    if (typeof value === 'string' && value.startsWith('http')) try { hosts.add(new URL(value).hostname) } catch { /* not a URL */ }
                }
                if (kind === 'bonds' && !bondsSeen.has(itemId)) {
                    bondsSeen.add(itemId)
                    bondTypes[String(item.bondType)] = (bondTypes[String(item.bondType)] ?? 0) + 1
                }
                // Short text fields of a few strategies, to tell the strategy name from its character's.
                if (kind === 'strategies' && strategyText.length < 4) {
                    strategyText.push(Object.fromEntries(Object.entries(item).filter(([, value]) => typeof value === 'string' && !value.startsWith('http') && value.length <= 24)))
                }
            }
        }
    }
    return { fields: Object.fromEntries(Object.entries(keys).map(([kind, set]) => [kind, [...set].sort()])), imageHosts: [...hosts].sort(), bondTypes, strategySamples: strategyText }
}

// ---------- calibration ----------

const percentiles = values => {
    if (!values.length) return null
    const sorted = [...values].sort((a, b) => a - b)
    const at = p => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1) + 0.5))]
    const round = value => Math.round(value * 100) / 100
    return { n: sorted.length, min: round(sorted[0]), p10: round(at(0.1)), p25: round(at(0.25)), median: round(at(0.5)), p75: round(at(0.75)), p90: round(at(0.9)), max: round(sorted.at(-1)) }
}

/** Alliance tiers outside 极速, and whether squad counts explain each activated alliance. */
function tierFigures(games, charBonds) {
    const other = games.filter(match => match.difficulty !== 'FAST' && match.bonds)
    const byAlliance = {}
    let checked = 0, explained = 0
    for (const match of other) {
        for (const bond of match.bonds) {
            const tier = allianceTier(match, bond, charBonds)
            const entry = byAlliance[bond.id] ??= { 0: 0, 1: 0, 2: 0, unknown: 0 }
            entry[tier ?? 'unknown']++
            const rule = ALLIANCE_TIERS[bond.id]
            if (rule?.[0] === 'people' && match.squad && charBonds.size) {
                checked++
                const members = new Set(match.squad.filter(op => charBonds.get(op.id)?.includes(bond.id)).map(op => op.id))
                if (members.size >= rule[1]) explained++
            }
        }
    }
    return {
        pointsOutsideRapid: percentiles(other.map(match => synergyPoints(match, charBonds))),
        byAlliance,
        peopleCountExplained: checked ? Math.round(100 * explained / checked) / 100 : null,
        operatorsWithAlliances: charBonds.size
    }
}

/** Core (1) and additional (2) alliances per match and their top layers, by result and by 极速 or not. */
function allianceFigures(games, kind) {
    return { byResult: allianceSplit(games, kind, [['cleared', match => match.won === true], ['interrupted', match => match.won === false]]),
        byDifficulty: allianceSplit(games, kind, [['rapid', match => match.difficulty === 'FAST'], ['other', match => match.difficulty !== 'FAST']]) }
}

function allianceSplit(games, kind, groups) {
    const withBonds = games.filter(match => match.bonds)
    const per = (list, pick) => percentiles(list.map(pick))
    const counted = (match, type) => match.bonds.filter(bond => kind.get(bond.id) === type)
    const top = bonds => bonds.reduce((max, bond) => Math.max(max, bond.layer), 0)
    const split = {}
    for (const [label, list] of groups.map(([name, test]) => [name, withBonds.filter(test)])) {
        split[label] = {
            core: per(list, match => counted(match, 1).length),
            additional: per(list, match => counted(match, 2).length),
            coreTopLayer: per(list, match => top(counted(match, 1))),
            additionalTopLayer: per(list, match => top(counted(match, 2))),
            noCore: list.filter(match => counted(match, 1).length === 0).length
        }
    }
    return { alliances: split, allianceKindKnown: withBonds.some(match => match.bonds.length) ? withBonds.reduce((n, match) => n + match.bonds.filter(bond => kind.has(bond.id)).length, 0) / withBonds.reduce((n, match) => n + match.bonds.length, 0) : null,
        squads: Object.fromEntries(groups.map(([label, test]) => {
            const list = games.filter(match => match.squad && test(match))
            return [label, {
                quality: percentiles(list.map(match => squadQuality(match.squad)).filter(value => value !== null)),
                topTier: per(list, match => match.squad.reduce((max, op) => Math.max(max, op.tier ?? 0), 0)),
                merged: per(list, match => match.squad.filter(op => (op.merge ?? 0) >= 1).length),
                equips: per(list, match => match.squad.reduce((sum, op) => sum + op.equips, 0))
            }]
        })) }
}

/**
 * Aggregate distributions for calibrating ANCHORS. Only counts and per-match measures,
 * no ids, names, uids or times, so the player can share it without sharing records.
 */
export function calibration(matches, resources = []) {
    const games = rated(matches)
    const withRounds = games.filter(match => match.rounds > 0)
    const byKey = (list, key) => {
        const counts = {}
        for (const match of list) counts[match[key] || '?'] = (counts[match[key] || '?'] ?? 0) + 1
        return counts
    }
    const days = new Map()
    for (const match of games) days.set(dayKey(match.end), (days.get(dayKey(match.end)) ?? 0) + 1)
    const clearedRounds = {}
    for (const difficulty of new Set(games.map(match => match.difficulty))) {
        clearedRounds[difficulty || '?'] = percentiles(withRounds.filter(match => match.won && match.difficulty === difficulty).map(match => match.rounds))
    }
    return {
        version: 5,
        tiers: tierFigures(games, nameIndex(resources).charBonds),
        matches: games.length,
        tutorialLeftOut: matches.length - games.length,
        modes: byKey(games, 'mode'),
        difficulties: byKey(games, 'difficulty'),
        results: { cleared: games.filter(match => match.won === true).length, interrupted: games.filter(match => match.won === false).length },
        killsPerRound: percentiles(withRounds.filter(match => match.kills !== null).map(match => match.kills / match.rounds)),
        secondsPerRound: percentiles(withRounds.filter(match => match.duration !== null).map(match => match.duration / match.rounds)),
        secondsPerRoundByDifficulty: Object.fromEntries([...new Set(withRounds.map(match => match.difficulty))].map(difficulty => [difficulty || '?',
            percentiles(withRounds.filter(match => match.duration !== null && match.difficulty === difficulty).map(match => match.duration / match.rounds))])),
        killsPerRoundByDifficulty: Object.fromEntries([...new Set(withRounds.map(match => match.difficulty))].map(difficulty => [difficulty || '?',
            percentiles(withRounds.filter(match => match.kills !== null && match.difficulty === difficulty).map(match => match.kills / match.rounds))])),
        hiddenBossMatches: games.filter(match => match.bosses?.hidden > 0).length,
        ...allianceFigures(games, nameIndex(resources).allianceKind),
        metadata: metadataShape(resources),
        activeAlliances: percentiles(games.filter(match => match.bonds).map(match => match.bonds.length)),
        topLayer: percentiles(games.filter(match => match.bonds).map(match => Math.max(0, ...match.bonds.map(bond => bond.layer)))),
        squadQuality: percentiles(games.filter(match => match.squad).map(match => squadQuality(match.squad)).filter(value => value !== null)),
        squadSize: percentiles(games.filter(match => match.squad).map(match => match.squad.length)),
        roundsCleared: clearedRounds,
        roundsInterrupted: percentiles(withRounds.filter(match => match.won === false).map(match => match.rounds)),
        matchesPerActiveDay: percentiles([...days.values()]),
        activeDays: days.size
    }
}
