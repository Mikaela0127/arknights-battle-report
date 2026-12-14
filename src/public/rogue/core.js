// Pure rules for the Integrated Strategies (集成战略) report: how a fetched run is stored,
// how two copies of a run merge, and the figures the report shows. No DOM or storage
// here, so the rules can be tested in Node. Field names follow the community notes on
// /api/v1/game/arknights/rogue (docs/rogue-report.md); none is verified on a live
// account yet, so every reader treats a missing or odd field as unknown, never as zero.

const MAX_ID_LENGTH = 128
const MAX_TOPICS = 12 // more themes than this in one answer means the list is not what we think
export const BOOTSTRAP_TOPIC = 'rogue_1' // asked first only when no theme list is stored yet
export const TOPIC_GAP_MS = 800 // pause between theme requests, to keep the rate low

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const list = value => (Array.isArray(value) ? value : [])
export const validUid = value => typeof value === 'string' && /^\d{1,24}$/.test(value)
export const validTopicId = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(value)

/** A trimmed id from a string or a non-negative integer; null otherwise. */
export function idOf(value) {
    if (typeof value === 'string') {
        const text = value.trim()
        return text && text.length <= MAX_ID_LENGTH ? text : null
    }
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : null
}

const text = value => (typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '')

/** A finite number from a number or a numeric string; null otherwise. */
export function num(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value)
        return Number.isFinite(parsed) ? parsed : null
    }
    return null
}

const count = value => {
    const parsed = num(value)
    return parsed !== null && Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

/** true / false from a boolean, 0/1 or 'true'/'false'; null when the record does not say. */
export function flag(value) {
    if (typeof value === 'boolean') return value
    if (value === 1 || value === '1' || value === 'true') return true
    if (value === 0 || value === '0' || value === 'false') return false
    return null
}

/** Image hosts the page may load from (Hypergryph's CDNs, as in the CSP img-src); '' otherwise. */
export function imageUrl(value) {
    if (typeof value !== 'string' || !value) return ''
    try {
        const url = new URL(value)
        if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) return ''
        return /\.(hycdn\.cn|hypergryph\.com|skland\.com)$/.test(url.hostname) ? url.href : ''
    } catch {
        return ''
    }
}

// Fields that may hold a picture, most specific first. The rogue answer's image fields
// are unverified (docs/rogue-report.md), so each record is probed for any of them.
const IMAGE_FIELDS = ['avatarUrl', 'avatar', 'iconUrl', 'icon', 'pic', 'picUrl', 'imgUrl', 'image', 'portrait']

/** The first allowed picture URL among a record's image fields; '' when none. */
export function pictureOf(value) {
    if (!isObject(value)) return ''
    for (const field of IMAGE_FIELDS) {
        const url = imageUrl(value[field])
        if (url) return url
    }
    return ''
}

// Skland's rogue answer carries no operator or relic pictures, but Hypergryph's web CDN
// serves the game's art by asset id (checked 2026-12-14: square avatars, relic icons).
const GAME_ASSETS = 'https://web.hycdn.cn/arknights/game/assets/'
const CHAR_ID = /^char_[a-z0-9_]{1,59}$/
const ITEM_ID = /^rogue_[a-z0-9_]{1,58}$/

/** An operator's square avatar on the CDN, from a char id such as char_002_amiya; '' otherwise. */
export const operatorPicture = id => (typeof id === 'string' && CHAR_ID.test(id) ? `${GAME_ASSETS}char/avatar/${id}.png` : '')

/** A rogue item's icon (relic, totem) on the CDN, from an id such as rogue_4_relic_a01; '' otherwise. */
export const itemPicture = id => (typeof id === 'string' && ITEM_ID.test(id) ? `${GAME_ASSETS}roguelike_item/${id}.png` : '')

/** Seconds or milliseconds (number or string) → milliseconds; null when missing or invalid. */
export function tsMs(value) {
    const parsed = num(value)
    if (parsed === null || parsed <= 0) return null
    const ms = Math.round(parsed < 1e12 ? parsed * 1000 : parsed)
    return Number.isSafeInteger(ms) ? ms : null
}

/** The theme list of an answer: [{ id, name, pic, selected }], valid ids only, no duplicates. */
export function parseTopics(data) {
    const seen = new Set()
    const topics = []
    for (const item of list(data?.topics)) {
        const id = idOf(item?.id)
        if (!validTopicId(id) || seen.has(id)) continue
        seen.add(id)
        topics.push({ id, name: text(item.name), pic: pictureOf(item), selected: flag(item.isSelected) === true })
    }
    return topics.length > MAX_TOPICS ? topics.slice(0, MAX_TOPICS) : topics
}

