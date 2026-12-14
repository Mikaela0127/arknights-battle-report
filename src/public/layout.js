// Layout figures CSS cannot read by itself, kept as custom properties on <html> for the
// menus in styles.css. Shared by both sites.
//   --header-h  the top bar's height: it wraps to two rows on narrow screens and tablets,
//               and menus open just below it.
//   --vv-h      the visible height (the visual viewport). On iPad and iPhone Safari, 100vh
//               is the height with the browser bars hidden and ignores the on-screen
//               keyboard, so a menu sized by it runs off the bottom of the screen.
//   --vv-top    how far the visible area is panned down, e.g. when the keyboard opens.
export function trackLayout(header = document.querySelector('.top')) {
    const style = document.documentElement.style
    if (header) {
        new ResizeObserver(() => style.setProperty('--header-h', `${header.offsetHeight}px`)).observe(header)
    }
    const view = globalThis.visualViewport
    if (!view) return // the CSS falls back to --vv-fallback (100dvh, else 100vh)
    let height = -1
    let top = -1
    let frame = 0
    const update = () => {
        const h = Math.round(view.height)
        const t = Math.max(0, Math.round(view.offsetTop))
        const shrank = height > 0 && h < height
        if (h !== height) style.setProperty('--vv-h', `${(height = h)}px`)
        if (t !== top) style.setProperty('--vv-top', `${(top = t)}px`)
        if (shrank) keepFieldInView()
    }
    // When the keyboard opens the menu shrinks to the visible area; scroll the menu itself
    // (never the page or the viewport) so the field being typed in stays inside it.
    const keepFieldInView = () => {
        const field = document.activeElement
        const menu = field?.closest?.('.menu')
        if (!menu) return
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
            if (document.activeElement !== field) return
            const f = field.getBoundingClientRect()
            const m = menu.getBoundingClientRect()
            if (f.top < m.top) menu.scrollTop -= m.top - f.top + 8
            else if (f.bottom > m.bottom) menu.scrollTop += f.bottom - m.bottom + 8
        })
    }
    update()
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
}
