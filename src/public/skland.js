// Minimal Skland client for the browser. Endpoints and the signing scheme are the
// community-documented ones (see docs/requirements.md "Data available"). The Cred is
// held only by the client object in memory and sent only to SKLAND_ORIGIN.
import { md5Hex } from './md5.js'

export const SKLAND_ORIGIN = 'https://zonai.skland.com'
const SIGN_VERSION = '1.21.0'
const TIMEOUT_MS = 15_000
const AUTH_CODES = new Set([10002, 10003, 10004, 10005])
const encoder = new TextEncoder()

/**
 * kind: 'rejected' (Cred not accepted), 'network', 'server', 'signature' (Skland
 * refused the signature, often a wrong clock), 'unsupported' (no Web Crypto: page not
 * opened via localhost or HTTPS), 'noSeason'
 */
export class SklandError extends Error {
    constructor(kind, detail = '') {
        super(detail ? `${kind}: ${detail}` : kind)
        this.kind = kind
    }
}

/**
 * Turn pasted text into a Cred, or '' if it cannot be one. Accepts surrounding
 * whitespace and quotes, and a "cred,token" pair as other tools copy it.
 */
export function normalizeCred(text) {
    let value = String(text ?? '').replace(/\s+/g, '')
    value = value.split(',')[0]
    value = value.replace(/^["']+|["']+$/g, '')
    return /^[!-~]{1,4096}$/.test(value) && !/["',]/.test(value) ? value : ''
}

export async function signHeaders(token, path, query, timestamp, subtle = globalThis.crypto?.subtle) {
    if (!subtle) throw new SklandError('unsupported', 'Web Crypto unavailable')
    const profile = { platform: '1', timestamp, dId: '', vName: SIGN_VERSION }
    // An empty HMAC key is invalid in Web Crypto; one zero byte is equivalent.
    const keyBytes = token ? encoder.encode(token) : new Uint8Array(1)
    const key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const mac = await subtle.sign('HMAC', key, encoder.encode(path + query + timestamp + JSON.stringify(profile)))
    const hex = Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, '0')).join('')
    return { ...profile, sign: md5Hex(hex), language: 'zh-hans-CN' }
}

const GRANT_CODE = /^[A-Za-z0-9+/=_-]{8,512}$/ // base64, standard or URL-safe
// Account tokens: base64 with '=' only as trailing padding. Longer than a word, so
// stray page text is not taken for one.
const ACCOUNT_TOKEN = /^[A-Za-z0-9+/_-]{16,510}={0,2}$/
const SIGNED_OUT = /unauthori[sz]ed|未登|请先登|請先登|过期|過期|失效/i

/**
 * The Hypergryph account token in text pasted from web-api.hypergryph.com/account/info/hg.
 * Only the page's JSON is taken (text around it is ignored, and a JSON viewer's
 * `content: "..."` line works too), never a bare string: a Cred pasted here by mistake
 * must not leave the browser. { token } or { error: 'login' | 'format' }; 'login' when
 * the page says the player is not logged in.
 */
export function readAccountToken(text) {
    const value = String(text ?? '')
    const first = value.indexOf('{')
    const last = value.lastIndexOf('}')
    let page = null
    if (first !== -1 && first < last) {
        try { page = JSON.parse(value.slice(first, last + 1)) } catch { /* not the whole page */ }
    }
    const content = page?.data?.content ?? value.match(/"?content"?\s*:\s*"([^"\s]*)"/)?.[1]
    if (typeof content === 'string' && ACCOUNT_TOKEN.test(content)) return { token: content }
    const signedOut = page?.statusCode === 401 || page?.status === 3 || SIGNED_OUT.test(value)
    return { error: signedOut ? 'login' : 'format' }
}

/**
 * Trades a one-time Hypergryph authorisation code (from QR login) for a Cred. The
 * request goes from the browser straight to Skland, so the Cred never passes through
 * this site's server.
 */
export async function credFromCode(code, { fetchImpl = globalThis.fetch.bind(globalThis), now = () => Date.now() } = {}) {
    if (typeof code !== 'string' || !GRANT_CODE.test(code)) throw new SklandError('rejected', 'malformed code')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    let response
    let body
    try {
        response = await fetchImpl(SKLAND_ORIGIN + '/web/v1/user/auth/generate_cred_by_code', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                platform: '3', timestamp: String(Math.floor(now() / 1000)), vName: '1.0.0'
            },
            body: JSON.stringify({ kind: 1, code }),
            credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
            signal: controller.signal
        })
        body = await response.json().catch(() => null)
    } catch {
        throw new SklandError('network')
    } finally {
        clearTimeout(timer)
    }
    const cred = body?.data?.cred
    if (response.ok && body?.code === 0 && typeof cred === 'string' && cred && normalizeCred(cred) === cred) return cred
    const status = Number(body?.code)
    if (response.status === 401 || AUTH_CODES.has(status)) throw new SklandError('rejected', String(status))
    throw new SklandError('server', `${response.status}/${status}`)
}

const looksLikeSignatureProblem = message => /sign|签名|簽名|时间|時間|timestamp/i.test(String(message ?? ''))

const SKLAND_USER_ID = /^[A-Za-z0-9_-]{1,64}$/
const ROGUE_TOPIC = /^[A-Za-z][A-Za-z0-9_]{0,31}$/

/**
 * The Skland account id (not the game uid) in a user endpoint's data, or ''. Read from
 * `teenager.userId` (/api/v1/user/teenager) or `user.id` (/api/v1/user/me).
 */
