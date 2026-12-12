// Draws the home-page report from report-core.js figures. DOM only; no inline styles
// (the CSP allows none), SVG presentation comes from classes in styles.css.
import {
    AXES, RANGES, allianceTier, calibration, dayGrid, grade, highlights, hourGrid, hqReason, mostUsed, radar, rated, readMatch, selectRange, shade,
    summary, traits
} from './report-core.js'

const SVG = 'http://www.w3.org/2000/svg'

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
 * nameIndex, range, now, firstStored, t, language, onRange }.
 */
export function renderReport(root, { matches: stored, resources = [], names, range, now, t, language, onRange }) {
    const all = stored.map(readMatch)
    const firstStored = all.reduce((min, match) => (match.end !== null && (min === null || match.end < min) ? match.end : min), null)
    const selection = selectRange(all, range, now)
    const { matches } = selection
    const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 })
    const integer = new Intl.NumberFormat(language)
    const shortDate = new Intl.DateTimeFormat(language, { month: 'numeric', day: 'numeric' })
    const longDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium' })
    const name = (map, id) => map.get(id) ?? id

    const switcher = el('div', 'range-switch')
    switcher.setAttribute('role', 'group')
    switcher.setAttribute('aria-label', t('range.label'))
    for (const key of RANGES) {
        const button = el('button', 'secondary', t(`range.${key}`))
        button.type = 'button'
        button.setAttribute('aria-pressed', String(key === range))
        button.addEventListener('click', () => onRange(key))
        switcher.append(button)
    }
    const head = el('div', 'report-head', el('h2', '', t('report.heading')), switcher)

    if (!matches.length) {
        root.replaceChildren(head, el('p', 'note', t('report.empty')))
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
    const letters = traits(matches, figures.axes)
    figures.hqReason = hqReason(matches)
    const [sT, bD, , hQ, aR] = letters
    // Undecided letters: without solo/team the core is generic; without difficulty the
    // name drops its epithet. Lines for traits 1–3 appear only when decided.
    const core = sT === 'X' ? t('eval.core.N') : t(`eval.core.${sT}${aR}`)
    const typeName = bD === 'X' ? core : t('eval.name', { epithet: t(`eval.epithet.${bD}${hQ}`), core })
    const undecided = ['', '', '', figures.hqReason === 'noClear' ? 'eval.trait.HX0' : 'eval.trait.HX', 'eval.trait.AX']
    const traitLines = letters.map((letter, i) => (letter !== 'X' ? t(`eval.trait.${letter}`) : undecided[i] ? t(undecided[i]) : null))
        .filter(Boolean)
    const hourFormat = new Intl.DateTimeFormat(language, { hour: 'numeric' })
    const highlightLines = highlights(matches, id => name(names.strategies, id)).map(([key, params]) => t(key, {
        ...params,
        n: params.n === undefined ? undefined : integer.format(params.n),
        rate: params.rate === undefined ? undefined : percent.format(params.rate),
        hour: params.hour === undefined ? undefined : hourFormat.format(new Date(2000, 0, 1, params.hour))
    }))
    const letterGrade = grade(figures.axes)
    const evaluation = el('div', `report-block eval${figures.enough ? '' : ' greyed'}`,
        el('h3', '', t('eval.heading')),
        notEnough?.cloneNode(true),
        el('p', 'type-name', typeName),
        el('p', 'type-code', el('span', 'code', letters.join('')),
            letterGrade && figures.enough ? el('span', 'grade', t('eval.grade', { grade: letterGrade })) : null),
        el('ul', 'traits', ...traitLines.map(line => el('li', '', line))),
        highlightLines.length ? el('ul', 'highlights', ...highlightLines.map(line => el('li', '', line))) : null,
        footnote(sampleText('eval.sample'), ['how.eval.traits', 'how.eval.hq', 'how.eval.undecided', 'how.eval.unofficial'].map(key => t(key)), t))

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
    const tile = (label, value, sub) => el('div', 'tile', el('span', 'tile-label', label), el('strong', 'tile-value', value), sub ? el('span', 'tile-sub', sub) : null)
    const signed = new Intl.NumberFormat(language, { signDisplay: 'always' })
    const tiles = el('div', 'tiles',
        tile(t('sum.matches'), integer.format(sum.matches)),
        tile(t('sum.wins'), integer.format(sum.wins), sum.winRate === null ? null : t('sum.winRate', { rate: percent.format(sum.winRate) })),
        tile(t('sum.trophies'), sum.trophies === null ? '—' : integer.format(sum.trophies),
            sum.trophyChange === null ? null : t('sum.trophyChange', { change: signed.format(sum.trophyChange) })),
        tile(t('sum.playTime'), sum.playCovered ? duration(sum.playSeconds) : '—',
            sum.playCovered && sum.playCovered < sum.matches ? t('sum.coverage', { n: integer.format(sum.playCovered), m: integer.format(sum.matches) }) : null),
        tile(t('sum.streak'), integer.format(sum.streak)),
        tile(t('sum.kills'), integer.format(sum.kills)))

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

    // ----- activity grid -----
    const grid = range === 'week'
        ? hourCells(hourGrid(matches, selection), t, language, integer)
        : dayCells(dayGrid(gridMatches(all, selection), selection, firstStored), t, longDate, integer)
    const activity = el('div', 'report-block activity',
        el('h3', '', t('grid.heading')),
        grid,
        el('p', 'legend note', t('grid.less'), ...[0, 1, 2, 3, 4].map(level => hidden(el('span', `cell level-${level}`))), t('grid.more')))

    root.replaceChildren(head, el('div', 'report-top', evaluation, radarBlock), tiles, most, activity, calibrationBlock(all, resources, t, stored))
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

function dayCells(days, t, longDate, integer) {
    const shown = days.filter(day => day.inRange)
    const max = shown.reduce((most, day) => Math.max(most, day.n), 0)
    const grid = el('div', 'day-grid')
    // One summary for screen readers; the cells are visual (tooltips on hover).
    grid.setAttribute('role', 'img')
    grid.setAttribute('aria-label', t('grid.summary', {
        days: integer.format(shown.filter(day => day.n > 0).length),
        n: integer.format(shown.reduce((sum, day) => sum + day.n, 0))
    }))
    for (const day of days) {
        const level = day.noData ? 'nodata' : `level-${shade(day.n, max)}`
        const cell = el('span', `cell ${level}${day.inRange ? '' : ' outside'}`)
        cell.title = day.noData && !day.n
            ? `${longDate.format(day.day)}: ${t('grid.noData')}`
            : t('grid.cell', { date: longDate.format(day.day), n: integer.format(day.n), wins: integer.format(day.wins) })
        grid.append(hidden(cell))
    }
    return el('div', 'grid-scroll', grid)
}

function hourCells(rows, t, language, integer) {
    const dayName = new Intl.DateTimeFormat(language, { weekday: 'short', month: 'numeric', day: 'numeric' })
    const hourName = new Intl.DateTimeFormat(language, { hour: 'numeric' })
    const max = rows.reduce((most, row) => Math.max(most, ...row.hours), 0)
    const grid = el('div', 'hour-grid')
    grid.setAttribute('role', 'img')
    grid.setAttribute('aria-label', t('grid.summary', {
        days: integer.format(rows.filter(row => row.hours.some(n => n > 0)).length),
        n: integer.format(rows.reduce((sum, row) => sum + row.hours.reduce((a, b) => a + b, 0), 0))
    }))
    grid.append(hidden(el('span', '')))
    for (let hour = 0; hour < 24; hour++) {
        grid.append(hidden(el('span', 'hour-label note', hour % 6 === 0 ? hourName.format(new Date(2000, 0, 1, hour)) : '')))
    }
    for (const row of rows) {
        grid.append(hidden(el('span', 'hour-day note', dayName.format(row.day))))
        row.hours.forEach((n, hour) => {
            const cell = el('span', `cell level-${shade(n, max)}`)
            cell.title = t('grid.hourCell', { date: dayName.format(row.day), hour: hourName.format(new Date(2000, 0, 1, hour)), n: integer.format(n) })
            grid.append(hidden(cell))
        })
    }
    return el('div', 'grid-scroll', grid)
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
