// Draws the shareable report image on a canvas. Only text and shapes drawn here, no
// pictures from other origins, so the canvas can always be exported. The page builds the
// `card` object (already translated text and figures); this module only lays it out.
import { shade } from './report-core.js'

export const CARD_WIDTH = 1080
const PAD = 64
const INNER = CARD_WIDTH - 2 * PAD
const COLORS = {
    bg: '#0e1211',
    panel: '#161c1a',
    line: '#2a3330',
    text: '#eef2f1',
    muted: '#8b9893',
    accent: '#00e0ad',
    accentInk: '#06231b',
    warn: '#f0b54a'
}
const ACCENT_RGB = '0,224,173'
const MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace'
// Share of the accent mixed into an activity cell, by shade 0–4.
const LEVELS = [0, 0.3, 0.52, 0.76, 1]

/**
 * card: { kicker, title, name?, period, notEnough?, styleHeading, typeName, stamps[], grade?,
 * gradeLabel?, traits[], highlights[], radarHeading, axes[{ label, score|null }],
 * tiles[{ label, value, sub? }], activityHeading, activitySummary, days[{ day, n, inRange,
 * noData }], weekdays[7], footer, host }. Returns the canvas, sized to its content.
 */
export function drawShareCard(canvas, card, { fontFamily = 'system-ui, sans-serif' } = {}) {
    const scratch = document.createElement('canvas')
    scratch.width = CARD_WIDTH
    scratch.height = 4000
    const height = paint(scratch.getContext('2d'), card, fontFamily)
    canvas.width = CARD_WIDTH
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(scratch, 0, 0)
    frame(ctx, height)
    return canvas
}

function paint(ctx, card, family) {
    const font = (size, weight = 400, face = family) => { ctx.font = `${weight} ${size}px ${face}` }
    ctx.textBaseline = 'alphabetic'
    background(ctx)
    let y = PAD + 8

    // ----- header -----
    font(22, 600, MONO)
    ctx.fillStyle = COLORS.accent
    ctx.fillText(spaced(card.kicker), PAD, y + 18)
    font(24)
    ctx.fillStyle = COLORS.muted
    ctx.textAlign = 'right'
    ctx.fillText(card.period, CARD_WIDTH - PAD, y + 18)
    ctx.textAlign = 'left'
    y += 70
    font(46, 700)
    ctx.fillStyle = COLORS.text
    ctx.fillText(card.title, PAD, y)
    const nameRoom = INNER - ctx.measureText(card.title).width - 24
    if (card.name && nameRoom >= 48) {
        font(28)
        ctx.fillStyle = COLORS.muted
        ctx.fillText(clip(ctx, card.name, nameRoom), CARD_WIDTH - PAD - nameRoom, y)
    }
    y += 34
    rule(ctx, y)
    y += 40
    if (card.notEnough) {
        font(24)
        ctx.fillStyle = COLORS.warn
        for (const line of wrap(ctx, card.notEnough, INNER)) {
            y += 30
            ctx.fillText(line, PAD, y)
        }
        y += 24
    }

    // ----- play style -----
    y = heading(ctx, card.styleHeading, y, font)
    font(64, 800)
    ctx.fillStyle = COLORS.text
    for (const line of clamp(ctx, wrap(ctx, card.typeName, INNER), 2, INNER)) {
        y += 76
        ctx.fillText(line, PAD, y)
    }
    y += 32
    if (card.grade || card.stamps?.length) {
        y = badgeRow(ctx, card, y, font)
        y += 28
    }
    font(28)
    for (const line of card.traits.slice(0, 4)) {
        const lines = wrap(ctx, line, INNER - 36)
        lines.forEach((text, i) => {
            y += 42
            if (i === 0) {
                ctx.fillStyle = COLORS.accent
                ctx.fillRect(PAD + 2, y - 19, 12, 12)
            }
            ctx.fillStyle = COLORS.text
            ctx.fillText(text, PAD + 36, y)
        })
        y += 6
    }
    y += 40

    // ----- radar and figures -----
    const column = (INNER - 32) / 2
    heading(ctx, card.radarHeading, y, font)
    const top = y + 24
    radarChart(ctx, PAD, top, column, card.axes, font)
    tiles(ctx, PAD + column + 32, top + 8, column, card.tiles, font)
    y = top + column + 16

    // ----- highlights -----
    if (card.highlights.length) {
        font(26)
        for (const line of card.highlights.slice(0, 3)) {
            for (const text of wrap(ctx, `▸ ${line}`, INNER)) {
                y += 38
                ctx.fillStyle = COLORS.accent
                ctx.fillText(text, PAD, y)
            }
        }
        y += 40
    }

    // ----- activity -----
    if (card.days.length) {
        y = heading(ctx, card.activityHeading, y, font)
        y = activity(ctx, card, y + 20, font)
        y += 40
    }

    // ----- footer -----
    rule(ctx, y)
    y += 44
    font(20, 600, MONO)
    const hostWidth = card.host ? ctx.measureText(card.host).width + 32 : 0
    font(20)
    ctx.fillStyle = COLORS.muted
    const footer = wrap(ctx, card.footer, Math.max(INNER / 2, INNER - hostWidth))
    footer.forEach((line, i) => ctx.fillText(line, PAD, y + i * 28))
    if (card.host) {
        font(20, 600, MONO)
        ctx.fillStyle = COLORS.accent
        ctx.textAlign = 'right'
        ctx.fillText(card.host, CARD_WIDTH - PAD, y)
        ctx.textAlign = 'left'
    }
    return y + (Math.max(1, footer.length) - 1) * 28 + PAD
}