export function skUserIdFrom(data) {
    for (const value of [data?.teenager?.userId, data?.user?.id, data?.user?.userId, data?.userId]) {
        const text = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? String(value)
            : typeof value === 'string' ? value.trim() : ''
        if (SKLAND_USER_ID.test(text)) return text
    }
    return ''
}

export function createClient(cred, { fetchImpl = globalThis.fetch.bind(globalThis), now = () => Date.now(), subtle } = {}) {
    if (!normalizeCred(cred) || normalizeCred(cred) !== cred) throw new SklandError('rejected', 'malformed Cred')
    let token = null
    let refreshing = null
    let skUserId = '' // the Skland account id, once looked up; memory only, like the Cred

    async function send(path, { params, uid, withToken = '' } = {}) {
        const query = new URLSearchParams(params ?? {}).toString()
        const timestamp = String(Math.floor(now() / 1000))
        const headers = await signHeaders(withToken, path, query, timestamp, subtle)
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
        try {
            const response = await fetchImpl(SKLAND_ORIGIN + path + (query ? '?' + query : ''), {
                headers: {
                    ...headers, cred,
                    ...(withToken ? { token: withToken } : {}),
                    ...(uid ? { 'sk-game-role': `1_${uid}_0` } : {})
                },
                credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
                signal: controller.signal
            })
            const body = await response.json().catch(() => null)
            return { response, body }
        } catch {
            throw new SklandError('network')
        } finally {
            clearTimeout(timer)
        }
    }

    function classify(response, body) {
        const code = Number(body?.code)
        if (response.status === 401 || AUTH_CODES.has(code)) return new SklandError('rejected', String(code))
        if (looksLikeSignatureProblem(body?.message)) return new SklandError('signature', String(code))
        return new SklandError('server', `${response.status}/${code}`)
    }

    /** Returns { value, fresh }: fresh when this call had to ask Skland for it. */
    async function getToken() {
        if (token && token.until > now()) return { value: token.value, fresh: false }
        const value = await (refreshing ??= (async () => {
            const { response, body } = await send('/api/v1/auth/refresh')
            const value = body?.data?.token
            if (!response.ok || Number(body?.code) !== 0 || typeof value !== 'string' || !value) throw classify(response, body)
            const seconds = Number(body.data.expiresIn ?? body.data.expireIn)
            const ttl = seconds > 0 ? Math.max(1, Math.min(seconds - 15, 300)) : 300
            token = { value, until: now() + ttl * 1000 }
            return value
        })().finally(() => { refreshing = null }))
        return { value, fresh: true }
    }

    async function get(path, options = {}, retried = false) {
        const { value: current, fresh } = await getToken()
        const { response, body } = await send(path, { ...options, withToken: current })
        const code = Number(body?.code)
        if (response.ok && code === 0 && body?.data) return body.data
        const error = classify(response, body)
        if (error.kind === 'rejected') {
            if (token?.value === current) token = null
            // A cached token can expire early: retry once, but not when it was just minted.
            if (!retried && !fresh) return get(path, options, true)
        }
        throw error
    }

    return {
        async roles() {
            const data = await get('/api/v1/game/player/binding')
            const apps = Array.isArray(data.list) ? data.list : []
            const roles = apps.filter(app => app?.appCode === 'arknights')
                .flatMap(app => Array.isArray(app.bindingList) ? app.bindingList : [])
                .filter(role => /^\d{1,24}$/.test(String(role?.uid)))
                .map(role => ({
                    uid: String(role.uid),
                    name: String(role.nickName ?? role.nickname ?? ''),
                    channel: String(role.channelName ?? ''),
                    primary: Boolean(role.isDefault)
                }))
            const unique = new Map()
            for (const role of roles.sort((a, b) => Number(b.primary) - Number(a.primary))) {
                if (!unique.has(role.uid)) unique.set(role.uid, role)
            }
            return [...unique.values()]
        },

        /** Season metadata; without seasonId Skland answers for the current season. */
        resource(uid, seasonId = '', versionId = '') {
            const params = {}
            if (seasonId) params.seasonId = seasonId
            if (versionId) params.versionId = versionId
            return get('/api/v1/game/garrison/guide/resource', { uid, params })
        },

        async history(uid, seasonId) {
            const data = await get('/api/v1/game/garrison/guide/history-log', { uid, params: { seasonId } })
            if (!Array.isArray(data.records)) throw new SklandError('server', 'records missing')
            // The query already names the season; drop only records that name another one.
            return data.records.filter(record => record && typeof record === 'object' &&
                (record.activityId == null || record.activityId === '' || String(record.activityId) === seasonId))
        },

        /**
         * The Skland account id that the Integrated Strategies endpoint takes as
         * targetUserId. One lookup per client; /user/me is asked only when /user/teenager
         * answers without an id or with a server error.
         */
        async userId() {
            if (skUserId) return skUserId
            let id = ''
            try {
                id = skUserIdFrom(await get('/api/v1/user/teenager'))
            } catch (error) {
                if (!(error instanceof SklandError) || error.kind !== 'server') throw error
            }
            if (!id) id = skUserIdFrom(await get('/api/v1/user/me'))
            if (!id) throw new SklandError('server', 'userId missing')
            skUserId = id
            return id
        },

        /** One Integrated Strategies theme of a role: runs, career and the theme list. */
        rogue(uid, userId, topicId) {
            if (typeof topicId !== 'string' || typeof userId !== 'string' || !ROGUE_TOPIC.test(topicId) || !SKLAND_USER_ID.test(userId)) {
                return Promise.reject(new SklandError('server', 'bad rogue query'))
            }
            return get('/api/v1/game/arknights/rogue', { uid, params: { uid, targetUserId: userId, topicId } })
        }
    }
}
