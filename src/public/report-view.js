// Draws the home-page report from report-core.js figures. DOM only; no style attributes
// in markup (the CSP allows none): presentation comes from classes in styles.css, and the
// few sizes known only at run time are set through the CSSOM.
import { attachSlider } from './slider.js'
import {
    AXES, LEAD_ORDER, NATIONS, RANGES, allianceStyle, isSolo, allianceTier, calibration, dayGrid, grade, highlights, mostUsed, pick, playStyle, radar, rated, readMatch, seedOf,
    selectRange, shade, summary, weekDays
} from './report-core.js'

const SVG = 'http://www.w3.org/2000/svg'
const STYLE_TABS = ['overall', 'alliance']
// Which matches the report reads: all, solo only, or team only (anything timed: not
// SINGLE and not a tutorial). Overall scores solo and team on their own scales and blends them.
export const MODES = ['all', 'solo', 'team']
const inMode = mode => match => mode === 'solo' ? isSolo(match) : mode === 'team' ? !isSolo(match) && match.mode !== 'LOCAL' : true
// The play-style tab shown, kept across re-renders (a new range keeps the tab).
let styleTab = 'overall'

function el(tag, className, ...children) {
    const node = document.createElement(tag)
    if (className) node.className = className
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false))
    return node
}
function svg(tag, attributes = {}) {
    const node = document.createElementNS(SVG, tag)
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
    return node
}

/**
 * Render the report into `root`. `input`: { matches (stored), resources names from
 * nameIndex, range, mode, now, firstStored, t, language, onRange, onMode }.
 */
