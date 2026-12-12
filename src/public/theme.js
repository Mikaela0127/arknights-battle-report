// Sets the colour theme before the page paints, so a saved dark theme does not flash
// light. Themes are named, so more skins can be added later in styles.css.
(() => {
    let theme = null
    try { theme = localStorage.getItem('abr.theme') } catch { /* storage blocked */ }
    if (!['light', 'dark'].includes(theme)) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
})()
