// Draws the Integrated Strategies (集成战略) report from core.js figures. DOM only;
// no style attributes in markup (the CSP allows none): presentation comes from classes
// in ../styles.css and rogue.css. Text from Skland goes in through text nodes only.
import { attachSlider } from '../slider.js'
import { byNewest, careerFigures, fielded, itemNames, itemPicture, itemPictures, plainText, readRun, rogueFields, topicOrder, topicStats } from './core.js'

function el(tag, className, ...children) {
    const node = document.createElement(tag)
    if (className) node.className = className
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false))
    return node
}

/**
 * An image from an allowed URL (core.js imageUrl), or `fallback` when there is none or
 * it fails to load. Everything is set before `src`, so the request is lazy and sends no
 * referrer whatever the document says.
 */
function picture(url, className, alt = '', fallback = null) {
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

const initials = name => Array.from(name).slice(0, 2).join('')

// Career fields with a confirmed meaning get a label; every other field shows its raw name.
const CAREER_LABELS = new Set(['game', 'node'])

/**
 * Render the report body into `root`. input: { stored (runs of one role), infos (theme
 * answers of that role), topicId, limit, t, language, onTopic, onShowAll }.
 * Returns the theme actually shown ('' when there is none).
 */
export function renderRogueReport(root, { stored, infos, topicId, limit, t, language, onTopic, onShowAll }) {
    const integer = new Intl.NumberFormat(language)
    const decimal = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
    const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 })
    const shortDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium' })
    const runs = stored.map(readRun)
    const topics = topicOrder(infos, stored)
    if (!topics.length) {
        root.replaceChildren()
        return ''
    }
    const counts = new Map()
    for (const run of runs) counts.set(run.topicId, (counts.get(run.topicId) ?? 0) + 1)
    // The theme asked for if known, else the one with the latest run, else the first.
    const latest = [...runs].sort(byNewest)[0]?.topicId
    const shown = topics.some(topic => topic.id === topicId) ? topicId : latest ?? topics[0].id
    const topic = topics.find(item => item.id === shown)

    const switcher = el('div', 'topic-switch slider')
    switcher.setAttribute('role', 'group')
    switcher.setAttribute('aria-label', t('rogue.topics'))
    for (const item of topics) {
        const n = counts.get(item.id) ?? 0
        const button = el('button', n ? '' : 'empty', item.name, n ? el('span', 'topic-count', integer.format(n)) : null)
        button.type = 'button'
        button.setAttribute('aria-pressed', String(item.id === shown))
        button.addEventListener('click', () => onTopic(item.id))
        switcher.append(button)
    }

    const topicRuns = runs.filter(run => run.topicId === shown).sort(byNewest)
    const topicStored = stored.filter(run => run.topicId === shown)
    const info = infos.find(item => item.topicId === shown) ?? null
    const parts = [switcher]
    if (!topicRuns.length) parts.push(hero(topic, null, []), el('p', 'note', t('rogue.topicEmpty')))
    else {
        const stats = topicStats(topicRuns)
        const span = t('rogue.span', {
            n: integer.format(stats.runs),
            from: stats.first === null ? '—' : shortDate.format(stats.first),
            to: stats.last === null ? '—' : shortDate.format(stats.last)
        })
        const figures = tiles(stats, { t, integer, decimal, percent })
        parts.push(hero(topic, span, figures.slice(0, 4)), strip(figures.slice(4)), lists(stats, { t, integer, percent }))
    }
    parts.push(careerBlock(info, { t, integer }))
    if (topicRuns.length) parts.push(runList(topicRuns, info, { limit, t, language, integer, onShowAll }))
    parts.push(fieldsBlock(topicStored, info ? [info] : [], t))
    root.replaceChildren(...parts)
    attachSlider(switcher, 'rogue-topic')
    return shown
}

const duration = (seconds, t, integer) => {
    const minutes = Math.round(seconds / 60)
    return minutes >= 60
        ? t('dur.hm', { h: integer.format(Math.floor(minutes / 60)), m: integer.format(minutes % 60) })
        : t('dur.m', { m: integer.format(minutes) })
}

