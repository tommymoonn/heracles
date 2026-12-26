import { moveSessionMarks } from '../features/records/moveSessionMarks'
import type {
  RecordsOrigin,
  RecordsReturn,
} from '../features/records/recordsOrigin'
import { router } from './router.svelte'

/*
 * What a history entry remembers beside its route. Entries outlive a refresh
 * and an update of the app, so they are read as untrusted and keep their shape.
 */
type PageState =
  | Readonly<{
      kind: 'saved-session'
      sessionId: string
      recordsOrigin: RecordsOrigin
    }>
  | Readonly<{ kind: 'records-return'; recordsReturnContext: RecordsReturn }>

/** Settings opens over a page and shows that page again when it closes. */
type SettingsState = Readonly<{
  kind: 'settings'
  backgroundPath: '/timer' | '/records'
  backgroundState: PageState | null
}>

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readOrigin(value: unknown): RecordsOrigin | null {
  if (!isObject(value)) return null
  const { representation, selectedDateKey } = value
  if (representation === 'list') return { representation }
  return representation === 'calendar' && typeof selectedDateKey === 'string'
    ? { representation, selectedDateKey }
    : null
}

function readPageState(value: unknown): PageState | null {
  if (!isObject(value)) return null

  if (value.kind === 'saved-session' && typeof value.sessionId === 'string') {
    const recordsOrigin = readOrigin(value.recordsOrigin)
    return (
      recordsOrigin && {
        kind: value.kind,
        sessionId: value.sessionId,
        recordsOrigin,
      }
    )
  }

  if (value.kind === 'records-return' && isObject(value.recordsReturnContext)) {
    const origin = readOrigin(value.recordsReturnContext)
    const { restoreFocusSessionId } = value.recordsReturnContext
    return origin && typeof restoreFocusSessionId === 'string'
      ? {
          kind: value.kind,
          recordsReturnContext: { ...origin, restoreFocusSessionId },
        }
      : null
  }

  return null
}

function readSettingsState(value: unknown): SettingsState {
  const { backgroundPath, backgroundState } = isObject(value) ? value : {}
  return {
    kind: 'settings',
    backgroundPath: backgroundPath === '/records' ? '/records' : '/timer',
    backgroundState: readPageState(backgroundState),
  }
}

/** Where the user is, and the ways to get anywhere else. */
class Navigation {
  readonly settingsOpen = $derived(router.route === '/settings')
  /** The page on screen, or behind Settings. */
  readonly #page = $derived.by(() => {
    if (router.route !== '/settings') {
      return { path: router.route, state: readPageState(router.state) }
    }
    const { backgroundPath, backgroundState } = readSettingsState(router.state)
    return { path: backgroundPath, state: backgroundState }
  })

  readonly recordsOpen = $derived(this.#page.path === '/records')
  readonly savedSession = $derived(
    this.recordsOpen && this.#page.state?.kind === 'saved-session'
      ? this.#page.state
      : null,
  )
  readonly recordsReturn = $derived(
    this.#page.state?.kind === 'records-return'
      ? this.#page.state.recordsReturnContext
      : null,
  )
  readonly destination = $derived(
    this.settingsOpen ? 'settings' : this.recordsOpen ? 'records' : 'timer',
  )

  /** Where the list was when a session was opened from it. */
  #recordsScroll: number | null = null

  openTimer() {
    router.navigate('/timer')
  }

  openRecords() {
    if (this.savedSession) {
      // The tab leads to the top of Records, not back to a place in it.
      this.#recordsScroll = null
      this.#returnToRecords({ replace: !this.settingsOpen })
    } else if (this.settingsOpen && this.recordsOpen) {
      router.navigate('/records', this.#page.state)
    } else if (!this.recordsOpen) {
      router.navigate('/records')
    }
  }

  openSettings() {
    if (this.settingsOpen) return
    router.navigate('/settings', {
      kind: 'settings',
      backgroundPath: this.#page.path,
      backgroundState: this.#page.state,
    } satisfies SettingsState)
  }

  openSession(sessionId: string, recordsOrigin: RecordsOrigin) {
    this.#recordsScroll = this.recordsOpen ? window.scrollY : null
    moveSessionMarks(sessionId, 'open', () =>
      router.navigate('/records', {
        kind: 'saved-session',
        sessionId,
        recordsOrigin,
      } satisfies PageState),
    )
  }

  closeSession() {
    if (!this.savedSession) return
    moveSessionMarks(this.savedSession.sessionId, 'back', () =>
      this.#returnToRecords({ replace: true }),
    )
  }

  /** The session is gone: there is nothing left to travel back. */
  leaveDeletedSession() {
    this.#returnToRecords({ replace: true })
  }

  /** The scroll position to return to. It is given once. */
  takeRecordsScroll() {
    const scroll = this.#recordsScroll
    this.#recordsScroll = null
    return scroll
  }

  #returnToRecords(options: { replace: boolean }) {
    if (!this.savedSession) return
    const { recordsOrigin, sessionId } = this.savedSession
    const state: PageState = {
      kind: 'records-return',
      recordsReturnContext: {
        ...recordsOrigin,
        restoreFocusSessionId: sessionId,
      },
    }
    router.navigate('/records', state, options)
  }
}

export const navigation = new Navigation()
