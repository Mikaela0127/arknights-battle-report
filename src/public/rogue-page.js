// The Integrated Strategies (集成战略) part of the page: the switch between the two
// reports, the update button and the report itself. The Stronghold Protocol report in
// app.js is left as it is; the switch only hides its sections through main[data-view].
import { BOOTSTRAP_TOPIC, collectRogue, runsFromResponse, topicInfoFrom, topicOrder } from './rogue-core.js'
import { openRogueStore } from './rogue-db.js'
import { renderRogueReport } from './rogue-view.js'
import { attachSlider } from './slider.js'

const VIEW_KEY = 'abr.view' // 'stronghold' | 'rogue'
const TOPIC_KEY = 'abr.rogue.topic' // theme last shown
const VIEWS = ['stronghold', 'rogue']
const RUN_LIMIT = 20

const storage = {
    get: key => { try { return globalThis.localStorage?.getItem(key) ?? '' } catch { return '' } },
    set: (key, value) => { try { globalThis.localStorage?.setItem(key, value) } catch { /* not kept */ } }
}

/**
 * ctx: { t(key, params), language(), session() → { client, uid, viewUid, pickedUid, roles },
 * isBusy(), setBusy(busy), errorText(error) }. The update takes the page's busy lock,
 * so it never runs beside a Stronghold Protocol sync, import or backup.
 */
