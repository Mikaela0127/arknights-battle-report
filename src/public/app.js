import { LANGUAGES, initialLanguage, saveLanguage, translate } from './i18n.js'
import { PLATFORMS, buildSnippet, detectPlatform, platformNames } from './platform.js'
import { SklandError, createClient, normalizeCred } from './skland.js'
import { buildExport, missingVersions, parseArchive, toStoredMatch } from './archive-core.js'
import { openArchive } from './archive-db.js'
import { RANGES, nameIndex } from './report-core.js'
import { renderMatchCards, renderReport } from './report-view.js'

const $ = id => document.getElementById(id)
const MAX_IMPORT_BYTES = 200 * 1024 * 1024
const RECENT_LIMIT = 30
const RANGE_KEY = 'abr.range'
const THEME_KEY = 'abr.theme'

function savedRange() {
    try {
        const value = globalThis.localStorage?.getItem(RANGE_KEY)
        return RANGES.includes(value) ? value : 'season'
    } catch {
        return 'season'
    }
}

const state = {
    language: initialLanguage(globalThis.localStorage, navigator),
    platform: detectPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints }),
    client: null, // holds the Cred; memory only
    roles: [], // roles of the bound account
    uid: '', // role used for fetching
    storedRoles: [], // roles known from the archive, bound or not
    viewUid: '', // role shown in the match list; '' = all
    showAll: false,
    range: savedRange(),
    reportData: { matches: [], resources: [], names: nameIndex([]) },
    busy: false,
    archive: null,
    viewSeq: 0
}
const t = (key, params) => translate(state.language, key, params)

// ---------- language ----------

function renderLanguages() {
    $('language-pick').replaceChildren(...LANGUAGES.map(({ code, name }) => {
        const option = document.createElement('option')
        option.value = code
        option.lang = code
        option.textContent = name
        option.selected = code === state.language
        return option
    }))
}

// ---------- theme and header ----------

function renderTheme() {
    const dark = document.documentElement.dataset.theme === 'dark'
    const button = $('theme-button')
    button.textContent = '☾'
    button.setAttribute('aria-pressed', String(dark))
    button.setAttribute('aria-label', t('theme.dark'))
    button.title = t('theme.dark')
}

function toggleTheme() {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    try { globalThis.localStorage?.setItem(THEME_KEY, theme) } catch { /* not saved */ }
    renderTheme()
}

/** Unbound: a prominent bind button. Bound: a small round badge with the role's initial. */
function renderAccountButton() {
    const button = $('account-button')
    const role = state.roles.find(item => item.uid === state.uid)
    const bound = Boolean(state.client)
    button.classList.toggle('bound', bound)
    button.textContent = bound ? Array.from(role?.name || '?')[0] : t('account.bind')
    button.setAttribute('aria-label', bound ? t('account.menu', { name: role?.name || role?.uid || '—' }) : t('account.bind'))
    button.title = bound ? button.getAttribute('aria-label') : ''
    $('bind').hidden = bound
    $('account').hidden = !bound
    $('account-menu').setAttribute('aria-labelledby', bound ? 'roles-heading' : 'bind-heading')
}

function setLanguage(code) {
    state.language = code
    saveLanguage(globalThis.localStorage, code)
    applyLanguage()
}

function applyLanguage() {
    document.documentElement.lang = state.language
    document.title = t('app.title')
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n)
    for (const node of document.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder)
    for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', t(node.dataset.i18nLabel))
    // Status lines were written in the previous language; drop them.
    for (const id of ['copy-status', 'sync-status', 'archive-status']) $(id).textContent = ''
    for (const id of ['bind-error', 'sync-error']) showError(id, '')
    renderLanguages()
    renderTheme()
    renderPlatform()
    renderRoles()
    renderAccountButton()
    void refreshArchiveView()
}

// ---------- binding guide ----------