function tiles(stats, { t, integer, decimal, percent }) {
    const { averages: avg } = stats
    const coverage = item => (item.n && item.n < stats.runs
        ? t('rogue.coverage', { n: integer.format(item.n), m: integer.format(stats.runs) }) : null)
    const data = [
        { label: t('rogue.tile.runs'), value: integer.format(stats.runs) },
        {
            label: t('rogue.tile.cleared'), value: integer.format(stats.wins),
            sub: stats.rate === null ? null : t('rogue.tile.rate', { rate: percent.format(stats.rate) })
        },
        { label: t('rogue.tile.bestGrade'), value: stats.bestGrade === null ? '—' : integer.format(stats.bestGrade) },
        { label: t('rogue.tile.bestScore'), value: stats.bestScore === null ? '—' : integer.format(stats.bestScore) },
        {
            label: t('rogue.tile.avgTime'), value: avg.seconds.value === null ? '—' : duration(avg.seconds.value, t, integer),
            sub: coverage(avg.seconds)
        },
        {
            label: t('rogue.tile.avgNodes'), value: avg.nodes.value === null ? '—' : decimal.format(avg.nodes.value),
            sub: avg.zones.value === null ? coverage(avg.nodes) : t('rogue.tile.zones', { n: decimal.format(avg.zones.value) })
        },
        { label: t('rogue.tile.avgBoss'), value: avg.boss.value === null ? '—' : decimal.format(avg.boss.value), sub: coverage(avg.boss) },
        { label: t('rogue.tile.avgScore'), value: avg.score.value === null ? '—' : integer.format(Math.round(avg.score.value)), sub: coverage(avg.score) }
    ]
    return data
}

/** The theme's banner: its name and headline figures over Skland's theme art. */
function hero(topic, span, figures) {
    const art = picture(topic.pic, 'hero-art')
    return el('section', 'topic-hero' + (art ? ' has-art' : ''), art,
        el('div', 'hero-text',
            el('h3', 'topic-title', topic.name),
            span ? el('p', 'note', span) : null,
            figures.length ? el('div', 'hero-figures', ...figures.map(({ label, value, sub }) => el('div', 'hero-figure',
                el('span', 'hero-label', label), el('strong', 'hero-value', value), sub ? el('span', 'hero-sub', sub) : null))) : null))
}

/** The secondary averages in one compact row. */
function strip(figures) {
    return el('div', 'stat-strip', ...figures.map(({ label, value, sub }) =>
        el('div', 'strip-item', el('span', 'tile-label', label), el('strong', 'strip-value', value), sub ? el('span', 'tile-sub', sub) : null)))
}

/** A thin bar filled to `share` (0..1); the width goes in through the CSSOM, not markup. */
function bar(share) {
    const fill = el('i', '')
    fill.style.setProperty('--w', String(Number.isFinite(share) ? Math.max(0, Math.min(1, share)) : 0))
    return el('span', 'most-bar', fill)
}

function lists(stats, { t, integer, percent }) {
    const runsText = item => t('rogue.runs', { n: integer.format(item.n) })
    // Difficulty and squad rows carry a bar of their clear rate.
    const column = (heading, items, line, detail, empty, note = null) => el('div', 'most-column', el('h4', '', heading),
        items.length
            ? el('ol', '', ...items.map(item => el('li', '', item.image !== undefined ? picture(item.image, 'most-icon', '', el('span', 'most-icon most-fallback', initials(line(item)))) : null,
                el('span', 'most-text', el('span', 'most-name', line(item)), el('span', 'note', detail(item)),
                    item.known ? bar(item.wins / item.known) : null))))
            : el('p', 'note', empty),
        note ? el('p', 'note', note) : null)
    // Operators as a wall of avatars, each with its run count.
    const roster = items => el('div', 'most-column most-roster', el('h4', '', t('rogue.operators')),
        items.length
            ? el('div', 'op-roster', ...items.slice(0, 12).map(op => {
                const cell = el('div', 'roster-cell',
                    el('div', 'op', picture(op.image, 'op-avatar', op.name, el('span', 'op-fallback', initials(op.name))),
                        el('span', 'op-equips', `×${integer.format(op.n)}`)),
                    el('span', 'roster-name', op.name))
                cell.title = `${op.name} · ${runsText(op)}`
                return cell
            }))
            : el('p', 'note', t('rogue.none')),
        stats.opSample && stats.opSample < stats.runs
            ? el('p', 'note', t('rogue.opCoverage', { n: integer.format(stats.opSample), m: integer.format(stats.runs) })) : null)
    return el('div', 'report-block most',
        el('div', 'most-grid',
            column(t('rogue.grades'), stats.grades, item => t('rogue.grade', { n: integer.format(item.grade) }),
                item => [runsText(item), item.known ? t('rogue.tile.rate', { rate: percent.format(item.wins / item.known) }) : null].filter(Boolean).join(' · '),
                t('rogue.none')),
            column(t('rogue.squads'), stats.squads, item => item.name,
                item => [runsText(item), item.known ? t('rogue.tile.rate', { rate: percent.format(item.wins / item.known) }) : null].filter(Boolean).join(' · '),
                t('rogue.none')),
            roster(stats.operators)))
}

