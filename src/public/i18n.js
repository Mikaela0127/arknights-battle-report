import { STRINGS } from './strings.js'

export const LANGUAGES = [
    { code: 'zh-Hans', name: '简体中文' },
    { code: 'zh-Hant', name: '繁體中文' },
    { code: 'en', name: 'English' },
    { code: 'ja', name: '日本語' }
]
const CODES = new Set(LANGUAGES.map(language => language.code))
export const STORAGE_KEY = 'abr.language'

/** First supported language in the browser's preference list; English otherwise. */
export function detectLanguage(preferred = []) {
    for (const raw of preferred) {
        const tag = String(raw).toLowerCase()
        if (tag === 'zh' || tag.startsWith('zh-')) {
            // An explicit script subtag wins over the region (zh-Hans-HK is Simplified).
            if (/-hans(-|$)/.test(tag)) return 'zh-Hans'
            return /-hant(-|$)|-(tw|hk|mo)(-|$)/.test(tag) ? 'zh-Hant' : 'zh-Hans'
        }
        if (tag === 'ja' || tag.startsWith('ja-')) return 'ja'
        if (tag === 'en' || tag.startsWith('en-')) return 'en'
    }
    return 'en'
}

export function initialLanguage(storage, navigatorLike) {
    let saved = null
    try { saved = storage?.getItem(STORAGE_KEY) } catch { /* storage blocked */ }
    if (CODES.has(saved)) return saved
    const list = navigatorLike?.languages?.length ? navigatorLike.languages : [navigatorLike?.language ?? '']
    return detectLanguage(list)
}

export function saveLanguage(storage, code) {
    if (!CODES.has(code)) return
    try { storage?.setItem(STORAGE_KEY, code) } catch { /* storage blocked: choice lasts this visit */ }
}

/** Look up a key; fall back to English, then to the key itself. Fill {name} placeholders. */
export function translate(language, key, params = {}) {
    const text = STRINGS[language]?.[key] ?? STRINGS.en?.[key] ?? key
    return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(params, name) ? String(params[name]) : match)
}
