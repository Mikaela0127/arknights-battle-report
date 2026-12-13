// Login relay. Hypergryph's passport (as.hypergryph.com) answers browsers only on
// Hypergryph's own sites, so the page cannot run its steps itself. This relay runs them
// for QR login, or for an account token the player copied from the official site, and
// returns only the one-time Skland authorisation code; the page exchanges that code for
// a Cred directly with Skland, so the Cred never passes through this server. An account
// token exists here only for the length of one request: nothing is stored or logged,
// and the relay keeps no state besides rate counters.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const PASSPORT = 'https://as.hypergryph.com'
const APP_CODE = '4ca99fa6b56cc2ba' // Skland's app code at the passport
const APP_AGENT = 'Skland/2.2.0 (com.hypergryph.skland; build:200200057; Android; )'
const SCAN_LIFETIME_MS = 100_000
const UPSTREAM_TIMEOUT_MS = 10_000
const SCAN_ID = /^[0-9a-f]{32}$/
// The passport's tokens and codes are base64, standard or URL-safe.
const CODE = /^[A-Za-z0-9+/=_-]{8,512}$/
// Account tokens: base64 with '=' only as trailing padding.
const TOKEN = /^[A-Za-z0-9+/_-]{16,510}={0,2}$/

export class RelayError extends Error {
    /** status: HTTP status for the page; reason: a short machine-readable word. */
    constructor(status, reason, upstreamStatus) {
        super(reason)
        this.status = status
        this.reason = reason
        this.upstreamStatus = upstreamStatus // the passport's HTTP status, if it answered
    }
}

export function createQrRelay({ fetchImpl = globalThis.fetch, now = Date.now, secret = randomBytes(32) } = {}) {
    const sign = value => createHmac('sha256', secret).update(value).digest()

    /** Trades an account token for a Skland authorisation code; `reason` on refusal. */
    async function grantCode(token, reason) {
        let grant
        try {
            grant = await upstream('/user/oauth2/v2/grant', { appCode: APP_CODE, type: 0, token }, { 'User-Agent': APP_AGENT })
        } catch (error) {
            // 400 (malformed) and 401 (expired or invalid) refuse the token itself; other
            // failures such as 403 or 429 concern this server, not the token.
            throw error.upstreamStatus === 400 || error.upstreamStatus === 401 ? new RelayError(502, reason) : error
        }
        const code = grant?.data?.code
        // The grant answer reports success in msg; status may be absent.
        const granted = grant?.status === 0 || (grant?.status === undefined && grant?.msg === 'OK')
        if (!granted || typeof code !== 'string' || !CODE.test(code)) throw new RelayError(502, reason)
        return code
    }

    async function upstream(path, body, headers = {}) {
        let response
        try {
            response = await fetchImpl(PASSPORT + path, {
                method: body ? 'POST' : 'GET',
                headers: body ? { 'Content-Type': 'application/json;charset=utf-8', ...headers } : headers,
                body: body ? JSON.stringify(body) : undefined,
                redirect: 'error',
                signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
            })
        } catch {
            throw new RelayError(502, 'upstream')
        }
        if (!response.ok) {
            await response.body?.cancel().catch(() => {})
            throw new RelayError(502, 'upstream', response.status)
        }
        try {
            return await response.json()
        } catch {
            throw new RelayError(502, 'upstream')
        }
    }

    function readTicket(ticket) {
        if (typeof ticket !== 'string' || ticket.length > 512) throw new RelayError(400, 'ticket')
        const parts = ticket.split('.')
        const [payload, mac] = parts
        if (parts.length !== 2 || !payload || !mac) throw new RelayError(400, 'ticket')
        const given = Buffer.from(mac, 'base64url')
        const expected = sign(payload)
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new RelayError(400, 'ticket')
        let data
        try { data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) } catch { throw new RelayError(400, 'ticket') }
        if (!SCAN_ID.test(data?.s) || !Number.isFinite(data?.e)) throw new RelayError(400, 'ticket')
        if (data.e <= now()) throw new RelayError(410, 'expired')
        return data.s
    }

    return {
        /** A new scan: the text to show as a QR code and a ticket for check(). */
        async start() {
            const result = await upstream('/general/v1/gen_scan/login', { appCode: APP_CODE })
            const scanId = result?.data?.scanId
            if (result?.status !== 0 || !SCAN_ID.test(scanId)) throw new RelayError(502, 'upstream')
            const payload = Buffer.from(JSON.stringify({ s: scanId, e: now() + SCAN_LIFETIME_MS })).toString('base64url')
            return {
                // Built here rather than taken from the response, so the page only ever
                // encodes this fixed scheme.
                scanUrl: `hypergryph://scan_login?scanId=${scanId}`,
                ticket: `${payload}.${sign(payload).toString('base64url')}`,
                expiresIn: SCAN_LIFETIME_MS
            }
        },

        /**
         * { status: 'waiting' | 'scanned' } while the player has not confirmed in the
         * app, then { status: 'confirmed', code } once: the Skland authorisation code.
         */
        async check(ticket) {
            const scanId = readTicket(ticket)
            const status = await upstream(`/general/v1/scan_status?${new URLSearchParams({ scanId })}`)
            const scanCode = status?.data?.scanCode
            if (status?.status !== 0 || typeof scanCode !== 'string' || !scanCode) {
                // 100: not scanned yet; 101: scanned, waiting for confirmation in the app.
                // Anything else keeps the page waiting until the ticket expires.
                return { status: status?.status === 101 ? 'scanned' : 'waiting' }
            }
            const login = await upstream('/user/auth/v1/token_by_scan_code', { scanCode })
            const token = login?.data?.token
            if (login?.status !== 0 || typeof token !== 'string' || !token) throw new RelayError(502, 'login')
            return { status: 'confirmed', code: await grantCode(token, 'grant') }
        },

        /**
         * { code } for an account token the player copied from the official site
         * (web-api.hypergryph.com/account/info/hg). A refused token is 'rejected'.
         */
        async exchange(token) {
            if (typeof token !== 'string' || !TOKEN.test(token)) throw new RelayError(400, 'token')
            return { code: await grantCode(token, 'rejected') }
        }
    }
}