/**
 * The theme a run names through its own ids, e.g. 'rogue_3' from a squad id like
 * 'rogue_3_band_1'; null when no id says. Used to keep a run out of another theme.
 */
export function runTopicHint(raw) {
    const ids = [raw?.band?.id, ...list(raw?.gainRelicList).map(item => (isObject(item) ? item.id : item)),
        ...list(raw?.totemList).map(item => item?.id)]
    for (const value of ids) {
        const match = typeof value === 'string' && value.match(/^(rogue_\d+)_/)
        if (match) return match[1]
    }
    return null
}

/** A fetched run as stored; null if it has no usable id. */
export function toStoredRun(uid, topicId, raw, seenAt, favoured = false) {
    if (!validUid(uid) || !validTopicId(topicId) || !isObject(raw)) return null
    const id = idOf(raw.id)
    if (!id) return null
    return {
        uid, topicId, id,
        endTs: tsMs(raw.endTs) ?? tsMs(raw.startTs),
        favoured: Boolean(favoured),
        firstSeenAt: seenAt,
        lastSeenAt: seenAt,
        raw
    }
}

const hasValue = value => value !== undefined && value !== null && value !== '' &&
    !(Array.isArray(value) && value.length === 0)

/**
 * Merge two copies of the same run without losing data: the copy seen later wins field
 * by field, but only with a real value (a field it lacks, or has as null / '' / [],
 * keeps the other copy's). Whether the player starred it follows the later copy.
 */
export function mergeRun(stored, incoming) {
    if (!stored) return incoming
    const [older, newer] = incoming.lastSeenAt >= stored.lastSeenAt ? [stored, incoming] : [incoming, stored]
    const raw = { ...older.raw }
    for (const [key, value] of Object.entries(newer.raw)) {
        if (hasValue(value) || !hasValue(raw[key])) raw[key] = value
    }
    return {
        ...older,
        endTs: newer.endTs ?? older.endTs,
        favoured: newer.favoured,
        firstSeenAt: Math.min(stored.firstSeenAt, incoming.firstSeenAt),
        lastSeenAt: Math.max(stored.lastSeenAt, incoming.lastSeenAt),
        raw
    }
}

export const runKey = run => JSON.stringify([run.uid, run.topicId, run.id])

/**
 * The runs in one theme's answer: `records` and the starred `favourRecords`, one entry
 * per id. A run whose own ids name another theme is left out and counted in `mismatched`.
 */
export function runsFromResponse(uid, topicId, data, seenAt) {
    const history = isObject(data?.history) ? data.history : {}
    const favouriteIds = new Set(list(history.favourRecords).map(raw => idOf(raw?.id)).filter(Boolean))
    const byId = new Map()
    let mismatched = 0
    let invalid = 0
    for (const raw of [...list(history.records), ...list(history.favourRecords)]) {
        const run = toStoredRun(uid, topicId, raw, seenAt, favouriteIds.has(idOf(raw?.id)))
        if (!run) {
            invalid++
            continue
        }
        const hint = runTopicHint(raw)
        if (hint && hint !== topicId) {
            mismatched++
            continue
        }
        // Both lists may hold the same run: merge, and keep it starred.
        const before = byId.get(run.id)
        byId.set(run.id, before ? { ...mergeRun(before, run), favoured: before.favoured || run.favoured } : run)
    }
    return { runs: [...byId.values()], mismatched, invalid }
}

/** What is kept of a theme's answer besides its runs; the newer copy replaces an older one. */
export function topicInfoFrom(uid, topicId, data, fetchedAt) {
    const topics = parseTopics(data)
    const history = isObject(data?.history) ? { ...data.history } : null
    if (history) {
        delete history.records
        delete history.favourRecords
    }
    const own = topics.find(topic => topic.id === topicId)
    return {
        uid, topicId, fetchedAt,
        topic: { id: topicId, name: own?.name ?? '', pic: own?.pic ?? '' },
        topics: topics.map(({ id, name, pic }) => ({ id, name, pic })),
        // Which theme the answer marks as selected: kept to check whether it follows the request.
        selected: topics.find(topic => topic.selected)?.id ?? '',
        career: isObject(data?.career) ? data.career : null,
        history,
        itemInfo: isObject(data?.itemInfo) ? data.itemInfo : null,
        responseKeys: isObject(data) ? Object.keys(data).sort() : []
    }
}