function renderPlatform() {
    const pick = $('platform-pick')
    pick.replaceChildren(...PLATFORMS.map(id => {
        const { browser, os } = platformNames(id)
        const option = document.createElement('option')
        option.value = id
        option.textContent = id === 'mobile' ? os : `${browser} · ${os}`
        option.selected = id === state.platform
        return option
    }))
    const detected = detectPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints })
    $('platform-detected').textContent = t('step2.detected', platformNames(detected))
    $('platform-instruction').textContent = t(`step2.${state.platform}`)
    $('snippet').textContent = buildSnippet(t('console.ok'), t('console.missing'))
    $('copy-status').textContent = ''
}

async function copySnippet() {
    try {
        await navigator.clipboard.writeText($('snippet').textContent)
        $('copy-status').textContent = t('step3.copied')
    } catch {
        // Clipboard refused: select the text so the player can copy it by hand.
        const range = document.createRange()
        range.selectNodeContents($('snippet'))
        getSelection().removeAllRanges()
        getSelection().addRange(range)
    }
}

function errorText(error) {
    if (!(error instanceof SklandError)) return t('err.server')
    return {
        rejected: t('err.rejected'),
        network: t('err.network'),
        signature: t('err.clock'),
        unsupported: t('err.unsupported'),
        noSeason: t('sync.noSeason')
    }[error.kind] ?? t('err.server')
}

function showError(id, text) {
    $(id).textContent = text
    $(id).hidden = !text
}

async function bind() {
    if (state.busy) return
    // Clear the clipboard while the click still counts as a user gesture.
    navigator.clipboard?.writeText('').catch(() => {})
    const input = $('cred')
    const cred = normalizeCred(input.value)
    if (!cred) return showError('bind-error', t('err.format'))
    showError('bind-error', '')
    setBusy(true)
    try {
        const client = createClient(cred)
        const roles = await client.roles()
        if (!roles.length) {
            input.value = ''
            return showError('bind-error', t('err.noRoles'))
        }
        input.value = ''
        state.client = client
        state.roles = roles
        state.uid = roles[0].uid
        state.viewUid = state.uid
        $('sync-status').textContent = ''
        showError('sync-error', '')
        await state.archive?.putRoles(roles)
        await loadStoredRoles()
        renderRoles()
        renderAccountButton()
        await refreshArchiveView()
    } catch (error) {
        if (error instanceof SklandError && error.kind === 'rejected') input.value = ''
        showError('bind-error', errorText(error))
    } finally {
        setBusy(false)
    }
}

function unbind() {
    // A sync still running sees state.client change and stops before its next request.
    state.client = null
    state.roles = []
    state.uid = ''
    $('cred').value = ''
    renderAccountButton()
    $('sync-status').textContent = ''
    showError('sync-error', '')
    setBusy(false)
    void refreshArchiveView()
}

function setBusy(busy) {
    state.busy = busy
    $('bind-button').disabled = busy
    $('sync-button').disabled = busy || !state.client || !state.uid || !state.archive
    for (const button of $('roles').querySelectorAll('button')) button.disabled = busy || button.dataset.uid === state.uid
    const noArchive = !state.archive
    $('export-button').disabled = busy || noArchive
    $('clear-button').disabled = busy || noArchive
    $('import-file').disabled = busy || noArchive
    $('import-label').classList.toggle('disabled', busy || noArchive)
}

// ---------- roles and sync ----------

function renderRoles() {
    const list = $('roles')
    list.replaceChildren(...state.roles.map(role => {
        const item = document.createElement('li')
        item.className = role.uid === state.uid ? 'selected' : ''
        const name = document.createElement('strong')
        name.textContent = role.name || '—'
        const meta = document.createElement('span')
        meta.className = 'note'
        meta.textContent = [role.channel && t('roles.server', { channel: role.channel }), t('roles.uid', { uid: role.uid })]
            .filter(Boolean).join(' · ')
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'secondary'
        button.dataset.uid = role.uid
        button.textContent = t('roles.select')
        button.addEventListener('click', () => {
            if (state.busy) return
            state.uid = role.uid
            state.viewUid = role.uid
            $('sync-status').textContent = ''
            showError('sync-error', '')
            renderRoles()
            renderAccountButton()
            void refreshArchiveView()
        })
        item.append(name, meta, button)
        return item
    }))
    setBusy(state.busy)
}