// ---------- parts ----------

function background(ctx) {
    const { width, height } = ctx.canvas
    ctx.fillStyle = COLORS.bg
    ctx.fillRect(0, 0, width, height)
    // A faint survey grid, and a diagonal accent band behind the header.
    ctx.strokeStyle = 'rgba(255,255,255,0.025)'
    ctx.lineWidth = 1
    for (let x = 0; x <= width; x += 54) line(ctx, x + 0.5, 0, x + 0.5, height)
    for (let y = 0; y <= height; y += 54) line(ctx, 0, y + 0.5, width, y + 0.5)
    const glow = ctx.createLinearGradient(width, 0, width - 520, 360)
    glow.addColorStop(0, `rgba(${ACCENT_RGB},0.16)`)
    glow.addColorStop(1, `rgba(${ACCENT_RGB},0)`)
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.moveTo(width - 560, 0)
    ctx.lineTo(width, 0)
    ctx.lineTo(width, 420)
    ctx.closePath()
    ctx.fill()
}

/** Corner brackets and an edge mark, drawn once the height is known. */
function frame(ctx, height) {
    const width = CARD_WIDTH
    const arm = 44
    const inset = 24
    ctx.strokeStyle = COLORS.accent
    ctx.lineWidth = 4
    for (const [x, y, dx, dy] of [[inset, inset, 1, 1], [width - inset, inset, -1, 1], [inset, height - inset, 1, -1], [width - inset, height - inset, -1, -1]]) {
        ctx.beginPath()
        ctx.moveTo(x, y + dy * arm)
        ctx.lineTo(x, y)
        ctx.lineTo(x + dx * arm, y)
        ctx.stroke()
    }
    ctx.fillStyle = COLORS.accent
    ctx.fillRect(0, height * 0.18, 6, 120)
}

function rule(ctx, y) {
    ctx.fillStyle = COLORS.line
    ctx.fillRect(PAD, y, INNER, 2)
    ctx.fillStyle = COLORS.accent
    ctx.fillRect(PAD, y - 1, 96, 4)
    ctx.fillRect(CARD_WIDTH - PAD - 12, y - 1, 12, 4)
}

function heading(ctx, text, y, font) {
    font(26, 700)
    ctx.fillStyle = COLORS.muted
    ctx.fillRect(PAD, y + 6, 6, 26)
    ctx.fillText(text, PAD + 20, y + 28)
    return y + 32
}

/** The grade badge, then up to two stamps as outlined tags, shortened to fit the row. */
function badgeRow(ctx, card, y, font) {
    const size = 76
    let x = PAD
    if (card.grade) {
        // A slanted badge, filled with the accent.
        ctx.fillStyle = COLORS.accent
        ctx.beginPath()
        ctx.moveTo(x + 16, y)
        ctx.lineTo(x + size + 16, y)
        ctx.lineTo(x + size, y + size)
        ctx.lineTo(x, y + size)
        ctx.closePath()
        ctx.fill()
        font(50, 800, MONO)
        ctx.fillStyle = COLORS.accentInk
        ctx.textAlign = 'center'
        ctx.fillText(card.grade, x + size / 2 + 8, y + size / 2 + 18)
        ctx.textAlign = 'left'
        x += size + 40
        if (card.gradeLabel && !card.stamps?.length) {
            font(24)
            ctx.fillStyle = COLORS.muted
            ctx.fillText(clip(ctx, card.gradeLabel, CARD_WIDTH - PAD - x), x, y + size / 2 + 9)
        }
    }
    font(28, 700)
    for (const stamp of (card.stamps ?? []).slice(0, 2)) {
        const room = CARD_WIDTH - PAD - x - 40
        if (room < 80) break
        const text = clip(ctx, stamp, room) // a long strategy name is shortened, not dropped
        const width = ctx.measureText(text).width + 40
        ctx.strokeStyle = COLORS.accent
        ctx.lineWidth = 3
        ctx.strokeRect(x + 1.5, y + 9.5, width - 3, size - 19)
        ctx.fillStyle = COLORS.accent
        ctx.fillText(text, x + 20, y + size / 2 + 10)
        x += width + 20
    }
    return y + size
}