export function renderReport(root, { matches: stored, resources = [], names, range, mode = 'all', now, t, language, onRange, onMode = () => {}, onShare = null }) {
    const every = stored.map(readMatch)
    const all = every.filter(inMode(mode))
    const firstStored = every.reduce((min, match) => (match.end !== null && (min === null || match.end < min) ? match.end : min), null)
    // The window (and the latest season) comes from every mode, so Solo on "latest season"
    // shows that season's solo matches, never an older season's.
    const span = selectRange(every, range, now)
    const selection = { ...span, matches: span.matches.filter(inMode(mode)) }
    const { matches } = selection
    const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 })
    const integer = new Intl.NumberFormat(language)
    const shortDate = new Intl.DateTimeFormat(language, { month: 'numeric', day: 'numeric' })
    const longDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium' })
    const name = (map, id) => map.get(id) ?? id

    const switcher = el('div', 'range-switch slider')
    switcher.setAttribute('role', 'group')
    switcher.setAttribute('aria-label', t('range.label'))
    for (const key of RANGES) {
        const button = el('button', '', t(`range.${key}`))
        button.type = 'button'
        button.setAttribute('aria-pressed', String(key === range))
        button.addEventListener('click', () => onRange(key))
        switcher.append(button)
    }
    const modeSwitch = el('div', 'range-switch slider mode-switch')
    modeSwitch.setAttribute('role', 'group')
    modeSwitch.setAttribute('aria-label', t('modeView.label'))
    for (const key of MODES) {
        const button = el('button', '', t(`modeView.${key}`))
        button.type = 'button'
        button.setAttribute('aria-pressed', String(key === mode))
        button.addEventListener('click', () => onMode(key))
        modeSwitch.append(button)
    }
    const head = el('div', 'report-head', el('h2', '', t('report.heading')), switcher, modeSwitch)

    if (!matches.length) {
        root.replaceChildren(head, el('p', 'note', t(mode === 'all' ? 'report.empty' : 'report.emptyMode')))
        attachSlider(switcher, 'range')
        attachSlider(modeSwitch, 'mode')
        return
    }

    const sampleText = key => t(key, {
        n: integer.format(rated(matches).length),
        from: shortDate.format(matches[0].end),
        to: shortDate.format(matches.at(-1).end)
    })
    const figures = radar(matches, { ...selection, firstStored, charBonds: names.charBonds ?? new Map() })
    const notEnough = figures.enough ? null
        : el('p', 'note warn', t('report.notEnough', { n: integer.format(figures.sample) }))

    // ----- evaluation -----
    // Each string holds near-synonyms separated by "|"; a seed from the role, range and
    // latest match picks one, so a page and its share image agree until the data changes.
    // The reword button steps every pick to the next synonym.
    const style = playStyle(matches, figures.axes)
    const ally = allianceStyle(matches, figures.axes, { allianceKind: names.allianceKind ?? new Map(), charBonds: names.charBonds ?? new Map() })
    const seed = seedOf([[...new Set(matches.map(match => match.uid))].sort().join(','), range, style.n, matches.at(-1)?.end ?? 0].join('|'))
    const nationName = ally.nation ? t(`style.nation.${ally.nation}`) : null
    const chooser = offset => (key, slot, params = {}) => pick(t(key, params).split('|').map(text => text.trim()).filter(Boolean), seed, slot, offset)
    // Overall: challenge, tenacity, tempo, strategy, co-op and doctrine; alliances live on
    // their own tab (docs/alliance-style.md).
    const describeOverall = offset => {
        const choose = chooser(offset)
        if (style.n < 3) return { title: choose('style.onboarding', 'title'), lines: [choose('style.line.onboarding', 'line')] }
        const lead = style.lead ? style.dims[style.lead].tier : null
        const core = choose(style.doctrine ? `style.core.${style.doctrine}` : 'style.core.none', 'core')
        const noun = style.qu ? choose('style.qu', 'noun')
            : style.coop ? t('style.noun', { prefix: choose(`style.prefix.${style.coop}`, 'prefix'), noun: core }) : core
        const title = lead ? t('style.name', { modifier: choose(`style.mod.${style.lead}.${lead}`, 'mod'), noun }) : noun
        // The leading dimension first, so the share image (four lines) keeps it.
        const order = style.lead ? [style.lead, ...LEAD_ORDER.filter(key => key !== style.lead)] : LEAD_ORDER
        const lines = [
            style.qu ? choose('style.line.qu', 'qu', { rate: percent.format(figures.axes.win.value) }) : null,
            ...order.map(key => (style.dims[key] ? choose(`style.line.${key}.${style.dims[key].tier}`, `line.${key}`) : null)),
            style.coop ? choose(`style.line.coop.${style.coop}`, 'line.coop') : null,
            style.doctrine ? choose(`style.line.doctrine.${style.doctrine}`, 'line.doctrine') : null
        ].filter(Boolean)
        return { title, lines }
    }
    const describeAlliance = offset => {
        const choose = chooser(offset)
        if (ally.n < 3 || !ally.focus) return { title: choose('ally.onboarding', 'ally.title'), lines: [choose('ally.line.onboarding', 'ally.line')] }
        // Every focus title and line may name the leading core alliances: {alliance} and
        // {share} for the first, {second} and {secondShare} for the runner-up, {count} for
        // how many were played.
        const favourite = {
            ...(ally.top[0] ? { alliance: name(names.alliances, ally.top[0].id), share: percent.format(ally.top[0].share) } : {}),
            ...(ally.top[1] ? { second: name(names.alliances, ally.top[1].id), secondShare: percent.format(ally.top[1].share) } : {}),
            count: integer.format(ally.coreCount)
        }
        // A named leader that is a nation takes that nation's title (owner, 2026-12-15): loyal
        // and favourite one, a pair both. Other core alliances keep the generic nouns.
        const nationTitle = entry => (entry && NATIONS[entry.id] ? t(`style.landslide.${NATIONS[entry.id]}`) : null)
        const [firstTitle, secondTitle] = [nationTitle(ally.top[0]), nationTitle(ally.top[1])]
        const named = ['loyal', 'favourite'].includes(ally.focus.tier) && firstTitle ? firstTitle
            : ally.focus.tier === 'duo' && firstTitle && secondTitle ? t('ally.noun.pair', { first: firstTitle, second: secondTitle })
                : null
        const noun = ally.qu && nationName ? t('style.quNation', { nation: nationName })
            : nationName ? t(`style.landslide.${ally.nation}`)
                : named ?? choose(`ally.noun.${ally.focus.tier}`, 'ally.noun', favourite)
        const lead = ally.leads[0] ?? null
        const title = lead ? t('style.name', { modifier: choose(`ally.mod.${lead}.${ally[lead].tier}`, 'ally.mod'), noun }) : noun
        const lines = [
            nationName ? choose('style.line.landslide', 'landslide', { nation: nationName }) : choose(`ally.line.focus.${ally.focus.tier}`, 'ally.line.focus', favourite),
            ally.depth ? choose(`ally.line.depth.${ally.depth.tier}`, 'ally.line.depth') : null
        ].filter(Boolean)
        return { title, lines }
    }
    let offset = 0
    const described = { overall: describeOverall(offset), alliance: describeAlliance(offset) }
    const stampTexts = style.n < 3 ? [] : style.stamps.map(([key, params]) => t(`style.stamp.${key}`, {
        strategy: params.strategy === undefined ? undefined : name(names.strategies, params.strategy)
    }))
    const hourFormat = new Intl.DateTimeFormat(language, { hour: 'numeric' })
    const highlightLines = highlights(matches, id => name(names.strategies, id)).map(([key, params]) => t(key, {
        ...params,
        n: params.n === undefined ? undefined : integer.format(params.n),
        rate: params.rate === undefined ? undefined : percent.format(params.rate),
        hour: params.hour === undefined ? undefined : hourFormat.format(new Date(2000, 0, 1, params.hour))
    }))
    const letterGrade = grade(figures.axes)
    let shareCard = null
    // The share image follows the tab; stamps and highlights belong to the overall tab.
    const shareFields = () => ({
        styleHeading: styleTab === 'alliance' ? t('ally.shareHeading') : t('eval.heading'),
        typeName: described[styleTab].title,
        traits: described[styleTab].lines,
        stamps: styleTab === 'alliance' ? [] : stampTexts,
        highlights: styleTab === 'alliance' ? [] : highlightLines
    })
    const panels = {}
    const titleNodes = {}
    const lineLists = {}
    const rewordAll = () => {
        offset++
        Object.assign(described, { overall: describeOverall(offset), alliance: describeAlliance(offset) })
        for (const tab of STYLE_TABS) {
            titleNodes[tab].textContent = described[tab].title
            lineLists[tab].replaceChildren(...described[tab].lines.map(line => el('li', '', line)))
        }
        if (shareCard) Object.assign(shareCard, shareFields())
    }
    const typeName = tab => {
        titleNodes[tab] = el('span', '', described[tab].title)
        lineLists[tab] = el('ul', 'traits', ...described[tab].lines.map(line => el('li', '', line)))
        const evaluated = tab === 'overall' ? style.n >= 3 : ally.n >= 3 && ally.focus
        const reword = evaluated ? el('button', 'link-button reword', t('style.reword')) : null
        if (reword) { reword.type = 'button'; reword.addEventListener('click', rewordAll) }
        return el('p', 'type-name', titleNodes[tab], reword)
    }
    const badges = [
        letterGrade && figures.enough ? el('span', 'grade', t('eval.grade', { grade: letterGrade })) : null,
        ...stampTexts.map(text => el('span', 'stamp', text))
    ].filter(Boolean)
    panels.overall = el('div', 'style-panel',
        typeName('overall'),
        badges.length ? el('p', 'type-badges', ...badges) : null,
        lineLists.overall,
        highlightLines.length ? el('ul', 'highlights', ...highlightLines.map(line => el('li', '', line))) : null,
        footnote(sampleText('eval.sample'), ['how.eval.dims', 'how.eval.title', 'how.eval.hq', 'how.eval.eggs', 'how.eval.grade', 'how.eval.undecided', 'how.eval.unofficial']
            .map(key => t(key)), t))
    const topRow = entry => el('li', '',
        el('strong', '', name(names.alliances, entry.id)), ' ',
        el('span', 'ally-top-figures', t('ally.topRow', {
            share: percent.format(entry.share),
            rate: entry.known >= 3 ? percent.format(entry.wins / entry.known) : '—',
            tier: integer.format(entry.bestTier)
        })))
    const topColumn = (heading, entries) => el('div', 'ally-top-column',
        el('p', 'ally-top-kind', heading),
        entries.length ? el('ul', '', ...entries.map(topRow)) : el('p', 'ally-top-empty', t('ally.top.empty')))
    const topLists = ally.n >= 3 && (ally.top.length || ally.topExtra.length)
        ? el('div', 'ally-top', el('p', 'ally-top-heading', t('ally.top')),
            el('div', 'ally-top-columns', topColumn(t('ally.top.core'), ally.top), topColumn(t('ally.top.extra'), ally.topExtra)))
        : null
    panels.alliance = el('div', 'style-panel',
        typeName('alliance'),
        lineLists.alliance,
        topLists,
        footnote(t('ally.sample', { n: integer.format(ally.n) }), ['how.ally.focus', 'how.ally.depth', 'how.ally.nation', 'how.ally.top']
            .map(key => t(key)), t))
    const tabSwitch = el('div', 'style-switch slider')
    tabSwitch.setAttribute('role', 'group')
    tabSwitch.setAttribute('aria-label', t('style.tabs'))
    const tabButtons = STYLE_TABS.map(tab => {
        const button = el('button', '', t(`style.tab.${tab}`))
        button.type = 'button'
        button.addEventListener('click', () => showTab(tab, true))
        tabSwitch.append(button)
        return [tab, button]
    })
    // Attached once the block is in the page, like the range switch.
    let placePill = () => {}
    const showTab = (tab, animate) => {
        styleTab = tab
        for (const [key, button] of tabButtons) button.setAttribute('aria-pressed', String(key === tab))
        for (const key of STYLE_TABS) panels[key].hidden = key !== tab
        placePill(animate)
        if (shareCard) Object.assign(shareCard, shareFields())
    }
    const evaluation = el('div', `report-block eval${figures.enough ? '' : ' greyed'}`,
        el('div', 'eval-head', el('h3', '', t('eval.heading')), tabSwitch),
        notEnough?.cloneNode(true),
        panels.overall, panels.alliance)
    showTab(styleTab, false)

    // ----- radar -----
    const radarSample = [sampleText('radar.sample'), figures.squadSample ? t('radar.buildSample', { n: integer.format(figures.squadSample) }) : null]
        .filter(Boolean).join(' · ')
    const radarBlock = el('div', `report-block radar${figures.enough ? '' : ' greyed'}`,
        el('h3', '', t('radar.heading')),
        notEnough,
        radarChart(figures.axes, t),
        footnote(radarSample, [...AXES.map(axis => [t(`radar.${axis}`), t(`how.radar.${axis}`)]), t('how.radar.fixed'), t('how.radar.greyed')], t))

    // ----- summary tiles -----
    const sum = summary(matches)
    // Trophy counts belong to one role; across several they would mix.
    if (new Set(matches.map(match => match.uid)).size > 1) Object.assign(sum, { trophies: null, trophyChange: null })
    const duration = seconds => {
        const minutes = Math.round(seconds / 60)
        return minutes >= 60
            ? t('dur.hm', { h: integer.format(Math.floor(minutes / 60)), m: integer.format(minutes % 60) })
            : t('dur.m', { m: integer.format(minutes) })
    }
    const signed = new Intl.NumberFormat(language, { signDisplay: 'always' })
    const tileData = [
        { label: t('sum.matches'), value: integer.format(sum.matches) },
        { label: t('sum.wins'), value: integer.format(sum.wins), sub: sum.winRate === null ? null : t('sum.winRate', { rate: percent.format(sum.winRate) }) },
        {
            label: t('sum.trophies'), value: sum.trophies === null ? '—' : integer.format(sum.trophies),
            sub: sum.trophyChange === null ? null : t('sum.trophyChange', { change: signed.format(sum.trophyChange) })
        },
        {
            label: t('sum.playTime'), value: sum.playCovered ? duration(sum.playSeconds) : '—',
            sub: sum.playCovered && sum.playCovered < sum.matches ? t('sum.coverage', { n: integer.format(sum.playCovered), m: integer.format(sum.matches) }) : null
        },
        { label: t('sum.streak'), value: integer.format(sum.streak) },
        { label: t('sum.kills'), value: integer.format(sum.kills) }
    ]
    const tiles = el('div', 'tiles', ...tileData.map(({ label, value, sub }) =>
        el('div', 'tile', el('span', 'tile-label', label), el('strong', 'tile-value', value), sub ? el('span', 'tile-sub', sub) : null)))

    // ----- most used -----
    const used = mostUsed(matches)
    const usedList = (heading, items, label, detail, empty, note = null, icons = null) => el('div', 'most-column', el('h4', '', heading),
        items.length
            ? el('ol', '', ...items.map(item => el('li', '', picture(icons?.get(item.id), 'most-icon'),
                el('span', 'most-text', el('span', 'most-name', label(item)), el('span', 'note', detail(item))))))
            : el('p', 'note', empty),
        note ? el('p', 'note', note) : null)
    const games = item => [t('most.games', { n: integer.format(item.n) }),
        item.known >= 5 ? t('most.winRate', { rate: percent.format(item.wins / item.known) }) : null].filter(Boolean).join(' · ')
    const most = el('div', 'report-block most',
        el('h3', '', t('most.heading')),
        el('div', 'most-grid',
            usedList(t('most.strategies'), used.strategies, item => name(names.strategies, item.id), games, t('most.none'), null, names.icons?.strategies),
            usedList(t('most.alliances'), used.alliances, item => name(names.alliances, item.id),
                item => [t('most.games', { n: integer.format(item.n) }), t('most.layer', { n: integer.format(item.layer) })].join(' · '), t('most.none'), null, names.icons?.alliances),
            usedList(t('most.operators'), used.operators, item => name(names.operators, item.id), games, t('most.needSquad'),
                used.operators.length && used.squads < matches.length
                    ? t('most.squadCoverage', { n: integer.format(used.squads), m: integer.format(matches.length) }) : null, names.icons?.operators)))

    // ----- activity -----
    const tipLines = day => [
        longDate.format(day.day),
        day.noData && !day.n ? t('grid.noData') : !day.n ? t('grid.tipNone') : t('grid.tipGames', { n: integer.format(day.n), wins: integer.format(day.wins) }),
        day.n ? (day.timed ? t('grid.tipTime', { time: duration(day.seconds) }) : t('grid.tipNoTime')) : null
    ].filter(Boolean)
    const activity = el('div', 'report-block activity', el('h3', '', t('grid.heading')))
    if (range === 'week') {
        activity.append(weekBars(weekDays(matches, selection), t, language, integer, tipLines),
            el('p', 'legend note', hidden(el('span', 'swatch won')), t('grid.legendWins'), hidden(el('span', 'swatch other')), t('grid.legendOther')))
    } else {
        const layout = range === 'month' ? 'calendar' : 'weeks'
        activity.append(dayCells(dayGrid(gridMatches(all, selection), selection, firstStored), layout, t, language, integer, tipLines),
            el('p', 'legend note', t('grid.less'), ...[0, 1, 2, 3, 4].map(level => hidden(el('span', `cell level-${level}`))), t('grid.more')))
    }
    activity.append(hidden(el('div', 'chart-tip')))
    hoverTips(activity)

    // ----- share image -----
    if (onShare) {
        const shareDays = dayGrid(gridMatches(all, selection), selection, firstStored)
        const weekdayName = new Intl.DateTimeFormat(language, { weekday: 'narrow' })
        const card = {
            kicker: 'BATTLE REPORT',
            title: t('app.title'),
            period: [t(`range.${range}`), mode === 'all' ? null : t(`modeView.${mode}`), sampleText('eval.sample')].filter(Boolean).join(' · '),
            notEnough: figures.enough ? null : t('report.notEnough', { n: integer.format(figures.sample) }),
            ...shareFields(),
            grade: letterGrade && figures.enough ? letterGrade : null,
            gradeLabel: t('eval.grade', { grade: '' }).trim(),
            radarHeading: t('radar.heading'),
            axes: AXES.map(axis => ({ label: t(`radar.${axis}`), score: figures.axes[axis] ? Math.round(figures.axes[axis].score) : null })),
            tiles: tileData,
            activityHeading: t('grid.heading'),
            activitySummary: gridSummary(shareDays.filter(day => day.inRange), t, integer),
            days: shareDays,
            // 2024-01-01 was a Monday; the grid starts on Mondays.
            weekdays: Array.from({ length: 7 }, (_, i) => weekdayName.format(new Date(2024, 0, 1 + i))),
            less: t('grid.less'),
            more: t('grid.more'),
            footer: t('share.footer')
        }
        const share = el('button', 'secondary share-button', t('share.button'))
        share.type = 'button'
        shareCard = card
        share.addEventListener('click', () => onShare(card))
        head.append(share)
    }

    root.replaceChildren(head, el('div', 'report-top', evaluation, radarBlock), tiles, activity, most, calibrationBlock(every, resources, t, stored))
    attachSlider(switcher, 'range')
    attachSlider(modeSwitch, 'mode')
    placePill = attachSlider(tabSwitch, 'style')
}