async function sync() {
    if (state.busy || !state.client || !state.uid || !state.archive) return
    const { client, uid } = state
    const stillBound = () => state.client === client
    setBusy(true)
    showError('sync-error', '')
    $('sync-status').textContent = t('sync.running')
    try {
        const current = await client.resource(uid)
        if (!stillBound()) return
        const seasonId = String(current?.versionInfo?.seasonId ?? '')
        const versionId = String(current?.versionInfo?.versionId ?? '')
        if (!seasonId) throw new SklandError('noSeason')
        const records = await client.history(uid, seasonId)
        if (!stillBound()) return
        const seenAt = Date.now()
        const matches = records.map(raw => toStoredMatch(uid, raw, seenAt, seasonId)).filter(Boolean)
        const added = await state.archive.putMatches(matches)

        // Keep the metadata each stored version needs; older versions one at a time.
        const have = await state.archive.resourceKeys()
        const known = (season, version) => have.has(JSON.stringify([season, version]))
        const resources = []
        if (versionId && !known(seasonId, versionId)) resources.push({ seasonId, versionId, fetchedAt: seenAt, data: current })
        for (const version of missingVersions(seasonId, records, known)) {
            if (version === versionId) continue
            if (!stillBound()) return
            let older = null
            try {
                older = await client.resource(uid, seasonId, version)
            } catch (error) {
                // An old version Skland no longer serves is skipped; a lost connection or Cred stops the loop.
                if (!(error instanceof SklandError) || error.kind !== 'server') throw error
            }
            if (String(older?.versionInfo?.seasonId) === seasonId && String(older?.versionInfo?.versionId) === version) {
                resources.push({ seasonId, versionId: version, fetchedAt: Date.now(), data: older })
            }
        }
        if (!stillBound()) return
        await state.archive.putResources(resources)

        const total = await state.archive.countMatches(uid)
        if (stillBound() && state.uid === uid) $('sync-status').textContent = t('sync.done', { total, added })
    } catch (error) {
        if (stillBound() && state.uid === uid) {
            $('sync-status').textContent = ''
            showError('sync-error', errorText(error))
        }
    } finally {
        if (stillBound()) setBusy(false)
        await loadStoredRoles()
        await refreshArchiveView()
    }
}

// ---------- archive ----------

async function loadStoredRoles() {
    if (!state.archive) return
    state.storedRoles = await state.archive.getRoles()
}

function knownRoles() {
    const roles = new Map(state.storedRoles.map(role => [role.uid, role]))
    for (const role of state.roles) roles.set(role.uid, role)
    return [...roles.values()]
}

function renderRoleFilter(roles) {
    const select = $('matches-role')
    const options = [{ uid: '', label: t('matches.allRoles') }, ...roles.map(role => ({
        uid: role.uid, label: `${role.name || '—'} · ${t('roles.uid', { uid: role.uid })}`
    }))]
    select.replaceChildren(...options.map(({ uid, label }) => {
        const option = document.createElement('option')
        option.value = uid
        option.textContent = label
        option.selected = uid === state.viewUid
        return option
    }))
    $('matches-filter').hidden = roles.length < 2
}