export function createRoguePage(ctx) {
    const $ = id => document.getElementById(id)
    let store = null
    let view = VIEWS.includes(storage.get(VIEW_KEY)) ? storage.get(VIEW_KEY) : 'stronghold'
    let topicId = storage.get(TOPIC_KEY)
    let roleUid = '' // a role picked in this view's own role list; '' follows the account
    let showAll = false
    let seq = 0
    let placeViewPill = null

    function controls() {
        const { client, uid } = ctx.session()
        const busy = ctx.isBusy()
        $('rogue-update').disabled = busy || !client || !uid || !store
        $('rogue-update').hidden = !client
        $('rogue-bind').hidden = Boolean(client)
        $('rogue-clear').disabled = busy || !store
    }

    function applyView() {
        document.querySelector('main').dataset.view = view
        for (const tab of document.querySelectorAll('#view-switch [data-view]')) {
            const selected = tab.dataset.view === view
            tab.setAttribute('aria-selected', String(selected))
            tab.tabIndex = selected ? 0 : -1
        }
        $('rogue').hidden = view !== 'rogue'
        placeViewPill ??= attachSlider($('view-switch'), 'view')
        placeViewPill(true)
    }

    function setView(next) {
        if (!VIEWS.includes(next) || next === view) return
        view = next
        storage.set(VIEW_KEY, view)
        applyView()
        void refresh()
    }

    /** The role this view shows: one picked here, else the account's, else the only one stored. */
    function shownUid(uids) {
        const { uid, viewUid, pickedUid } = ctx.session()
        if (roleUid && uids.includes(roleUid)) return roleUid
        for (const candidate of [uid, viewUid, pickedUid]) if (candidate) return candidate
        return uids[0] ?? ''
    }

    function renderRoles(uids, shown) {
        const names = new Map(ctx.session().roles.map(role => [role.uid, role.name]))
        const all = [...new Set([shown, ...uids].filter(Boolean))]
        $('rogue-role-filter').hidden = all.length < 2
        $('rogue-role').replaceChildren(...all.map(uid => {
            const option = document.createElement('option')
            option.value = uid
            option.textContent = `${names.get(uid) || '—'} · ${ctx.t('roles.uid', { uid })}`
            option.selected = uid === shown
            return option
        }))
    }

    /** Redraws the view; a storage failure shows the "cannot store" note instead of throwing. */
    function refresh() {
        return draw().catch(() => {
            $('rogue-empty').textContent = ctx.t('rogue.unavailable')
            $('rogue-empty').hidden = false
        })
    }

    async function draw() {
        controls()
        placeViewPill?.(false)
        if (view !== 'rogue') return
        const current = ++seq
        const { t } = ctx
        if (!store) {
            $('rogue-empty').textContent = t('rogue.unavailable')
            $('rogue-empty').hidden = false
            $('rogue-report').replaceChildren()
            return
        }
        const uids = await store.uids()
        const uid = shownUid(uids)
        const [stored, infos] = uid ? await Promise.all([store.runs(uid), store.topics(uid)]) : [[], []]
        if (current !== seq) return // a newer refresh started meanwhile
        renderRoles(uids, uid)
        const nothing = !stored.length && !infos.length
        $('rogue-empty').hidden = !nothing
        $('rogue-empty').textContent = nothing ? t(ctx.session().client ? 'rogue.emptyBound' : 'rogue.empty') : ''
        const shown = renderRogueReport($('rogue-report'), {
            stored, infos, topicId, limit: showAll ? 0 : RUN_LIMIT, t, language: ctx.language(),
            onTopic: id => {
                topicId = id
                storage.set(TOPIC_KEY, id)
                showAll = false
                void refresh()
            },
            onShowAll: () => {
                showAll = true
                void refresh()
            }
        })
        if (shown) topicId = shown
    }

    function showError(text) {
        $('rogue-error').textContent = text
        $('rogue-error').hidden = !text
    }

    async function update() {
        const { client, uid } = ctx.session()
        if (ctx.isBusy() || !client || !uid || !store) return
        const stillBound = () => ctx.session().client === client
        const { t } = ctx
        ctx.setBusy(true)
        showError('')
        $('rogue-status').textContent = t('rogue.running', { n: 1 })
        try {
            // The theme list comes from Skland's first answer; a stored list names the first theme to ask.
            const known = topicOrder(await store.topics(uid), [])
            const result = await collectRogue(client, uid, {
                firstTopic: known[0]?.id ?? BOOTSTRAP_TOPIC,
                stillCurrent: stillBound,
                onTopic: (id, index, total) => {
                    $('rogue-status').textContent = total
                        ? t('rogue.runningOf', { n: index + 1, total })
                        : t('rogue.running', { n: index + 1 })
                }
            })
            if (!result || !stillBound()) return
            const seenAt = Date.now()
            const runs = []
            const infos = []
            let mismatched = 0
            for (const { topicId: id, data } of result.results) {
                const read = runsFromResponse(uid, id, data, seenAt)
                runs.push(...read.runs)
                mismatched += read.mismatched
                infos.push(topicInfoFrom(uid, id, data, seenAt))
            }
            const added = await store.putRuns(runs)
            await store.putTopics(infos)
            const total = await store.countRuns(uid)
            if (!stillBound()) return
            roleUid = '' // show the role just updated
            $('rogue-status').textContent = [
                t('rogue.done', { topics: result.results.length, added, total }),
                result.failed.length ? t('rogue.failedTopics', { n: result.failed.length }) : null,
                mismatched ? t('rogue.mismatched', { n: mismatched }) : null
            ].filter(Boolean).join(' ')
        } catch (error) {
            if (stillBound()) {
                $('rogue-status').textContent = ''
                showError(ctx.errorText(error))
            }
        } finally {
            if (stillBound()) ctx.setBusy(false)
            await refresh()
        }
    }

    async function clear() {
        if (ctx.isBusy() || !store) return
        if (!confirm(ctx.t('rogue.clearConfirm'))) return
        ctx.setBusy(true)
        showError('')
        try {
            await store.clear()
            $('rogue-status').textContent = ctx.t('rogue.cleared')
        } catch {
            $('rogue-status').textContent = ''
            showError(ctx.t('rogue.clearFailed'))
        } finally {
            ctx.setBusy(false)
        }
        await refresh()
    }

    /** Status lines were written in the previous language; drop them. */
    function languageChanged() {
        $('rogue-status').textContent = ''
        showError('')
    }

    async function start() {
        const tabs = [...document.querySelectorAll('#view-switch [data-view]')]
        for (const tab of tabs) {
            tab.addEventListener('click', () => setView(tab.dataset.view))
            tab.addEventListener('keydown', event => {
                const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
                if (!step) return
                event.preventDefault()
                const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length]
                setView(next.dataset.view)
                next.focus()
            })
        }
        $('rogue-update').addEventListener('click', () => void update())
        $('rogue-clear').addEventListener('click', () => void clear())
        $('rogue-role').addEventListener('change', event => {
            roleUid = event.target.value
            showAll = false
            void refresh()
        })
        try {
            store = await openRogueStore()
        } catch {
            store = null
        }
        applyView()
    }

    return { start, refresh, controls, languageChanged }
}
