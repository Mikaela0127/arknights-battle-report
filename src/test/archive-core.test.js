import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildExport, endTimeMs, mergeMatch, missingVersions, parseArchive, summarizeMatch, toStoredMatch } from '../public/archive-core.js'

const raw = { id: 'm1', activityId: 's', versionId: 'V1', gameEndTs: '1765500000', chessSquad: [{ charId: 'c' }], coinCost: 9 }

test('stores a fetched match with normalized fields', () => {
    const match = toStoredMatch('123', raw, 1000)
    assert.deepEqual({ ...match, raw: undefined }, {
        uid: '123', id: 'm1', seasonId: 's', versionId: 'V1', endTs: 1765500000000, firstSeenAt: 1000, lastSeenAt: 1000, raw: undefined
    })
    assert.equal(toStoredMatch('abc', raw, 1), null)
    assert.equal(toStoredMatch('123', { id: '' }, 1), null)
    assert.equal(toStoredMatch('123', { id: 42 }, 1).id, '42')
    assert.equal(endTimeMs({ gameEndTs: 1765500000123 }), 1765500000123)
    assert.equal(endTimeMs({ gameEndTs: 'x' }), null)
})

test('merging never drops stored fields and keeps the first-seen time', () => {
    const old = toStoredMatch('1', raw, 1000)
    const fresh = toStoredMatch('1', { id: 'm1', activityId: 's', versionId: 'V1', gameEndTs: 1765500000, newField: true }, 2000)
    const merged = mergeMatch(old, fresh)
    assert.equal(merged.raw.coinCost, 9)
    assert.deepEqual(merged.raw.chessSquad, [{ charId: 'c' }])
    assert.equal(merged.raw.newField, true)
    assert.equal(merged.firstSeenAt, 1000)
    assert.equal(merged.lastSeenAt, 2000)
    assert.equal(mergeMatch(undefined, fresh), fresh)
})

test('export → import round trip, and invalid entries are dropped', () => {
    const match = toStoredMatch('1', raw, 1000)
    const file = JSON.parse(JSON.stringify(buildExport({
        roles: [{ uid: '1', name: 'Doc', channel: '官服' }, { uid: 'bad' }],
        matches: [match, { ...match, uid: 'x' }, { ...match, id: 'other' }],
        resources: [{ seasonId: 's', versionId: 'V1', fetchedAt: 1000, data: { chars: [] } }, { seasonId: '', versionId: 'V1', fetchedAt: 1, data: {} }]
    }, 5000)))
    assert.equal(file.exportedAt, new Date(5000).toISOString())
    const parsed = parseArchive(file)
    assert.equal(parsed.roles.length, 1)
    assert.deepEqual(parsed.matches, [match])
    assert.equal(parsed.resources.length, 1)
    assert.ok(!JSON.stringify(file).includes('cred'))
})

test('rejects files that are not archives', () => {
    for (const data of [null, [], {}, { format: 'other', version: 1, matches: [] }, { format: 'arknights-battle-report.archive', version: 2, matches: [] }]) {
        assert.throws(() => parseArchive(data))
    }
})

test('lists versions whose metadata is missing', () => {
    const records = [{ versionId: 'V1' }, { versionId: 'V2' }, { versionId: 'V2' }, { versionId: '' }, {}]
    assert.deepEqual(missingVersions('s', records, (season, version) => version === 'V1'), ['V2'])
})

test('mergeMatch keeps values a later copy lacks or blanks, and orders by lastSeenAt', () => {
    const early = toStoredMatch('1', { id: 'm', passRound: 9, chessSquad: [{ id: 'a' }], note: 'old' }, 100)
    const later = toStoredMatch('1', { id: 'm', passRound: null, chessSquad: [], note: 'new' }, 200)
    const merged = mergeMatch(early, later)
    assert.equal(merged.raw.passRound, 9)
    assert.deepEqual(merged.raw.chessSquad, [{ id: 'a' }])
    assert.equal(merged.raw.note, 'new')
    // Importing the older copy over the newer one does not roll the value back.
    assert.equal(mergeMatch(later, early).raw.note, 'new')
    assert.equal(mergeMatch(later, early).firstSeenAt, 100)
})

test('parseArchive rejects a file whose matches are all invalid, and caps text', () => {
    const base = { format: 'arknights-battle-report.archive', version: 1 }
    assert.throws(() => parseArchive({ ...base, matches: [{ uid: 'x' }] }))
    const ok = parseArchive({
        ...base,
        roles: [{ uid: '1', name: 'n'.repeat(1000) }],
        matches: [{ uid: '1', id: 'm', raw: { id: 'm' }, firstSeenAt: 200, lastSeenAt: 100 }, { bad: true }]
    })
    assert.equal(ok.roles[0].name.length, 256)
    assert.equal(ok.dropped, 1)
    assert.deepEqual([ok.matches[0].firstSeenAt, ok.matches[0].lastSeenAt], [100, 200])
})

test('summarizeMatch treats missing values as unknown, not zero', () => {
    const of = raw => summarizeMatch({ raw, endTs: null })
    assert.equal(of({ completeState: null }).won, null)
    assert.equal(of({ completeState: '' }).won, null)
    assert.equal(of({ completeState: 0 }).won, false)
    assert.equal(of({ completeState: 1 }).won, true)
    assert.equal(of({ completeState: true }).won, true)
    assert.equal(of({ passRound: null }).rounds, null)
    assert.equal(of({ passRound: '' }).rounds, null)
    assert.equal(of({ passRound: false }).rounds, null)
    assert.equal(of({ passRound: 0 }).rounds, 0)
    assert.equal(of({ modeType: 'LOCAL', modeDifficulty: 'HARD' }).difficulty, 'TRAINING')
})