async function refreshArchiveView() {
    const seq = ++state.viewSeq
    if (!state.archive) {
        $('archive-count').textContent = t('archive.unavailable')
        setBusy(state.busy)
        return
    }
    const roles = knownRoles()
    if (state.viewUid && !roles.some(role => role.uid === state.viewUid)) state.viewUid = ''
    const viewUid = state.viewUid
    const [total, everything, resources] = await Promise.all([
        state.archive.countMatches(),
        state.archive.recentMatches(viewUid || null, 0),
        state.archive.getResources()
    ])
    if (seq !== state.viewSeq) return // a newer refresh started meanwhile
    const shownTotal = everything.length
    const matches = state.showAll ? everything : everything.slice(0, RECENT_LIMIT)
    state.reportData = { matches: everything, resources, names: nameIndex(resources) }
    renderReportView()
    $('archive-count').textContent = t('archive.count', { n: total })
    $('welcome').hidden = total > 0 || Boolean(state.client)
    renderRoleFilter(roles)
    const roleNames = new Map(roles.map(role => [role.uid, role.name || role.uid]))
    $('matches-empty').hidden = matches.length > 0
    renderMatchCards($('matches-list'), {
        matches, names: state.reportData.names, roleNames: !viewUid && roles.length > 1 ? roleNames : null, t, language: state.language
    })
    const limited = matches.length < shownTotal
    $('matches-limited').hidden = !limited
    $('matches-limited').textContent = limited ? t('matches.limited', { shown: matches.length, n: shownTotal }) : ''
    $('show-all').hidden = !limited
    setBusy(state.busy)
}

/** Draws the report from the data the last archive refresh read; no IndexedDB access. */
function renderReportView() {
    const { matches, resources, names } = state.reportData
    const root = $('report')
    root.hidden = matches.length === 0
    if (!matches.length) return root.replaceChildren()
    renderReport(root, {
        matches,
        resources,
        names,
        range: state.range,
        now: Date.now(),
        t,
        language: state.language,
        onRange: range => {
            state.range = range
            try { globalThis.localStorage?.setItem(RANGE_KEY, range) } catch { /* not saved */ }
            renderReportView()
        }
    })
}

async function exportArchive() {
    if (state.busy || !state.archive) return
    const data = buildExport(await state.archive.dump(), Date.now())
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `arknights-battle-report-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

async function importArchive(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || state.busy || !state.archive) return
    setBusy(true)
    try {
        if (file.size > MAX_IMPORT_BYTES) throw new Error('too large')
        const { roles, matches, resources } = parseArchive(JSON.parse(await file.text()))
        const added = await state.archive.putMatches(matches)
        await state.archive.putRoles(roles)
        await state.archive.putResources(resources)
        $('archive-status').textContent = t('archive.imported', { added, skipped: matches.length - added })
    } catch {
        $('archive-status').textContent = t('archive.importError')
    } finally {
        setBusy(false)
    }
    await loadStoredRoles()
    await refreshArchiveView()
}

async function clearArchive() {
    if (state.busy || !state.archive) return
    if (!confirm(t('archive.clearConfirm'))) return
    setBusy(true)
    try {
        await state.archive.clear()
    } finally {
        setBusy(false)
    }
    $('archive-status').textContent = ''
    await loadStoredRoles()
    await refreshArchiveView()
}

// ---------- start ----------

async function start() {
    $('language-pick').addEventListener('change', event => setLanguage(event.target.value))
    // Menus open just below the header, whose height changes when it wraps or zooms.
    new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${document.querySelector('.top').offsetHeight}px`))
        .observe(document.querySelector('.top'))
    $('theme-button').addEventListener('click', toggleTheme)
    $('platform-pick').addEventListener('change', event => {
        state.platform = event.target.value
        renderPlatform()
    })
    $('copy-snippet').addEventListener('click', copySnippet)
    $('bind-button').addEventListener('click', bind)
    $('cred').addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault()
            void bind()
        }
    })
    $('sync-button').addEventListener('click', sync)
    $('unbind-button').addEventListener('click', unbind)
    $('export-button').addEventListener('click', exportArchive)
    $('import-file').addEventListener('change', importArchive)
    $('clear-button').addEventListener('click', clearArchive)
    $('matches-role').addEventListener('change', event => {
        state.viewUid = event.target.value
        state.showAll = false
        void refreshArchiveView()
    })
    $('show-all').addEventListener('click', () => {
        state.showAll = true
        void refreshArchiveView()
    })
    try {
        state.archive = await openArchive()
        await loadStoredRoles()
    } catch {
        state.archive = null
    }
    applyLanguage()
}

void start()