function careerBlock(info, { t, integer }) {
    const career = careerFigures(info?.career)
    const block = el('details', 'report-block rogue-career', el('summary', '', el('h3', '', t('rogue.career'))))
    if (!career) {
        block.append(el('p', 'note', t('rogue.careerNone')))
        return block
    }
    const row = (label, key, value) => el('div', 'career-row',
        el('dt', '', label ? el('span', '', label) : null, el('code', 'career-key', key)), el('dd', '', value))
    const rows = [
        row(t('rogue.careerDifficulty'), 'clearInfo.difficulty', career.difficulty === null ? '—' : integer.format(career.difficulty)),
        row('', 'clearInfo.grade', career.grade === null ? '—' : integer.format(career.grade)),
        row(t('rogue.careerEndings'), 'clearInfo.endings', career.endings.length ? integer.format(career.endings.length) : '—'),
        ...career.numbers.map(({ key, value }) => row(CAREER_LABELS.has(key) ? t(`rogue.career.${key}`) : '', key, integer.format(value)))
    ]
    block.append(el('p', 'note', t('rogue.careerNote')), el('dl', 'career-grid', ...rows))
    if (career.endings.length) block.append(el('p', 'note', career.endings.join(' · ')))
    return block
}

/** Operators as portrait tiles, as on the 衛戍 match cards: elite top left, level bottom right. */
function operatorTiles(ops, t, small = false) {
    if (!ops?.length) return el('p', 'note', t('rogue.noOps'))
    return el('div', 'match-squad rogue-squad' + (small ? ' small' : ''), ...ops.map(op => {
        const tile = el('div', 'op' + (op.rarity !== null && op.rarity >= 5 ? ' six-star' : ''),
            picture(op.image, 'op-avatar', op.name, el('span', 'op-fallback', initials(op.name))),
            op.elite ? el('span', 'op-tier', `E${op.elite}`) : null,
            op.level !== null ? el('span', 'op-equips', String(op.level)) : null)
        tile.title = [op.name, op.elite !== null ? `E${op.elite}` : null, op.level !== null ? `Lv.${op.level}` : null].filter(Boolean).join(' · ')
        return tile
    }))
}

function runCard(run, relics, { t, language, integer }) {
    const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
    const result = run.success === null ? 'unknown' : run.success ? 'win' : 'loss'
    const band = el('div', 'match-band',
        el('strong', '', t(`rogue.result.${result}`)),
        run.favoured ? el('span', 'run-star', t('rogue.favoured')) : null,
        el('span', 'match-date', run.end ? date.format(run.end) : '—'))
    const chips = el('div', 'chips',
        run.grade !== null ? el('span', 'chip grade-chip', t('rogue.grade', { n: integer.format(run.grade) })) : null,
        run.mode ? el('span', 'chip', run.mode) : null)
    const side = el('div', 'match-side',
        el('div', 'run-score', el('span', 'rounds-number', run.score === null ? '—' : integer.format(run.score)), el('span', 'note', t('rogue.score'))),
        chips,
        run.band ? el('div', 'run-squad', picture(run.band.image, 'squad-icon'), el('span', '', run.band.name)) : null,
        run.seconds !== null ? el('span', 'note', duration(run.seconds, t, integer)) : null)
    const countText = [
        ['zones', run.counts.zones], ['nodes', run.counts.nodes], ['normal', run.counts.normal], ['elite', run.counts.elite],
        ['boss', run.counts.boss], ['relics', run.counts.relics], ['upgrades', run.counts.upgrades]
    ].filter(([, value]) => value !== null).map(([key, value]) => t(`rogue.count.${key}`, { n: integer.format(value) }))
    const main = el('div', 'match-main',
        run.summary.length ? summaryLine(run.summary) : null,
        operatorTiles(fielded(run), t),
        relicStrip(run.relicIds, relics),
        countText.length ? el('p', 'note run-counts', countText.join(' · ')) : null,
        runDetails(run, relics, t, integer))
    return el('article', `match-card run-card ${result}`, band, el('div', 'match-body', side, main))
}

