// Entry animation of the Integrated Strategies site: a run map rises in 3D, its nodes
// light up one route to the boss, the title locks on, then the view opens onto the page.
// Same rules as the 衛戍 page's intro.js: once per tab session on load, again as the
// transition after a theme switch (app.js dispatches REPLAY_EVENT on document), never
// under reduced motion, and any key or press skips it. Loaded as a classic script in
// <head> so the first decision is made before the first paint; a CSS fail-safe hides
// the overlay even if this script stops early.
(() => {
    const KEY = 'abr.rogue.intro'
    const REPLAY_EVENT = 'abr:replay-intro'
    const HOLD_MS = 2900
    const LEAVE_MS = 750
    const SAFETY_MS = 7500

    // The map, in tile units on a 10 × 6 plane: columns are the zones of a run.
    const NODES = [
        [0.8, 3, 'start'],
        [3, 1.6], [3, 4.4],
        [5, 0.9], [5, 3], [5, 5.1],
        [7, 1.9], [7, 4.1],
        [9.2, 3, 'boss']
    ]
    const LINKS = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [4, 7], [5, 7], [6, 8], [7, 8]]
    // The route the run takes; its nodes and links light up in this order.
    const ROUTE = [0, 2, 4, 6, 8]
    const STEP_MS = 230
    const ROUTE_START_MS = 900

    const root = document.documentElement
    const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const remember = () => { try { sessionStorage.setItem(KEY, '1') } catch { /* ignore */ } }
    const release = () => { delete root.dataset.intro }

    function buildMap(map) {
        const fragment = document.createDocumentFragment()
        const onRoute = (a, b) => {
            const i = ROUTE.indexOf(a)
            return i >= 0 && ROUTE[i + 1] === b
        }
        for (const [a, b] of LINKS) {
            const [x1, y1] = NODES[a]
            const [x2, y2] = NODES[b]
            const link = document.createElement('i')
            link.className = 'route-link'
            link.style.setProperty('--x', x1)
            link.style.setProperty('--y', y1)
            link.style.setProperty('--len', Math.hypot(x2 - x1, y2 - y1).toFixed(3))
            link.style.setProperty('--ang', `${(Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI).toFixed(2)}deg`)
            if (onRoute(a, b)) {
                link.classList.add('lit')
                link.style.setProperty('--d', `${ROUTE_START_MS + ROUTE.indexOf(a) * STEP_MS + 80}ms`)
            } else {
                link.style.setProperty('--d', `${200 + x1 * 40}ms`)
            }
            fragment.append(link)
        }
        NODES.forEach(([x, y, kind], index) => {
            const node = document.createElement('i')
            node.className = 'route-node' + (kind ? ` ${kind}` : '')
            node.style.setProperty('--x', x)
            node.style.setProperty('--y', y)
            const step = ROUTE.indexOf(index)
            if (step >= 0) {
                node.classList.add('lit')
                node.style.setProperty('--d', `${ROUTE_START_MS + step * STEP_MS}ms`)
            } else {
                node.style.setProperty('--d', `${150 + x * 45}ms`)
            }
            fragment.append(node)
        })
        map.replaceChildren(fragment)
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
        const map = overlay?.querySelector('.route-map')
        if (!map) { release(); return }
        release()
        overlay.classList.remove('run', 'leave')
        clearTimeout(revealTimer)
        root.classList.remove('intro-reveal')
        buildMap(map)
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
            map.replaceChildren()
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
    // Set before the first paint, so the page never flashes before the overlay.
    root.dataset.intro = 'play'
    whenReady(safePlay)
})()
