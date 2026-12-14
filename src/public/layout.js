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
    const update = () => {
        const h = Math.round(view.height)
        const t = Math.max(0, Math.round(view.offsetTop))
        if (h !== height) style.setProperty('--vv-h', `${(height = h)}px`)
        if (t !== top) style.setProperty('--vv-top', `${(top = t)}px`)
    }
    update()
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
    // When the keyboard opens the menu shrinks to the visible area; keep the field being
    // typed in visible inside it rather than leaving it below the menu's scroll edge.
    view.addEventListener('resize', () => {
        const field = document.activeElement
        if (field?.closest?.('.menu')) requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest' }))
    })
}
