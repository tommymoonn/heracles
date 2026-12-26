const ROUTES = ['/timer', '/records', '/settings'] as const

export type Route = (typeof ROUTES)[number]

interface Entry {
  route: Route
  /** What navigate() left with this history entry. It survives a refresh. */
  state: unknown
}

/** The history entry the browser is on. Unknown addresses become the Timer. */
function readEntry(): Entry {
  const path = location.hash.slice(1).split('?')[0]
  const route = ROUTES.find((candidate) => candidate === path)
  if (!route) {
    history.replaceState(null, '', '#/timer')
    return { route: '/timer', state: null }
  }
  // `usr` is where every version so far has kept it, open tabs included.
  return { route, state: history.state?.usr ?? null }
}

/** Hash routes, so that any static host will do. */
class Router {
  #entry = $state.raw(readEntry())

  constructor() {
    // Back, forward, and an edited address.
    addEventListener('popstate', () => {
      this.#entry = readEntry()
    })
  }

  get route() {
    return this.#entry.route
  }

  get state() {
    return this.#entry.state
  }

  navigate(route: Route, state: unknown = null, { replace = false } = {}) {
    const method = replace ? 'replaceState' : 'pushState'
    history[method]({ usr: state }, '', `#${route}`)
    this.#entry = { route, state }
  }
}

export const router = new Router()
