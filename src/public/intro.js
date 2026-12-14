// Entry animation: a tactical board assembles in 3D, the title locks on, then the
// view opens onto the page. It plays once per tab session and never when the
// visitor prefers reduced motion. Loaded as a classic script in <head> so the
// decision is made before the first paint; a CSS fail-safe hides the overlay even
// if this script stops early.
(() => {
    const KEY = 'abr.intro'
    const SIZE = 8
    const HOLD_MS = 2900
    const LEAVE_MS = 750

    let seen = false
    try { seen = sessionStorage.getItem(KEY) === '1' } catch { /* storage blocked: play */ }
    // A tab opened in the background would hold the scroll lock unseen: skip there too.
    if (seen || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const root = document.documentElement
    root.dataset.intro = 'play'

    const remember = () => { try { sessionStorage.setItem(KEY, '1') } catch { /* ignore */ } }
    const release = () => { delete root.dataset.intro }
    // Whatever happens below, the page is never left locked.
    setTimeout(() => { if (root.dataset.intro === 'play') { document.getElementById('intro')?.remove(); release() } }, 7500)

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
        board.append(fragment)
    }

    function start() {
        const overlay = document.getElementById('intro')
        const board = overlay?.querySelector('.intro-board')
        if (!board) { overlay?.remove(); release(); return }
        buildBoard(board)

        let leaving = false
        let holdTimer = 0
        const finish = () => {
            overlay.remove()
            release()
        }
        const leave = () => {
            if (leaving) return
            leaving = true
            clearTimeout(holdTimer)
            remember()
            overlay.classList.add('leave')
            // The page rises into place as the view opens.
            root.classList.add('intro-reveal')
            setTimeout(() => root.classList.remove('intro-reveal'), LEAVE_MS + 1200)
            setTimeout(finish, LEAVE_MS)
        }
        // Any press skips: the page behind is already usable.
        overlay.addEventListener('pointerdown', leave)
        addEventListener('keydown', leave, { once: true })

        // Two frames, so the starting pose is painted before the transitions run.
        requestAnimationFrame(() => requestAnimationFrame(() => {
            if (!overlay.isConnected) return // already removed by the safety timer
            overlay.classList.add('run')
            holdTimer = setTimeout(leave, HOLD_MS)
        }))
    }

    const safeStart = () => {
        try { start() } catch { document.getElementById('intro')?.remove(); release() }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safeStart, { once: true })
    else safeStart()
})()
