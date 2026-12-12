// Which "open the console" instruction to show, and the console command itself.

export const PLATFORMS = ['chromiumWin', 'chromiumMac', 'firefoxWin', 'firefoxMac', 'safari', 'mobile']

export function detectPlatform({ userAgent = '', maxTouchPoints = 0 } = {}) {
    const ua = String(userAgent)
    const isMac = /Macintosh|Mac OS X/.test(ua)
    // iPadOS Safari reports a Mac user agent; touch points give it away.
    if (/Android|iPhone|iPad|iPod|Mobile/.test(ua) || (isMac && maxTouchPoints > 1)) return 'mobile'
    if (/Firefox\//.test(ua)) return isMac ? 'firefoxMac' : 'firefoxWin'
    if (/Chrome\/|Chromium\/|Edg\//.test(ua)) return isMac ? 'chromiumMac' : 'chromiumWin'
    if (isMac && /Safari\//.test(ua)) return 'safari'
    return isMac ? 'chromiumMac' : 'chromiumWin'
}

/** Browser and OS names for the "detected" line; brand names, not translated. */
export function platformNames(platform) {
    return {
        chromiumWin: { browser: 'Chrome / Edge', os: 'Windows / Linux' },
        chromiumMac: { browser: 'Chrome / Edge', os: 'macOS' },
        firefoxWin: { browser: 'Firefox', os: 'Windows / Linux' },
        firefoxMac: { browser: 'Firefox', os: 'macOS' },
        safari: { browser: 'Safari', os: 'macOS' },
        mobile: { browser: '—', os: 'iOS / Android' }
    }[platform] ?? { browser: '?', os: '?' }
}

// JSON.stringify leaves U+2028/2029 raw; escape them so the line stays one line.
const literal = text => JSON.stringify(String(text)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

/**
 * The one-liner the player runs in skland.com's console. It reads one localStorage
 * key, copies it with the console's copy() helper and prints a message. The messages
 * are inserted as JSON string literals, so quotes in a translation cannot break out.
 */
export function buildSnippet(okMessage, missingMessage) {
    return `(c=>c?(copy(c),console.log(${literal(okMessage)})):console.warn(${literal(missingMessage)}))(localStorage.getItem('SK_OAUTH_CRED_KEY'))`
}