/** The run's collectibles as a row of icons (names on hover); those without a picture are left to Details. */
function relicStrip(ids, relics, max = 14) {
    const icons = [...new Set(ids)].map(id => ({ id, url: relics.pictures.get(id) || itemPicture(id) })).filter(item => item.url)
    if (!icons.length) return null
    const shown = icons.slice(0, max).map(({ id, url }) => {
        const name = relics.names.get(id) ?? id
        const icon = picture(url, 'strip-relic', name)
        if (icon) icon.title = name
        return icon
    })
    return el('div', 'relic-strip', ...shown, icons.length > max ? el('span', 'note', `+${icons.length - max}`) : null)
}

/** Skland's own sentence about the run; its highlighted pieces in bold. Text nodes only. */
function summaryLine(parts) {
    const line = el('p', 'run-summary', ...parts.map(part => (part.strong ? el('strong', '', part.text) : part.text)))
    line.title = plainText(parts)
    return line
}

function runDetails(run, relics, t, integer) {
    const section = (label, content) => el('div', 'run-detail', el('h4', '', label), content)
    const words = items => el('p', '', items.join(' · '))
    // Collectibles as chips, with Skland's picture where its itemInfo has one, else the CDN's.
    const items = entries => el('div', 'relic-list', ...entries.map(({ id, count }) => {
        const name = relics.names.get(id) ?? id
        const chip = el('span', 'relic', picture(relics.pictures.get(id) || itemPicture(id), 'relic-icon'),
            el('span', '', count > 1 ? `${name} ×${integer.format(count)}` : name))
        chip.title = name
        return chip
    }))
    const parts = [
        run.troop && run.init ? section(t('rogue.init'), operatorTiles(run.init, t, true)) : null,
        run.last ? section(t('rogue.last'), operatorTiles(run.last, t, true)) : null,
        run.relicIds.length ? section(t('rogue.relics'), items(run.relicIds.map(id => ({ id, count: 1 })))) : null,
        run.totems.length ? section(t('rogue.totems'), items(run.totems)) : null,
        run.tags.length ? section(t('rogue.tags'), words(run.tags.map(tag => tag.name || tag.id))) : null,
        run.lastStage ? section(t('rogue.lastStage'), el('p', '', run.lastStage)) : null,
        run.seed ? section(t('rogue.seed'), el('p', '', el('code', '', run.seed))) : null
    ].filter(Boolean)
    if (!parts.length) return null
    return el('details', 'run-details', el('summary', '', t('rogue.details')), ...parts)
}

function runList(runs, info, { limit, t, language, integer, onShowAll }) {
    const relics = { names: itemNames(info?.itemInfo), pictures: itemPictures(info?.itemInfo) }
    const shown = limit ? runs.slice(0, limit) : runs
    const block = el('div', 'rogue-runs', el('h3', '', t('rogue.list')),
        el('div', 'match-list', ...shown.map(run => runCard(run, relics, { t, language, integer }))))
    if (shown.length < runs.length) {
        const more = el('button', 'secondary', t('rogue.showAll'))
        more.type = 'button'
        more.addEventListener('click', onShowAll)
        block.append(el('p', 'note', t('rogue.limited', { shown: integer.format(shown.length), n: integer.format(runs.length) })), more)
    }
    return block
}

/** Field names (never values) of what Skland sent, with a copy button. */
function fieldsBlock(stored, infos, t) {
    const text = JSON.stringify(rogueFields(stored, infos))
    const output = el('pre', 'code calibration', text)
    const status = el('span', 'status')
    status.setAttribute('role', 'status')
    const button = el('button', 'secondary', t('rogue.fieldsCopy'))
    button.type = 'button'
    button.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(text)
            status.textContent = t('rogue.fieldsCopied')
        } catch {
            const range = document.createRange()
            range.selectNodeContents(output)
            getSelection().removeAllRanges()
            getSelection().addRange(range)
        }
    })
    return el('details', 'how calibration-block', el('summary', '', t('rogue.fields')),
        el('p', 'note', t('rogue.fieldsNote')), el('p', 'row', button, status), output)
}
