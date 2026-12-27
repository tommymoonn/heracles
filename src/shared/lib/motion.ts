/** As --ease-out and --ease-drawer in app.css. */
export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
export const EASE_DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)'

export function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}