export const newerTopicInfo = (a, b) => (!a || b.fetchedAt >= a.fetchedAt ? b : a)

/**
 * Asks Skland for every theme: first `firstTopic`, then each other theme its answer
 * lists, one at a time with a pause between. A theme Skland refuses with a server error
 * is skipped; a lost Cred, connection or clock stops the whole update. Returns null if
 * stillCurrent() turned false (the account was unbound meanwhile).
 */
export async function collectRogue(client, uid, {
    firstTopic = BOOTSTRAP_TOPIC, stillCurrent = () => true, gapMs = TOPIC_GAP_MS,
    pause = ms => new Promise(resolve => setTimeout(resolve, ms)), onTopic = () => {}
} = {}) {
    const userId = await client.userId()
    if (!stillCurrent()) return null
    const queue = [validTopicId(firstTopic) ? firstTopic : BOOTSTRAP_TOPIC]
    const results = []
    const failed = []
    let topics = null
    while (queue.length) {
        const topicId = queue.shift()
        if (results.length || failed.length) await pause(gapMs)
        if (!stillCurrent()) return null
        onTopic(topicId, results.length + failed.length, topics?.length ?? 0)
        try {
            const data = await client.rogue(uid, userId, topicId)
            if (!stillCurrent()) return null
            results.push({ topicId, data })
            if (!topics) {
                topics = parseTopics(data)
                queue.push(...topics.map(topic => topic.id).filter(id => id !== topicId && !failed.includes(id)))
            }
        } catch (error) {
            if (error?.kind !== 'server') throw error
            failed.push(topicId)
            // The first theme failed: there is no list yet, so try the next known one once.
            if (!topics && topicId !== BOOTSTRAP_TOPIC && !failed.includes(BOOTSTRAP_TOPIC)) queue.push(BOOTSTRAP_TOPIC)
        }
    }
    return { topics: topics ?? [], results, failed }
}

// ---------- reading a stored run ----------

const MAX_RICH_TEXT = 20_000 // a real summary is under 1,000 characters

/**
 * Text Skland sends as rich text: a JSON list of pieces such as
 * [{ "type": "text", "content": "...", "color": "#FFFFFF73" }, { ..., "fontSize": 500 }],
 * or plain text. Returns [{ text, strong }]: strong for the pieces Skland highlights
 * (a size or a colour other than the plain white). Never HTML: callers add text nodes.
 */
