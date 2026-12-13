// Server for the page: static files from src/public, plus the login relay
// (qr-relay.js) under /api/qr/ and /api/token/. No storage, no logs of requests, no third-party
// dependencies. Every Skland call with a Cred happens in the player's browser.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RelayError, clientAddress, createLimiter, createQrRelay, rateKey } from './qr-relay.js'

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'public')
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3001)

const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json; charset=utf-8'
}

export const securityHeaders = {
    'Content-Security-Policy': [
        "default-src 'none'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data: https://*.hycdn.cn https://*.hypergryph.com https://*.skland.com",
        "connect-src 'self' https://zonai.skland.com",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'"
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control': 'no-cache'
}

/** Map a URL path to a file under root, or null if it would leave root. */
export function resolvePath(urlPath) {
    let path
    try { path = decodeURIComponent(urlPath.split('?')[0]) } catch { return null }
    if (path.includes('\0')) return null
    if (path.endsWith('/')) path += 'index.html'
    const file = normalize(join(root, path))
    return file.startsWith(root + sep) ? file : null
}

const MAX_BODY = 2048
const MAX_IN_FLIGHT = 64 // relay calls waiting on Hypergryph at once
const MINUTE = 60_000
const TOO_LARGE = Symbol('too large')

/** Reads a small JSON body: the value, TOO_LARGE, or null if it is not JSON. */
async function readJson(req) {
    let size = 0
    const chunks = []
    // destroyOnReturn: false keeps the socket for the 413 reply when we stop early.
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > MAX_BODY) return TOO_LARGE
        chunks.push(chunk)
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { return null }
}

/** Only pages of this site may call the API: the Origin must name this host. */
function sameOrigin(req) {
    try {
        const origin = new URL(req.headers.origin)
        return /^https?:$/.test(origin.protocol) && origin.host === String(req.headers.host ?? '').toLowerCase()
    } catch {
        return false
    }
}

export function createAppServer({ relay = createQrRelay(), now = Date.now } = {}) {
    const limits = {
        start: [createLimiter({ limit: 6, windowMs: MINUTE, now }), createLimiter({ limit: 60, windowMs: MINUTE, now })],
        check: [createLimiter({ limit: 90, windowMs: MINUTE, now }), createLimiter({ limit: 1200, windowMs: MINUTE, now })],
        // A player binds once in a while; the hourly cap keeps token probing off the passport.
        token: [createLimiter({ limit: 6, windowMs: MINUTE, now }), createLimiter({ limit: 60, windowMs: MINUTE, now }),
            createLimiter({ limit: 20, windowMs: 60 * MINUTE, now })]
    }
    let inFlight = 0

    async function api(req, res, action) {
        const reply = (status, body, extra = {}) => {
            const text = JSON.stringify(body)
            res.writeHead(status, {
                ...securityHeaders, 'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': Buffer.byteLength(text), 'Cache-Control': 'no-store', ...extra
            }).end(text)
        }
        if (req.method !== 'POST') {
            res.writeHead(405, { Allow: 'POST', ...securityHeaders }).end()
            return
        }
        if (!sameOrigin(req)) return reply(403, { error: 'origin' })
        if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return reply(415, { error: 'type' })
        const [perClient, overall, hourly] = limits[action]
        const client = rateKey(clientAddress(req.socket.remoteAddress, req.headers['x-forwarded-for']))
        // A full global window must not use up a client's own quota as well.
        const allowed = overall.available('all') && (!hourly || hourly.available(client))
            && perClient.allow(client) && (!hourly || hourly.allow(client)) && overall.allow('all')
        if (!allowed) return reply(429, { error: 'busy' })
        let body = null
        try { body = await readJson(req) } catch { /* client went away mid-request */ }
        if (body === TOO_LARGE) {
            res.once('finish', () => req.destroy()) // stop reading the rest of the body
            return reply(413, { error: 'body' }, { Connection: 'close' })
        }
        if (!body || typeof body !== 'object') return reply(400, { error: 'body' })
        if (inFlight >= MAX_IN_FLIGHT) return reply(503, { error: 'busy' })
        inFlight++
        try {
            const result = action === 'start' ? await relay.start()
                : action === 'check' ? await relay.check(body.ticket)
                    : await relay.exchange(body.token)
            return reply(200, result)
        } catch (error) {
            return error instanceof RelayError ? reply(error.status, { error: error.reason }) : reply(500, { error: 'internal' })
        } finally {
            inFlight--
        }
    }

    const server = createServer(async (req, res) => {
        const path = (req.url || '/').split('?')[0]
        // api() handles its own errors; the catch only keeps a dropped socket from
        // becoming an unhandled rejection, which would stop the process.
        if (path === '/api/qr/start') return api(req, res, 'start').catch(() => res.destroy())
        if (path === '/api/qr/check') return api(req, res, 'check').catch(() => res.destroy())
        if (path === '/api/token/exchange') return api(req, res, 'token').catch(() => res.destroy())
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405, { Allow: 'GET, HEAD', ...securityHeaders }).end()
            return
        }
        const file = resolvePath(req.url || '/')
        const type = file && types[extname(file)]
        if (!type) {
            res.writeHead(404, securityHeaders).end()
            return
        }
        try {
            const body = await readFile(file)
            res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, ...securityHeaders })
            res.end(req.method === 'HEAD' ? undefined : body)
        } catch {
            res.writeHead(404, securityHeaders).end()
        }
    })
    // Node's defaults (60 s for headers, 5 min for a request) let slow clients hold
    // sockets; every request here is small.
    server.headersTimeout = 10_000
    server.requestTimeout = 15_000
    return server
}

export const server = createAppServer()

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    server.listen(port, host, () => console.log(`listening on http://${host}:${port}`))
}
