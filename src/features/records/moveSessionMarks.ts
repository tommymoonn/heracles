import { flushSync } from 'svelte'
import { recolorAtOnce } from '../../shared/lib/recolorAtOnce'
import { prefersReducedMotion } from '../../shared/lib/reducedMotion'

let latest: object | null = null
let named: HTMLElement[] = []

function release() {
  for (const element of named) element.style.viewTransitionName = ''
  named = []
}

/**
 * Changes the page while a session travels between its row, or the saved
 * screen, and its own page: the clay it lies on grows or shrinks between the
 * two, and its marks move with it. `update` leads to the next page. Each end
 * carries the session's id, which is how they find each other; records.css says
 * how the parts move.
 *
 * Only a pointer sets this off. Keyboard navigation is instant.
 */
export function moveSessionMarks(
  sessionId: string,
  direction: 'open' | 'back',
  update: () => void,
) {
  // The next page has to be there, with its focus and its scroll position,
  // before its picture is taken. From the saved screen it also has other colors.
  const changePage = () => recolorAtOnce(() => flushSync(update))

  if (
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion() ||
    document.querySelector(':focus-visible')
  ) {
    changePage()
    return
  }

  const root = document.documentElement
  const claim = () => {
    release()
    const session = document.querySelector(
      `[data-session-id="${CSS.escape(sessionId)}"]`,
    )
    if (!session) return
    const name = (selector: string, names: (index: number) => string) =>
      session
        .querySelectorAll<HTMLElement>(selector)
        .forEach((element, index) => {
          element.style.viewTransitionName = names(index)
          named.push(element)
        })
    name('[data-session-ground]', () => 'session-ground')
    name('[data-session-content]', () => 'session-content')
    // One group per row of twelve: a row keeps its proportions on every page,
    // while a whole tally may wrap differently.
    name('[data-tally-row]', (index) => `session-marks-${index}`)
  }

  claim()
  root.dataset.sessionMove = direction
  const transition = document.startViewTransition(() => {
    changePage()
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
      if (latest !== transition) return
      release()
      delete root.dataset.sessionMove
    })
}