/**
 * Fixed-window counters per key. allow(key) is false once `limit` calls were made in
 * the current window; old windows are dropped as they pass.
 */
export function createLimiter({ limit, windowMs, now = Date.now, maxKeys = 10_000 }) {
    let windowStart = now()
    let counts = new Map()
    const roll = () => {
        const time = now()
        if (time - windowStart >= windowMs) {
            windowStart = time
            counts = new Map()
        }
    }
    return {
        /** Whether allow(key) would pass, without counting a call. */
        available(key) {
            roll()
            return (counts.get(key) ?? 0) < limit && (counts.has(key) || counts.size < maxKeys)
        },
        allow(key) {
            roll()
            const used = counts.get(key) ?? 0
            if (used >= limit) return false
            // Too many distinct keys in one window: refuse new ones rather than grow.
            if (!counts.has(key) && counts.size >= maxKeys) return false
            counts.set(key, used + 1)
            return true
        }
    }
}

const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:)/i

/**
 * The client address for rate limits. X-Forwarded-For is trusted only from a proxy on
 * a loopback or private address (the reverse proxy on the same host); its last entry
 * is the address that proxy saw. This assumes that proxy faces the internet itself:
 * Caddy then replaces any X-Forwarded-For a client sends. With a CDN in front, the
 * last entry would be the CDN's address instead.
 */
export function clientAddress(socketAddress = '', forwardedFor = '') {
    const peer = String(socketAddress).replace(/^::ffff:/i, '')
    if (PRIVATE.test(peer) && forwardedFor) {
        const last = String(forwardedFor).split(',').at(-1).trim()
        if (last) return last.replace(/^::ffff:/i, '')
    }
    return peer
}

/**
 * The rate-limit key for an address: IPv4 as is, IPv6 by its /64 network, since one
 * host can usually pick any address in its /64.
 */
export function rateKey(address) {
    const text = String(address).toLowerCase().split('%')[0]
    if (!text.includes(':')) return text
    const [head, tail = ''] = text.split('::')
    // A dotted IPv4 tail (::192.0.2.1) stands for two groups.
    const groupsOf = part => part.split(':').flatMap(group => group.includes('.') ? ['0', '0'] : [group])
    const left = head ? groupsOf(head) : []
    const right = text.includes('::') && tail ? groupsOf(tail) : []
    const groups = text.includes('::')
        ? [...left, ...new Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
        : left
    return groups.slice(0, 4).map(group => (parseInt(group, 16) || 0).toString(16)).join(':') + '::/64'
}
