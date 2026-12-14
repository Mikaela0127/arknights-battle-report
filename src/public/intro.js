// Entry animation: a tactical board assembles in 3D, the title locks on, then the
// view opens onto the page. It plays once per tab session on load, and again as the
// transition after a theme switch (app.js dispatches REPLAY_EVENT on document). It
// never plays when the visitor prefers reduced motion. Loaded as a classic script in
// <head> so the first decision is made before the first paint; a CSS fail-safe hides
// the overlay even if this script stops early.
(() => {
    const KEY = 'abr.intro'
    const REPLAY_EVENT = 'abr:replay-intro'
    const SIZE = 8
    const HOLD_MS = 2900
    const LEAVE_MS = 750
    const SAFETY_MS = 7500

    const root = document.documentElement
    const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const remember = () => { try { sessionStorage.setItem(KEY, '1') } catch { /* ignore */ } }
    const release = () => { delete root.dataset.intro }

    function buildBoard(board) {
        const centre = (SIZE - 1) / 2
        // Deployment markers: a fixed, symmetric pattern so every visit looks composed.
        const lit = new Set(['2,2', '5,5', '2,5', '5,2', '3,4', '4,3', '0,7', '7,0'])
        const fragment = document.createDocumentFragment()
        for (let row = 0; row < SIZE; row++) {
            for (let col = 0; col < SIZE; col++) {
                const tile = document.createElement('i')
                const distance = Math.hypot(row - centre, col - centre)
                tile.style.setProperty('--d', `${Math.round(distance * 70)}ms`)
                if ((row + col) % 2) tile.classList.add('alt')
                if (lit.has(`${row},${col}`)) {
                    tile.classList.add('lit')
                    tile.style.setProperty('--h', `${18 + ((row * 7 + col * 3) % 4) * 9}px`)
                }
                fragment.append(tile)
            }
        }
        board.replaceChildren(fragment)
    }

    // The run in progress, so a new play() can end it first.
    let stopCurrent = null
    // Removes the page's rise-in class; shared, so an older run cannot cut a newer one short.
    let revealTimer = 0

    // Resets the overlay to its starting pose (hidden) instead of removing it, so it
    // can play again. Whatever happens, the page is never left locked.
    function play() {
        stopCurrent?.()
        const overlay = document.getElementById('intro')
        const board = overlay?.querySelector('.intro-board')
        if (!board) { release(); return }
        release()
        overlay.classList.remove('run', 'leave')
        clearTimeout(revealTimer)
        root.classList.remove('intro-reveal')
        buildBoard(board)
        // Restyle once without the attribute, so the CSS fail-safe timer restarts too.
        void overlay.offsetWidth
        root.dataset.intro = 'play'

        const listeners = new AbortController()
        const timers = []
        const later = (fn, ms) => timers.push(setTimeout(fn, ms))
        let leaving = false
        const stop = () => {
            listeners.abort()
            timers.forEach(clearTimeout)
            overlay.classList.remove('run', 'leave')
            board.replaceChildren()
            release()
            if (stopCurrent === stop) stopCurrent = null
        }
        stopCurrent = stop
        const leave = () => {
            if (leaving) return
            leaving = true
            remember()
            overlay.classList.add('leave')
            // The page rises into place as the view opens.
            root.classList.add('intro-reveal')
            clearTimeout(revealTimer)
            revealTimer = setTimeout(() => root.classList.remove('intro-reveal'), LEAVE_MS + 1200)
            later(stop, LEAVE_MS)
        }
        // A key that skips must not also press the focused control: after a theme switch
        // focus is still on the theme button, and Enter or Space would switch back.
        const skipByKey = event => {
            if (event.key === 'Enter' || event.key === ' ') event.preventDefault()
            // Space presses a button on keyup.
            // The guard stays until Space itself comes up, whatever other key is released first.
            if (event.key === ' ' && !event.repeat) {
                // Leaving the window drops the keyup, so the guard goes with the focus too.
                const done = () => {
                    removeEventListener('keyup', guard, true)
                    removeEventListener('blur', done)
                }
                const guard = up => {
                    if (up.key !== ' ') return
                    up.preventDefault()
                    done()
                }
                addEventListener('keyup', guard, true)
                addEventListener('blur', done)
            }
            leave()
        }
        later(stop, SAFETY_MS)
        // Any press skips: the page behind is already usable.
        overlay.addEventListener('pointerdown', leave, { signal: listeners.signal })
        addEventListener('keydown', skipByKey, { signal: listeners.signal })

        // Two frames, so the starting pose is painted before the transitions run.
        requestAnimationFrame(() => requestAnimationFrame(() => {
            if (stopCurrent !== stop || leaving) return
            overlay.classList.add('run')
            later(leave, HOLD_MS)
        }))
    }

    const safePlay = () => {
        try { play() } catch { stopCurrent?.(); release() }
    }
    const whenReady = fn => {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true })
        else fn()
    }

    document.addEventListener(REPLAY_EVENT, () => { if (!reducedMotion()) whenReady(safePlay) })

    let seen = false
    try { seen = sessionStorage.getItem(KEY) === '1' } catch { /* storage blocked: play */ }
    // A tab opened in the background would hold the scroll lock unseen: skip there too.
    if (seen || document.hidden || reducedMotion()) return
    // Set before the first paint, so the page never flashes before the overlay. If the
    // document is slow to parse, the scroll lock still lifts when the fail-safe fires,
    // and the intro is then skipped.
    root.dataset.intro = 'play'
    const early = setTimeout(release, SAFETY_MS)
    whenReady(() => {
        clearTimeout(early)
        if (root.dataset.intro === 'play') safePlay()
    })
})()