/** Field names (never values) of the stored records and their alliance and squad entries. */
function recordFields(stored) {
    const keys = { match: new Set(), alliance: new Set(), operator: new Set() }
    for (const { raw } of stored) {
        if (!raw || typeof raw !== 'object') continue
        for (const key of Object.keys(raw)) keys.match.add(key)
        for (const entry of Array.isArray(raw.bondInfo) ? raw.bondInfo : []) if (entry && typeof entry === 'object') for (const key of Object.keys(entry)) keys.alliance.add(key)
        for (const entry of Array.isArray(raw.chessSquad) ? raw.chessSquad : []) if (entry && typeof entry === 'object') for (const key of Object.keys(entry)) keys.operator.add(key)
    }
    return Object.fromEntries(Object.entries(keys).map(([kind, set]) => [kind, [...set].sort()]))
}

/** Aggregate figures over every stored match of the role, for tuning the scales. */
function calibrationBlock(all, resources, t, stored) {
    const text = JSON.stringify({ ...calibration(all.filter(match => match.end !== null), resources), recordFields: recordFields(stored) })
    const output = el('pre', 'code calibration', text)
    const status = el('span', 'status')
    status.setAttribute('role', 'status')
    const button = el('button', 'secondary', t('calib.copy'))
    button.type = 'button'
    button.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(text)
            status.textContent = t('calib.copied')
        } catch {
            const range = document.createRange()
            range.selectNodeContents(output)
            getSelection().removeAllRanges()
            getSelection().addRange(range)
        }
    })
    return el('details', 'how calibration-block', el('summary', '', t('calib.summary')),
        el('p', 'note', t('calib.note')), el('p', 'row', button, status), output)
}