export function richText(value) {
    if (typeof value !== 'string') return []
    const source = value.slice(0, MAX_RICH_TEXT).trim()
    if (!source) return []
    if (source.startsWith('[')) {
        let parts = null
        try { parts = JSON.parse(source) } catch { /* plain text that starts with [ */ }
        if (Array.isArray(parts)) {
            return parts.filter(isObject)
                .map(part => ({
                    text: typeof part.content === 'string' ? part.content.replace(/\s+/g, ' ') : '',
                    strong: part.fontSize != null || (typeof part.color === 'string' && !/^#ffffff/i.test(part.color))
                }))
                .filter(part => part.text) // a lone space between pieces stays
        }
    }
    return [{ text: source.replace(/\s+/g, ' '), strong: false }]
}

/** The pieces of richText() as one line of plain text. */
export const plainText = parts => parts.map(part => part.text).join('').replace(/\s+/g, ' ').trim()


function operator(value) {
    if (!isObject(value)) return null
    const id = idOf(value.id) ?? idOf(value.charId)
    const name = text(value.name)
    if (!id && !name) return null
    return {
        id: id ?? name,
        name: name || id,
        image: pictureOf(value) || operatorPicture(id),
        rarity: count(value.rarity),
        profession: text(value.profession),
        elite: count(value.evolvePhase),
        level: count(value.level),
        upgrade: count(value.upgradePhase)
    }
}

const operators = value => (Array.isArray(value) ? value.map(operator).filter(Boolean) : null)

/** Display fields of a stored run; null (or empty lists) where the record does not say. */
export function readRun(stored) {
    const raw = isObject(stored?.raw) ? stored.raw : {}
    const start = tsMs(raw.startTs)
    const end = tsMs(raw.endTs)
    const bandId = idOf(raw.band?.id)
    const bandName = text(raw.band?.name)
    const relicIds = list(raw.gainRelicList).map(item => idOf(isObject(item) ? item.id : item)).filter(Boolean)
    return {
        uid: stored?.uid ?? '',
        topicId: stored?.topicId ?? '',
        id: stored?.id ?? '',
        favoured: Boolean(stored?.favoured),
        mode: text(raw.mode),
        grade: count(raw.modeGrade),
        success: flag(raw.success),
        score: num(raw.score),
        start,
        end: end ?? stored?.endTs ?? start,
        seconds: start !== null && end !== null && end >= start ? Math.round((end - start) / 1000) : null,
        summary: richText(raw.endingText),
        lastStage: text(raw.lastStage),
        seed: text(raw.seed),
        band: bandId || bandName ? { id: bandId ?? bandName, name: bandName || bandId, image: pictureOf(raw.band) } : null,
        tags: list(raw.tagList).filter(isObject).map(tag => ({ id: idOf(tag.id) ?? '', name: text(tag.name) })).filter(tag => tag.id || tag.name),
        totems: list(raw.totemList).filter(isObject).map(item => ({ id: idOf(item.id) ?? '', count: count(item.count) ?? 1 })).filter(item => item.id),
        relicIds,
        init: operators(raw.initChars),
        troop: operators(raw.troopChars),
        last: operators(raw.lastChars),
        counts: {
            zones: count(raw.cntCrossedZone),
            nodes: count(raw.cntArrivedNode),
            normal: count(raw.cntBattleNormal),
            elite: count(raw.cntBattleElite),
            boss: count(raw.cntBattleBoss),
            relics: count(raw.cntGainRelicItem) ?? (Array.isArray(raw.gainRelicList) ? relicIds.length : null),
            upgrades: count(raw.cntRecruitUpgrade)
        }
    }
}

/** Newest first; a run without any time goes last. */
export const byNewest = (a, b) => (b.end ?? -Infinity) - (a.end ?? -Infinity) || String(b.id).localeCompare(String(a.id))

// ---------- figures for one theme ----------

/** Code-point order: ties sort the same in every browser language. */
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

const average = values => {
    const known = values.filter(value => value !== null)
    return { value: known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null, n: known.length }
}

/** The operators a run fielded: its troop, else its starting operators; null when neither is known. */
export const fielded = run => run.troop ?? run.init

/**
 * Figures over the runs of one theme (readRun output): counts and success rate, the
 * highest difficulty cleared, runs per difficulty, favourite squads, most-used operators
 * and averages. Each average says how many runs it rests on.
 */
export function topicStats(runs, { squadLimit = 3, operatorLimit = 8 } = {}) {
    const known = runs.filter(run => run.success !== null)
    const wins = known.filter(run => run.success)
    const cleared = wins.map(run => run.grade).filter(grade => grade !== null)

    const grades = new Map()
    for (const run of runs) {
        if (run.grade === null) continue
        const entry = grades.get(run.grade) ?? { grade: run.grade, n: 0, wins: 0, known: 0 }
        entry.n++
        if (run.success !== null) entry.known++
        if (run.success) entry.wins++
        grades.set(run.grade, entry)
    }

    const squads = new Map()
    for (const run of runs) {
        if (!run.band) continue
        const entry = squads.get(run.band.id) ?? { id: run.band.id, name: run.band.name, image: '', n: 0, wins: 0, known: 0 }
        entry.image ||= run.band.image
        entry.n++
        if (run.success !== null) entry.known++
        if (run.success) entry.wins++
        squads.set(run.band.id, entry)
    }

    const ops = new Map()
    let opSample = 0
    for (const run of runs) {
        const team = fielded(run)
        if (!team) continue
        opSample++
        // Each operator counts once per run, however many copies the troop lists.
        for (const op of new Map(team.map(item => [item.id, item])).values()) {
            const entry = ops.get(op.id) ?? { id: op.id, name: op.name, image: '', n: 0 }
            entry.image ||= op.image
            entry.n++
            ops.set(op.id, entry)
        }
    }

    const times = runs.map(run => run.end).filter(end => end !== null)
    const top = (map, limit) => [...map.values()].sort((a, b) => b.n - a.n || order(a.id, b.id)).slice(0, limit)
    return {
        runs: runs.length,
        known: known.length,
        wins: wins.length,
        rate: known.length ? wins.length / known.length : null,
        bestGrade: cleared.length ? Math.max(...cleared) : null,
        bestScore: runs.reduce((best, run) => (run.score !== null && (best === null || run.score > best) ? run.score : best), null),
        grades: [...grades.values()].sort((a, b) => b.grade - a.grade),
        squads: top(squads, squadLimit),
        operators: top(ops, operatorLimit),
        opSample,
        averages: {
            score: average(runs.map(run => run.score)),
            seconds: average(runs.map(run => run.seconds)),
            nodes: average(runs.map(run => run.counts.nodes)),
            zones: average(runs.map(run => run.counts.zones)),
            boss: average(runs.map(run => run.counts.boss))
        },
        first: times.length ? Math.min(...times) : null,
        last: times.length ? Math.max(...times) : null
    }
}

// ---------- career, shown as Skland sends it ----------

/**
 * The lifetime block of a theme: highest clear (difficulty, grade, endings) and every
 * top-level number, in Skland's order. Nested blocks (theme-specific) are left out.
 */
export function careerFigures(career) {
    if (!isObject(career)) return null
    const clear = isObject(career.clearInfo) ? career.clearInfo : null
    const numbers = []
    for (const [key, value] of Object.entries(career)) {
        if (key === 'clearInfo') continue
        const parsed = num(value)
        if (parsed !== null && typeof value !== 'boolean') numbers.push({ key, value: parsed })
    }
    return {
        difficulty: count(clear?.difficulty),
        grade: count(clear?.grade),
        endings: list(clear?.endings).map(item => (isObject(item) ? text(item.name) || text(item.id) : text(item))).filter(Boolean),
        numbers
    }
}

/** Pictures of relics (收藏品) from a theme's itemInfo, where Skland gives one. */
export function itemPictures(itemInfo) {
    const pictures = new Map()
    if (!isObject(itemInfo)) return pictures
    for (const [key, item] of Object.entries(itemInfo)) {
        const url = pictureOf(item)
        if (url) pictures.set(key, url)
    }
    return pictures
}

/** Names of relics (收藏品) from a theme's itemInfo; ids without a name are left out. */
export function itemNames(itemInfo) {
    const names = new Map()
    if (!isObject(itemInfo)) return names
    for (const [key, item] of Object.entries(itemInfo)) {
        const name = text(item?.name)
        if (name) names.set(key, name)
    }
    return names
}

/** Themes to show, in Skland's order where known, then any others that have runs. */
export function topicOrder(infos, runs) {
    const latest = [...infos].sort((a, b) => b.fetchedAt - a.fetchedAt)[0]
    const names = new Map()
    const pictures = new Map()
    for (const info of [...infos].sort((a, b) => a.fetchedAt - b.fetchedAt)) {
        for (const topic of [...(info.topics ?? []), info.topic ? { ...info.topic, id: info.topicId } : null]) {
            if (!topic) continue
            if (topic.name) names.set(topic.id, topic.name)
            // Stored before the host check existed, or changed since: checked again here.
            if (imageUrl(topic.pic)) pictures.set(topic.id, imageUrl(topic.pic))
        }
    }
    const ids = [...(latest?.topics ?? []).map(topic => topic.id)]
    for (const id of [...infos.map(info => info.topicId), ...runs.map(run => run.topicId)]) if (!ids.includes(id)) ids.push(id)
    return ids.filter(validTopicId).map(id => ({ id, name: names.get(id) ?? id, pic: pictures.get(id) ?? '' }))
}

// ---------- field names, for checking the schema against a real account ----------

/**
 * Field names (never values) seen in stored runs, their operator entries, and the
 * career and history blocks: lets the owner confirm the shape without sharing data.
 */
export function rogueFields(stored, infos) {
    const keys = { response: new Set(), run: new Set(), operator: new Set(), band: new Set(), career: new Set(), clearInfo: new Set(), history: new Set(), selected: new Set() }
    const add = (set, value) => { if (isObject(value)) for (const key of Object.keys(value)) set.add(key) }
    for (const { raw } of stored) {
        add(keys.run, raw)
        add(keys.band, raw?.band)
        for (const field of ['initChars', 'troopChars', 'lastChars']) for (const op of list(raw?.[field])) add(keys.operator, op)
    }
    for (const info of infos) {
        for (const key of info.responseKeys ?? []) keys.response.add(key)
        add(keys.career, info.career)
        add(keys.clearInfo, info.career?.clearInfo)
        add(keys.history, info.history)
        // Whether the answer's selected theme was the one asked for.
        keys.selected.add(info.selected ? (info.selected === info.topicId ? 'requested' : 'other') : 'none')
    }
    return Object.fromEntries(Object.entries(keys).map(([kind, set]) => [kind, [...set].sort()]))
}
