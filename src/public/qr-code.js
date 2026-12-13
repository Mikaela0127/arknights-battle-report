// Small QR code encoder (ISO/IEC 18004): byte mode, error correction level M,
// versions 1-6 (up to 106 bytes), which covers the scan-login link. Written for this
// page so it needs no third-party code; checked against an independent encoder.

// Per version at level M: total codewords, EC codewords per block, number of blocks.
// Blocks are equal-sized for versions 1-6.
const LEVEL_M = [null,
    { total: 26, ec: 10, blocks: 1 },
    { total: 44, ec: 16, blocks: 1 },
    { total: 70, ec: 26, blocks: 1 },
    { total: 100, ec: 18, blocks: 2 },
    { total: 134, ec: 24, blocks: 2 },
    { total: 172, ec: 16, blocks: 4 }
]
const MAX_VERSION = LEVEL_M.length - 1

// GF(256) with the QR polynomial x^8 + x^4 + x^3 + x^2 + 1.
const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x
    LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)

/** Reed-Solomon generator polynomial of the given degree, highest power first. */
function generator(degree) {
    let poly = [1]
    for (let i = 0; i < degree; i++) {
        const next = new Array(poly.length + 1).fill(0)
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j]
            next[j + 1] ^= mul(poly[j], EXP[i])
        }
        poly = next
    }
    return poly
}

function ecCodewords(data, degree) {
    const gen = generator(degree)
    const rest = new Array(degree).fill(0)
    for (const byte of data) {
        const factor = byte ^ rest.shift()
        rest.push(0)
        for (let i = 0; i < degree; i++) rest[i] ^= mul(gen[i + 1], factor)
    }
    return rest
}

const dataCodewords = version => LEVEL_M[version].total - LEVEL_M[version].ec * LEVEL_M[version].blocks
/** Bytes that fit in byte mode: 4 mode bits and an 8-bit count come first. */
export const capacity = version => Math.floor((dataCodewords(version) * 8 - 12) / 8)

/** Data and error-correction codewords, interleaved by block. */
function codewords(bytes, version) {
    const { ec, blocks } = LEVEL_M[version]
    const length = dataCodewords(version)
    const bits = []
    const put = (value, count) => { for (let i = count - 1; i >= 0; i--) bits.push((value >>> i) & 1) }
    put(0b0100, 4)
    put(bytes.length, 8)
    for (const byte of bytes) put(byte, 8)
    put(0, Math.min(4, length * 8 - bits.length))
    put(0, (8 - (bits.length % 8)) % 8)
    const data = []
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))
    for (let pad = 0xec; data.length < length; pad ^= 0xec ^ 0x11) data.push(pad)

    const size = length / blocks
    const dataBlocks = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size))
    const ecBlocks = dataBlocks.map(block => ecCodewords(block, ec))
    const out = []
    for (let i = 0; i < size; i++) for (const block of dataBlocks) out.push(block[i])
    for (let i = 0; i < ec; i++) for (const block of ecBlocks) out.push(block[i])
    return out
}

const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    x => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
]

/** Grid with function patterns drawn and marked; data modules are left light. */
function baseGrid(version) {
    const size = version * 4 + 17
    const dark = Array.from({ length: size }, () => new Uint8Array(size))
    const fixed = Array.from({ length: size }, () => new Uint8Array(size))
    const set = (x, y, on) => {
        dark[y][x] = on ? 1 : 0
        fixed[y][x] = 1
    }
    for (let i = 0; i < size; i++) {
        set(6, i, i % 2 === 0)
        set(i, 6, i % 2 === 0)
    }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
        for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
                const x = cx + dx
                const y = cy + dy
                const ring = Math.max(Math.abs(dx), Math.abs(dy))
                if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, ring !== 2 && ring !== 4)
            }
        }
    }
    if (version >= 2) {
        const c = size - 7 // the single alignment pattern of versions 2-6
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
        }
    }
    drawFormat(set, size, 0) // reserve the format areas
    return { size, dark, fixed, set }
}

/** Format information for level M and the mask, both copies, plus the dark module. */
function drawFormat(set, size, mask) {
    const data = mask // level M is 00
    let rest = data
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537)
    const bits = ((data << 10) | rest) ^ 0x5412
    const bit = i => ((bits >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6))
    set(8, 8, bit(7))
    set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
}

function placeData(grid, words) {
    const { size, dark, fixed } = grid
    let i = 0
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5
        const upward = ((right + 1) & 2) === 0
        for (let step = 0; step < size; step++) {
            const y = upward ? size - 1 - step : step
            for (let j = 0; j < 2; j++) {
                const x = right - j
                if (fixed[y][x] || i >= words.length * 8) continue
                dark[y][x] = (words[i >>> 3] >>> (7 - (i & 7))) & 1
                i++
            }
        }
    }
}

/** Lower is easier to scan; the usual four penalty rules. */
function penalty(dark, size) {
    let score = 0
    const lines = []
    for (let y = 0; y < size; y++) lines.push(Array.from(dark[y]))
    for (let x = 0; x < size; x++) lines.push(dark.map(row => row[x]))
    const finder = [[1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]]
    for (const line of lines) {
        let run = 1
        for (let i = 1; i <= size; i++) {
            if (i < size && line[i] === line[i - 1]) { run++; continue }
            if (run >= 5) score += 3 + run - 5
            run = 1
        }
        for (let i = 0; i + 11 <= size; i++) {
            for (const pattern of finder) if (pattern.every((v, k) => line[i + k] === v)) score += 40
        }
    }
    let darkCount = 0
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            darkCount += dark[y][x]
            if (x + 1 < size && y + 1 < size) {
                const v = dark[y][x]
                if (dark[y][x + 1] === v && dark[y + 1][x] === v && dark[y + 1][x + 1] === v) score += 3
            }
        }
    }
    const total = size * size
    score += 10 * Math.max(0, Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1)
    return score
}

/**
 * Encodes text (UTF-8) and returns { size, modules }, modules[y][x] = 1 for dark.
 * mask forces a mask pattern (0-7); by default the lowest-penalty one is used.
 */
export function encodeQr(text, { mask } = {}) {
    const bytes = new TextEncoder().encode(String(text))
    let version = 1
    while (version <= MAX_VERSION && capacity(version) < bytes.length) version++
    if (version > MAX_VERSION) throw new RangeError('text too long for a QR code here')
    const words = codewords(bytes, version)
    const candidates = mask === undefined ? MASKS.map((_, i) => i) : [mask]
    let best = null
    for (const m of candidates) {
        const grid = baseGrid(version)
        placeData(grid, words)
        for (let y = 0; y < grid.size; y++) {
            for (let x = 0; x < grid.size; x++) if (!grid.fixed[y][x] && MASKS[m](x, y)) grid.dark[y][x] ^= 1
        }
        drawFormat(grid.set, grid.size, m)
        const score = candidates.length > 1 ? penalty(grid.dark, grid.size) : 0
        if (!best || score < best.score) best = { score, size: grid.size, modules: grid.dark, version, mask: m }
    }
    return { size: best.size, modules: best.modules, version: best.version, mask: best.mask }
}

/** SVG path data for the dark modules, one unit per module, offset by the quiet zone. */
export function qrPath({ size, modules }, quiet = 4) {
    const parts = []
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) if (modules[y][x]) parts.push(`M${x + quiet} ${y + quiet}h1v1h-1z`)
    }
    return parts.join('')
}