/** lines: strings, or [label, text] pairs drawn as a bold label before the text. */
/** In-range days show the range's own matches; padding days before it show all stored. */
function gridMatches(all, selection) {
    const inRange = new Set(selection.matches)
    return all.filter(match => match.end !== null && (inRange.has(match) || match.end < selection.from))
}

const hidden = node => {
    node.setAttribute('aria-hidden', 'true')
    return node
}

function footnote(sample, lines, t) {
    const item = line => Array.isArray(line) ? el('li', '', el('strong', '', line[0]), ' ', line[1]) : el('li', '', line)
    const details = el('details', 'how', el('summary', '', t('how.summary')), el('ul', '', ...lines.map(item)))
    return el('div', 'footnote', el('p', 'note', sample), details)
}

function radarChart(axes, t) {
    const size = 260
    const center = size / 2
    const radius = 84
    const point = (i, r) => {
        const angle = -Math.PI / 2 + i * 2 * Math.PI / AXES.length
        return [center + r * Math.cos(angle), center + r * Math.sin(angle)]
    }
    // Wider than tall so side labels fit on narrow cards; the text is hidden from screen
    // readers, which read the aria-label summary instead.
    const chart = svg('svg', { viewBox: `-30 0 ${size + 60} ${size}`, class: 'radar-chart', role: 'img' })
    const label = AXES.map(axis => `${t(`radar.${axis}`)} ${axes[axis] ? Math.round(axes[axis].score) : '—'}`).join(', ')
    chart.setAttribute('aria-label', label)
    for (const level of [0.25, 0.5, 0.75, 1]) {
        chart.append(svg('polygon', { class: 'radar-ring', points: AXES.map((_, i) => point(i, radius * level).join(',')).join(' ') }))
    }
    AXES.forEach((axis, i) => {
        const [x, y] = point(i, radius)
        chart.append(svg('line', { class: 'radar-spoke', x1: center, y1: center, x2: x, y2: y }))
        const [lx, ly] = point(i, radius + 22)
        const text = svg('text', {
            class: `radar-label${axes[axis] ? '' : ' missing'}`, x: lx, y: ly,
            'text-anchor': Math.abs(lx - center) < 4 ? 'middle' : lx > center ? 'start' : 'end',
            'dominant-baseline': 'middle', 'aria-hidden': 'true'
        })
        text.textContent = t(`radar.${axis}`)
        const score = svg('tspan', { class: 'radar-score', x: lx, dy: '1.1em' })
        score.textContent = axes[axis] ? String(Math.round(axes[axis].score)) : '—'
        text.append(score)
        chart.append(text)
    })
    const shape = AXES.map((axis, i) => point(i, radius * (axes[axis]?.score ?? 0) / 100).join(',')).join(' ')
    chart.append(svg('polygon', { class: 'radar-shape', points: shape }))
    return el('div', 'radar-wrap', chart)
}

