// A sliding selection pill behind a row of buttons: one surface that moves to the
// selected button ([aria-pressed="true"] or [aria-selected="true"]). Positions are
// measured, so buttons may differ in width or wrap onto several lines. Sizes are set
// through the CSSOM, which the CSP allows (it forbids style attributes in markup).

const lastBox = new Map() // name → the pill's last box, so a re-rendered row slides on
const places = new WeakMap() // track → its place(animate) function, called on a real resize
const tracks = new Map() // name → the track now showing it
const resized = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entries => { for (const entry of entries) places.get(entry.target)?.() })
    : null

/**
 * Adds the pill to `track` (once) and places it. `name` ties re-rendered rows together,
 * so the pill slides from where the previous row had it. Returns place(animate) to call
 * after the selection changes.
 */
export function attachSlider(track, name) {
    let pill = track.querySelector(':scope > .slider-pill')
    if (!pill) {
        pill = document.createElement('span')
        pill.className = 'slider-pill'
        pill.setAttribute('aria-hidden', 'true')
        track.prepend(pill)
    }
    const set = (box, animate) => {
        pill.classList.toggle('still', !animate)
        pill.style.setProperty('--pill-x', `${box.x}px`)
        pill.style.setProperty('--pill-y', `${box.y}px`)
        pill.style.setProperty('--pill-w', `${box.w}px`)
        pill.style.setProperty('--pill-h', `${box.h}px`)
    }
    const place = animate => {
        const selected = track.querySelector(':scope > [aria-pressed="true"], :scope > [aria-selected="true"]')
        // Hidden (a closed menu): measured again once it is shown and resizes.
        if (!selected || !selected.offsetWidth) return
        const box = { x: selected.offsetLeft, y: selected.offsetTop, w: selected.offsetWidth, h: selected.offsetHeight }
        pill.hidden = false
        set(box, animate)
        lastBox.set(name, box)
    }
    // Every newly observed element gets one notification at once; only a change of size
    // (a menu shown, a row rewrapped) re-places the pill, or that first one would stop
    // the slide below.
    let size = `${track.offsetWidth}x${track.offsetHeight}`
    places.set(track, () => {
        const now = `${track.offsetWidth}x${track.offsetHeight}`
        if (now !== size) { size = now; place(false) }
    })
    const before = tracks.get(name)
    if (before && before !== track) resized?.unobserve(before)
    tracks.set(name, track)
    resized?.observe(track)
    const previous = lastBox.get(name)
    if (previous) {
        set(previous, false)
        requestAnimationFrame(() => requestAnimationFrame(() => { if (track.isConnected) place(true) }))
    } else {
        pill.hidden = true
        place(false)
    }
    return place
}
