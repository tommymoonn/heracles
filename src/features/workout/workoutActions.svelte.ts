import { preferences } from '../settings/preferences.svelte'
import type { WorkoutEvent } from './model/workoutState'
import { sessionOf } from './model/workoutTiming'
import type { WorkoutRuntime } from './runtime/workoutRuntime.svelte'

/** What the user is asked about first. */
export type RiskyAction =
  | Readonly<{ kind: 'discard' }>
  | Readonly<{ kind: 'undo'; setId: string; setNumber: number }>

/** The user's actions on a workout, one at a time, and how the last one went. */
export class WorkoutActions {
  readonly #runtime: WorkoutRuntime

  pending = $state(false)
  error = $state<string | null>(null)
  /** Waiting for the user to confirm. */
  confirming = $state.raw<RiskyAction | null>(null)

  constructor(runtime: WorkoutRuntime) {
    this.#runtime = runtime
  }

  /** The new state, or null when nothing was written. */
  async send(
    event: WorkoutEvent,
    failureMessage = 'Unable to update workout. Try again.',
  ) {
    if (this.pending) return null
    this.pending = true
    this.error = null
    try {
      return await this.#runtime.dispatch(event)
    } catch {
      this.error = failureMessage
      return null
    } finally {
      this.pending = false
    }
  }

  /**
   * Asks first. Undoing a set can go without, if the user prefers; a workout
   * that is discarded cannot be brought back. Resolves to whether it is done.
   */
  async request(action: RiskyAction) {
    if (
      action.kind === 'undo' &&
      !preferences.settings.confirmLowRiskDestructiveActions
    ) {
      return this.#perform(action)
    }
    this.error = null
    this.confirming = action
    return false
  }

  async confirm() {
    const done =
      this.confirming !== null && (await this.#perform(this.confirming))
    if (done) this.confirming = null
    return done
  }

  cancel() {
    this.error = null
    this.confirming = null
  }

  async #perform(action: RiskyAction) {
    if (action.kind === 'discard') {
      const state = await this.send(
        { type: 'workoutDiscarded' },
        'Unable to discard workout. Your workout is still available.',
      )
      return state?.status === 'idle'
    }

    const failureMessage =
      'Unable to undo set completion. Your set is still in the log. Try again.'
    const state = await this.send(
      { type: 'setCompletionUndone', setId: action.setId, atMs: Date.now() },
      failureMessage,
    )
    if (!state) return false
    if (sessionOf(state)?.sets.some(({ id }) => id === action.setId)) {
      this.error = failureMessage
      return false
    }
    return true
  }
}