function radarChart(ctx, x, y, size, axes, font) {
    const cx = x + size / 2
    const cy = y + size / 2 + 8
    const radius = size * 0.3
    const point = (i, r) => {
        const angle = -Math.PI / 2 + i * 2 * Math.PI / axes.length
        return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)]
    }
    const polygon = r => {
        ctx.beginPath()
        axes.forEach((_, i) => ctx[i ? 'lineTo' : 'moveTo'](...point(i, r(i))))
        ctx.closePath()
    }
    ctx.strokeStyle = COLORS.line
    ctx.lineWidth = 2
    for (const level of [0.25, 0.5, 0.75, 1]) {
        polygon(() => radius * level)
        ctx.stroke()
    }
    axes.forEach((_, i) => line(ctx, cx, cy, ...point(i, radius)))
    polygon(i => radius * (axes[i].score ?? 0) / 100)
    ctx.fillStyle = `rgba(${ACCENT_RGB},0.22)`
    ctx.fill()
    ctx.strokeStyle = COLORS.accent
    ctx.lineWidth = 3
    ctx.stroke()
    axes.forEach((axis, i) => {
        if (axis.score === null) return
        const [px, py] = point(i, radius * axis.score / 100)
        ctx.fillStyle = COLORS.accent
        ctx.beginPath()
        ctx.arc(px, py, 6, 0, 2 * Math.PI)
        ctx.fill()
    })
    axes.forEach((axis, i) => {
        const [lx, ly] = point(i, radius + 34)
        const align = Math.abs(lx - cx) < 4 ? 'center' : lx > cx ? 'left' : 'right'
        ctx.textAlign = align
        // Room up to the column's edges (the gap before the tiles on the right).
        const room = align === 'center' ? size : align === 'left' ? x + size + 16 - lx : lx - x + PAD / 2
        const above = ly < cy - radius * 0.5
        font(22)
        ctx.fillStyle = COLORS.muted
        ctx.fillText(clip(ctx, axis.label, room), lx, above ? ly - 30 : ly)
        font(32, 700, MONO)
        ctx.fillStyle = axis.score === null ? COLORS.muted : COLORS.text
        ctx.fillText(axis.score === null ? '—' : String(axis.score), lx, above ? ly + 4 : ly + 34)
    })
    ctx.textAlign = 'left'
}

function tiles(ctx, x, y, width, items, font) {
    const gap = 16
    const tileWidth = (width - gap) / 2
    const tileHeight = (width - 2 * gap) / 3
    items.slice(0, 6).forEach((item, i) => {
        const tx = x + (i % 2) * (tileWidth + gap)
        const ty = y + Math.floor(i / 2) * (tileHeight + gap)
        ctx.fillStyle = COLORS.panel
        ctx.fillRect(tx, ty, tileWidth, tileHeight)
        ctx.fillStyle = COLORS.accent
        ctx.fillRect(tx, ty, 4, tileHeight)
        font(20)
        ctx.fillStyle = COLORS.muted
        ctx.fillText(clip(ctx, item.label, tileWidth - 36), tx + 20, ty + 36)
        fit(ctx, item.value, tileWidth - 36, 40, 22, size => font(size, 700))
        ctx.fillStyle = COLORS.text
        ctx.fillText(item.value, tx + 20, ty + 84)
        if (item.sub) {
            font(18)
            ctx.fillStyle = COLORS.muted
            ctx.fillText(clip(ctx, item.sub, tileWidth - 36), tx + 20, ty + tileHeight - 18)
        }
    })
}