const gridSummary = (days, t, integer) => t('grid.summary', {
    days: integer.format(days.filter(day => day.n > 0).length),
    n: integer.format(days.reduce((sum, day) => sum + day.n, 0))
})

/** Stores a tooltip's lines on a chart part; hoverTips shows them. */
function tip(node, lines) {
    node.dataset.tip = lines.join('\n')
    return node
}

/**
 * Day cells. `weeks`: GitHub-style columns of 7 that grow to fill the width; `calendar`:
 * rows of 7 under weekday names, large enough for the day number.
 */
function dayCells(days, layout, t, language, integer, tipLines) {
    const shown = days.filter(day => day.inRange)
    const max = shown.reduce((most, day) => Math.max(most, day.n), 0)
    const grid = el('div', `day-grid ${layout}`)
    // One summary for screen readers; the cells are visual (tooltips on hover).
    grid.setAttribute('role', 'img')
    grid.setAttribute('aria-label', gridSummary(shown, t, integer))
    if (layout === 'calendar') {
        const weekday = new Intl.DateTimeFormat(language, { weekday: 'narrow' })
        // 2024-01-01 was a Monday; the grid starts on Mondays.
        for (let i = 0; i < 7; i++) grid.append(hidden(el('span', 'weekday note', weekday.format(new Date(2024, 0, 1 + i)))))
    } else {
        grid.style.setProperty('--cols', String(Math.max(1, Math.ceil(days.length / 7))))
    }
    for (const day of days) {
        const level = day.noData && !day.n ? 'nodata' : `level-${shade(day.n, max)}`
        const cell = el('span', `cell ${level}${day.inRange ? '' : ' outside'}`,
            layout === 'calendar' ? el('span', 'day-num', String(new Date(day.day).getDate())) : null)
        grid.append(hidden(day.inRange ? tip(cell, tipLines(day)) : cell))
    }
    return el('div', 'grid-scroll', grid)
}

