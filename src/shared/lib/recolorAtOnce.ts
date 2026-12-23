/**
 * Makes a change that recolors the page, a theme or the clay, land everywhere
 * in one frame. Controls fade their colors on hover and press. Left on, they
 * would fade through this change too, showing the old colors on a page that
 * already has the new ones. Movement is not held (see app.css).
 */
export function recolorAtOnce(change: () => void) {
  const root = document.documentElement
  root.dataset.recoloring = ''
  change()
  // Reading the layout settles the new colors before the fades come back.
  void root.offsetWidth
  delete root.dataset.recoloring
}
