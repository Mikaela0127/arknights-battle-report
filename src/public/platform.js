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

/**
 * The one-liner for the official-site method, run in the console of an
 * ak.hypergryph.com tab where the player is logged in. Hypergryph's passport answers
 * that site, so the snippet can do what this page cannot: read the account token,
 * trade it for a Skland authorisation code, and that code for a Cred. Only the Cred is
 * copied; the token never leaves that tab. `copy` is captured before the first await,
 * while the console's helper is certainly in scope.
 */
export function buildTokenSnippet(okMessage, loginMessage, failedMessage) {
    const [ok, login, failed] = [okMessage, loginMessage, failedMessage].map(literal)
    // void: the console then shows undefined instead of a pending Promise while it runs.
    return `void (async(cp,j=r=>r.json(),p=(u,b,h)=>fetch(u,{method:'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(b)}).then(j))=>{try{` +
        `const t=(await fetch('https://web-api.hypergryph.com/account/info/hg',{credentials:'include'}).then(j))?.data?.content;` +
        `if(typeof t!=='string'||!t)return console.warn(${login});` +
        `const c=(await p('https://as.hypergryph.com/user/oauth2/v2/grant',{appCode:'4ca99fa6b56cc2ba',token:t,type:0}))?.data?.code;` +
        `const d=c&&(await p('https://zonai.skland.com/web/v1/user/auth/generate_cred_by_code',{kind:1,code:c},{platform:'3',timestamp:String(Date.now()/1e3|0),vName:'1.0.0'}))?.data?.cred;` +
        `typeof d==='string'&&d?(cp(d),console.log(${ok})):console.warn(${failed})` +
        `}catch{console.warn(${failed})}})(copy)`
}