/** Week view: one bar per day, height by matches, wins stacked at the bottom. */
function weekBars(days, t, language, integer, tipLines) {
    const max = Math.max(1, ...days.map(day => day.n))
    const weekday = new Intl.DateTimeFormat(language, { weekday: 'short' })
    const date = new Intl.DateTimeFormat(language, { month: 'numeric', day: 'numeric' })
    const chart = el('div', 'week-bars')
    chart.setAttribute('role', 'img')
    chart.setAttribute('aria-label', gridSummary(days, t, integer))
    for (const day of days) {
        const won = el('span', 'bar-won')
        const bar = el('span', `bar${day.n ? '' : ' empty'}`, won)
        if (day.n) {
            bar.style.height = `${(100 * day.n / max).toFixed(1)}%`
            won.style.height = `${(100 * day.wins / day.n).toFixed(1)}%`
        }
        chart.append(hidden(tip(el('div', 'bar-col',
            el('span', 'bar-count note', day.n ? integer.format(day.n) : ''),
            el('span', 'bar-track', bar),
            el('span', 'bar-label note', weekday.format(day.day)),
            el('span', 'bar-date note', date.format(day.day))), tipLines(day))))
    }
    return chart
}

// The current activity block's "tap elsewhere hides the tooltip" handler: one document
// listener for the page, not one per render.
let outsideTap = null
globalThis.document?.addEventListener('pointerdown', event => outsideTap?.(event))

