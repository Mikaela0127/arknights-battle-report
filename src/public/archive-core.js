// Pure rules for the local match archive (R11): what a stored match looks like, how a
// fetched or imported match merges with a stored one, and the export file format.
// No DOM, storage or network here, so the rules can be tested in Node.

export const ARCHIVE_FORMAT = 'arknights-battle-report.archive'
export const ARCHIVE_VERSION = 1
const MAX_ID_LENGTH = 128
const MAX_TEXT_LENGTH = 256

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
export const validUid = value => typeof value === 'string' && /^\d{1,24}$/.test(value)
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH
const validTime = value => Number.isSafeInteger(value) && value > 0

export function matchId(raw) {
    const id = raw?.id
    if (typeof id === 'string' && validId(id.trim())) return id.trim()
    if (Number.isSafeInteger(id) && id >= 0) return String(id)
    return null
}

/** Seconds or milliseconds → milliseconds; null when missing or invalid. */
export function endTimeMs(raw) {
    const value = Number(raw?.gameEndTs)
    if (!Number.isFinite(value) || value <= 0) return null
    const ms = value < 1e12 ? value * 1000 : value
    return Number.isSafeInteger(Math.round(ms)) ? Math.round(ms) : null
}

/** A fetched record as stored; null if it has no usable id. */
export function toStoredMatch(uid, raw, seenAt, seasonId = '') {
    if (!validUid(uid) || !isObject(raw)) return null
    const id = matchId(raw)
    if (!id) return null
    return {
        uid, id,
        seasonId: String(raw.activityId ?? '') || seasonId,
        versionId: String(raw.versionId ?? ''),
        endTs: endTimeMs(raw),
        firstSeenAt: seenAt,
        lastSeenAt: seenAt,
        raw
    }
}

const hasValue = value => value !== undefined && value !== null && value !== '' &&
    !(Array.isArray(value) && value.length === 0)

/**
 * Merge two copies of the same match without ever losing data. The copy seen later
 * wins field by field, but only with a real value: a field it lacks, or has as
 * null / '' / [], keeps the other copy's value. Order is by lastSeenAt, so importing
 * an old backup does not overwrite newer data.
 */
export function mergeMatch(stored, incoming) {
    if (!stored) return incoming
    const [older, newer] = incoming.lastSeenAt >= stored.lastSeenAt ? [stored, incoming] : [incoming, stored]
    const raw = { ...older.raw }
    for (const [key, value] of Object.entries(newer.raw)) {
        if (hasValue(value) || !hasValue(raw[key])) raw[key] = value
    }
    return {
        ...older,
        seasonId: newer.seasonId || older.seasonId,
        versionId: newer.versionId || older.versionId,
        endTs: newer.endTs ?? older.endTs,
        firstSeenAt: Math.min(stored.firstSeenAt, incoming.firstSeenAt),
        lastSeenAt: Math.max(stored.lastSeenAt, incoming.lastSeenAt),
        raw
    }
}

/** Of two copies of the same season metadata, keep the one fetched later. */
export const newerResource = (a, b) => (!a || b.fetchedAt >= a.fetchedAt ? b : a)

export function buildExport({ roles, matches, resources }, exportedAt) {
    return {
        format: ARCHIVE_FORMAT,
        version: ARCHIVE_VERSION,
        exportedAt: new Date(exportedAt).toISOString(),
        roles, matches, resources
    }
}

const text = (value, max = MAX_TEXT_LENGTH) => String(value ?? '').slice(0, max)

/**
 * Check an imported file. Returns { roles, matches, resources, dropped } with only
 * valid entries; throws if it is not an archive of this format, or if it has matches
 * and none of them is valid.
 */
export function parseArchive(data) {
    if (!isObject(data) || data.format !== ARCHIVE_FORMAT || data.version !== ARCHIVE_VERSION ||
        !Array.isArray(data.matches)) throw new Error('not an archive')
    const roles = (Array.isArray(data.roles) ? data.roles : [])
        .filter(role => isObject(role) && validUid(role.uid))
        .map(role => ({ uid: role.uid, name: text(role.name), channel: text(role.channel) }))
    const matches = data.matches.filter(match => isObject(match) && validUid(match.uid) && validId(match.id) &&
        isObject(match.raw) && matchId(match.raw) === match.id &&
        validTime(match.firstSeenAt) && validTime(match.lastSeenAt))
        .map(match => ({
            uid: match.uid, id: match.id,
            seasonId: text(match.seasonId, MAX_ID_LENGTH), versionId: text(match.versionId, MAX_ID_LENGTH),
            endTs: validTime(match.endTs) ? match.endTs : endTimeMs(match.raw),
            firstSeenAt: Math.min(match.firstSeenAt, match.lastSeenAt),
            lastSeenAt: Math.max(match.firstSeenAt, match.lastSeenAt),
            raw: match.raw
        }))
    if (data.matches.length > 0 && matches.length === 0) throw new Error('no valid matches')
    const resources = (Array.isArray(data.resources) ? data.resources : [])
        .filter(item => isObject(item) && validId(item.seasonId) && validId(item.versionId) && isObject(item.data) &&
            validTime(item.fetchedAt))
        .map(({ seasonId, versionId, fetchedAt, data: resource }) => ({ seasonId, versionId, fetchedAt, data: resource }))
    return { roles, matches, resources, dropped: data.matches.length - matches.length }
}

const present = value => value !== undefined && value !== null && String(value).trim() !== ''

/** Display fields of a stored match; null where the record does not say. */
export function summarizeMatch({ raw, endTs }) {
    const mode = present(raw.modeType) ? String(raw.modeType) : ''
    const difficulty = mode === 'LOCAL' ? 'TRAINING' : present(raw.modeDifficulty) ? String(raw.modeDifficulty) : ''
    let won = null
    if (typeof raw.completeState === 'boolean') won = raw.completeState
    else if (present(raw.completeState) && Number.isFinite(Number(raw.completeState))) won = Number(raw.completeState) > 0
    const rounds = present(raw.passRound) && typeof raw.passRound !== 'boolean' && Number.isSafeInteger(Number(raw.passRound))
        ? Number(raw.passRound) : null
    return { endTs: endTs ?? null, mode, difficulty, won, rounds }
}

/** Version ids used by these records that are not yet in the stored resources. */
export function missingVersions(seasonId, records, haveVersion) {
    return [...new Set(records.map(record => String(record?.versionId ?? '').trim()).filter(Boolean))]
        .filter(versionId => !haveVersion(seasonId, versionId))
}
