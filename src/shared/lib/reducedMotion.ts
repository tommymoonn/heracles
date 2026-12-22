export function prefersReducedMotion() {
  try {
    return (
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
      false
    )
  } catch {
    return false
  }
}