/**
 * One tooltip per block for the hovered (or tapped) part that has data-tip: above it,
 * or below when there is no room. A tap keeps it until the next tap elsewhere.
 */
function hoverTips(block) {
    const box = block.querySelector('.chart-tip')
    let active = null
    const hide = () => {
        active?.classList.remove('active')
        active = null
        box.classList.remove('shown')
    }
    const show = event => {
        const target = event.target.closest?.('[data-tip]')
        if (!target || !block.contains(target)) return hide()
        if (target === active) return
        active?.classList.remove('active')
        active = target
        target.classList.add('active')
        box.replaceChildren(...target.dataset.tip.split('\n').map((line, i) => el(i ? 'span' : 'strong', '', line)))
        box.classList.add('shown')
        const area = block.getBoundingClientRect()
        // Bars: above the bar itself, not the whole column.
        const rect = (target.querySelector('.bar') ?? target).getBoundingClientRect()
        const width = box.offsetWidth
        box.style.left = `${Math.max(0, Math.min(rect.left + rect.width / 2 - area.left - width / 2, area.width - width))}px`
        const above = rect.top - area.top - box.offsetHeight - 8
        box.style.top = `${above >= 0 ? above : rect.bottom - area.top + 8}px`
    }
    block.addEventListener('pointerover', show)
    block.addEventListener('pointerdown', show)
    block.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') hide() })
    block.querySelector('.grid-scroll')?.addEventListener('scroll', hide, { passive: true })
    outsideTap = event => { if (!block.contains(event.target)) hide() }
}

