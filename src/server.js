// Static file server for the page. Serves src/public only; no API, no storage, no
// third-party dependencies. All Skland calls happen in the player's browser.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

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
        "connect-src https://zonai.skland.com",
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

export const server = createServer(async (req, res) => {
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    server.listen(port, host, () => console.log(`listening on http://${host}:${port}`))
}