/** A calendar of up to six weeks, or weekly columns for longer ranges (last 53 weeks). */
function activity(ctx, card, y, font) {
    let days = card.days
    const weeks = Math.ceil(days.length / 7)
    if (weeks > 53) days = days.slice((weeks - 53) * 7)
    const max = days.filter(day => day.inRange).reduce((most, day) => Math.max(most, day.n), 0)
    const paintCell = (day, x, cy, size, radius) => {
        const level = shade(day.n, max)
        ctx.globalAlpha = day.inRange ? 1 : 0.35
        ctx.fillStyle = day.noData && !day.n ? COLORS.bg : mix(LEVELS[level])
        roundRect(ctx, x, cy, size, size, radius)
        ctx.fill()
        if (day.noData && !day.n) {
            ctx.strokeStyle = COLORS.line
            ctx.lineWidth = 1.5
            ctx.stroke()
        }
        ctx.globalAlpha = 1
        return level
    }
    if (days.length <= 42) {
        const size = 64
        const gap = 10
        font(20)
        ctx.fillStyle = COLORS.muted
        ctx.textAlign = 'center'
        card.weekdays.forEach((name, i) => ctx.fillText(name, PAD + i * (size + gap) + size / 2, y + 20))
        const top = y + 38
        days.forEach((day, i) => {
            const x = PAD + (i % 7) * (size + gap)
            const cy = top + Math.floor(i / 7) * (size + gap)
            const level = paintCell(day, x, cy, size, 8)
            font(20, 600)
            ctx.fillStyle = level >= 3 ? COLORS.accentInk : COLORS.muted
            ctx.globalAlpha = day.inRange ? 1 : 0.35
            ctx.textAlign = 'right'
            ctx.fillText(String(new Date(day.day).getDate()), x + size - 8, cy + 26)
            ctx.globalAlpha = 1
        })
        ctx.textAlign = 'left'
        const rows = Math.ceil(days.length / 7)
        const side = PAD + 7 * (size + gap) + 24
        font(28, 700)
        ctx.fillStyle = COLORS.text
        const summary = wrap(ctx, card.activitySummary, CARD_WIDTH - PAD - side)
        summary.forEach((text, i) => ctx.fillText(text, side, top + 40 + i * 40))
        // Under the summary, and level with the last row when the grid is taller.
        const legendY = Math.max(top + rows * (size + gap) - gap - 24, top + 40 + (summary.length - 1) * 40 + 24)
        legend(ctx, side, legendY, 24, font, card)
        return Math.max(top + rows * (size + gap) - gap, legendY + 24)
    }
    const columns = Math.ceil(days.length / 7)
    const gap = 4
    const size = Math.min(40, (INNER - gap * (columns - 1)) / columns)
    days.forEach((day, i) => paintCell(day, PAD + Math.floor(i / 7) * (size + gap), y + (i % 7) * (size + gap), size, Math.min(6, size / 4)))
    const bottom = y + 7 * (size + gap) - gap
    const legendX = CARD_WIDTH - PAD - 5 * 30 - 120
    font(24, 700)
    ctx.fillStyle = COLORS.text
    ctx.fillText(clip(ctx, card.activitySummary, legendX - PAD - 16), PAD, bottom + 48)
    legend(ctx, legendX, bottom + 26, 24, font, card)
    return bottom + 48
}

function legend(ctx, x, y, size, font, card) {
    font(18)
    ctx.fillStyle = COLORS.muted
    ctx.fillText(card.less, x, y + size - 5)
    let cx = x + ctx.measureText(card.less).width + 10
    LEVELS.forEach(level => {
        ctx.fillStyle = mix(level)
        roundRect(ctx, cx, y, size, size, 4)
        ctx.fill()
        cx += size + 6
    })
    ctx.fillStyle = COLORS.muted
    ctx.fillText(card.more, cx + 4, y + size - 5)
}

// ---------- helpers ----------

function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
}

function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, width, height, radius)
    else ctx.rect(x, y, width, height)
}

/** The panel colour with `share` of the accent mixed in. */
function mix(share) {
    const from = [0x1f, 0x27, 0x25]
    const to = ACCENT_RGB.split(',').map(Number)
    return `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * share)).join(',')})`
}

const spaced = text => [...String(text)].join(' ')

/**
 * Breaks text into lines no wider than `width`: CJK between any two characters (keeping
 * closing punctuation with the character before it), other scripts between words.
 */
export function wrap(ctx, text, width) {
    const cjk = '\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF'
    const tokens = String(text).match(new RegExp(`[\u201C\u2018「『（【]*[${cjk}][、。，．,.!?！？：；」』）)\\]】\u201D\u2019]*|[^\\s${cjk}]+\\s*|\\s+`, 'g')) ?? []
    const lines = []
    let current = ''
    for (const token of tokens) {
        const next = current + token
        if (current.trim() && ctx.measureText(next.trimEnd()).width > width) {
            lines.push(current.trimEnd())
            current = token.trimStart()
        } else {
            current = next
        }
    }
    if (current.trim()) lines.push(current.trimEnd())
    return lines
}

/** At most `max` lines; the last one ends in an ellipsis when text was cut. */
function clamp(ctx, lines, max, width) {
    if (lines.length <= max) return lines
    return [...lines.slice(0, max - 1), clip(ctx, `${lines[max - 1]}${lines[max]}`, width)]
}

/** The text, shortened with an ellipsis to fit `width`. */
function clip(ctx, text, width) {
    if (ctx.measureText(text).width <= width) return text
    const chars = [...text]
    while (chars.length && ctx.measureText(`${chars.join('')}…`).width > width) chars.pop()
    return `${chars.join('')}…`
}

/** Sets the largest font size from `size` down to `min` at which the text fits. */
function fit(ctx, text, width, size, min, setFont) {
    for (let current = size; current >= min; current -= 2) {
        setFont(current)
        if (ctx.measureText(text).width <= width) return
    }
}