/**
 * A remote image from an allowed host, or `fallback` (or nothing) when there is none or
 * it fails to load. Everything is set before `src`, so the request is lazy and sends no
 * referrer whatever the document says.
 */
export function picture(url, className, alt = '', fallback = null) {
    if (!url) return fallback
    const image = document.createElement('img')
    image.className = className
    image.alt = alt
    image.loading = 'lazy'
    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    image.addEventListener('error', () => (fallback ? image.replaceWith(fallback) : image.remove()), { once: true })
    image.src = url
    return image
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI']

/**
 * Recent matches as cards: result band, rounds, mode and difficulty, strategy, the final
 * squad with tiers, and the activated alliances with their layers.
 */
export function renderMatchCards(root, { matches: stored, names, roleNames, t, language }) {
    const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
    const integer = new Intl.NumberFormat(language)
    const label = (prefix, code) => {
        if (!code) return null
        const text = t(`${prefix}.${code}`)
        return text === `${prefix}.${code}` ? code : text
    }
    root.replaceChildren(...stored.map(storedMatch => {
        const match = readMatch(storedMatch)
        const result = match.won === null ? 'unknown' : match.won ? 'win' : 'loss'
        const band = el('div', 'match-band',
            el('strong', '', t(`result.${result}`)),
            roleNames ? el('span', 'match-role', roleNames.get(storedMatch.uid) ?? storedMatch.uid) : null,
            el('span', 'match-date', match.end ? date.format(match.end) : '—'))
        const strategy = match.strategy
            ? el('div', 'match-strategy', picture(names.icons?.strategies.get(match.strategy), 'strategy-icon'),
                el('span', '', names.strategies.get(match.strategy) ?? match.strategy))
            : null
        const side = el('div', 'match-side',
            el('div', 'match-rounds', el('span', 'rounds-number', match.rounds === null ? '—' : integer.format(match.rounds)),
                el('span', 'note', t('col.rounds'))),
            el('div', 'chips', el('span', 'chip', label('mode', match.mode) ?? '—'),
                el('span', `chip difficulty d-${(match.difficulty || 'x').toLowerCase()}`, label('diff', match.difficulty) ?? '—')),
            strategy)
        const squad = el('div', 'match-squad')
        for (const op of [...(match.squad ?? [])].sort((a, b) => (b.tier ?? 0) - (a.tier ?? 0))) {
            const nameText = names.operators.get(op.id) ?? op.id
            const card = el('div', 'op' + ((op.merge ?? 0) >= 1 ? ' merged' : ''),
                picture(names.icons?.operators.get(op.id), 'op-avatar', nameText, el('span', 'op-fallback', Array.from(nameText).slice(0, 2).join(''))),
                op.tier ? el('span', 'op-tier', ROMAN[op.tier] ?? String(op.tier)) : null,
                op.equips ? el('span', 'op-equips', `+${op.equips}`) : null)
            card.title = nameText
            squad.append(card)
        }
        if (!match.squad) squad.append(el('p', 'note', t('match.noSquad')))
        const alliances = el('div', 'match-alliances')
        const tiered = (match.bonds ?? []).map(bond => ({ ...bond, tier: allianceTier(match, bond, names.charBonds ?? new Map()) }))
        for (const bond of tiered.sort((a, b) => (b.tier ?? 1) - (a.tier ?? 1) || b.layer - a.layer)) {
            const nameText = names.alliances.get(bond.id) ?? bond.id
            const chip = el('span', 'alliance' + (names.allianceKind?.get(bond.id) === 1 ? ' core' : '') + (bond.tier === 2 ? ' tier-2' : ''),
                picture(names.icons?.alliances.get(bond.id), 'alliance-icon'), el('span', '', nameText),
                bond.tier ? el('span', 'tier', ROMAN[bond.tier]) : null,
                bond.layer ? el('span', 'layer', t('match.layers', { n: integer.format(bond.layer) })) : null)
            chip.title = [nameText, bond.tier ? t('match.tier', { n: ROMAN[bond.tier] }) : null,
                bond.layer ? t('match.layers', { n: integer.format(bond.layer) }) : null].filter(Boolean).join(' · ')
            alliances.append(chip)
        }
        return el('article', `match-card ${result}`, band, el('div', 'match-body', side, el('div', 'match-main', squad, alliances)))
    }))
}
