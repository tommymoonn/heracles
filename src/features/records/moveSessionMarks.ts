import { prefersReducedMotion } from '../../shared/lib/reducedMotion'

let latest: object | null = null
let named: HTMLElement[] = []

function release() {
  for (const row of named) row.style.viewTransitionName = ''
  named = []
}

/**
 * Changes the page while a session's marks travel from where they are to
 * where the next page draws them. `update` resolves once that page is on
 * screen. Records rows and the saved session both carry the session's id
 * around its tally, which is how the two ends find each other.
 *
 * Only a pointer sets this off. Keyboard navigation is instant.
 */
export function moveSessionMarks(
  sessionId: string,
  update: () => Promise<void>,
) {
  if (
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion() ||
    document.querySelector(':focus-visible')
  ) {
    void update()
    return
  }

  // One group per row of twelve: a row keeps its proportions on every page,
  // while a whole tally may wrap differently.
  const claim = () => {
    release()
    named = [
      ...document.querySelectorAll<HTMLElement>(
        `[data-session-id="${CSS.escape(sessionId)}"] [data-tally-row]`,
      ),
    ]
    named.forEach((row, index) => {
      row.style.viewTransitionName = `session-marks-${index}`
    })
  }

  claim()
  const transition = document.startViewTransition(async () => {
    await update()
    claim()
  })
  latest = transition
  // Interrupted by the next one, or skipped by the browser: the page has
  // changed all the same.
  transition.ready.catch(() => {})
  void transition.finished
    .catch(() => {})
    .then(() => {
      // An interrupted move must not take the names from the one after it.
      if (latest === transition) release()
    })
}
