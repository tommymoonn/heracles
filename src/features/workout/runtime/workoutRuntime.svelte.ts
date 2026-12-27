import {
  clearActiveWorkout,
  loadActiveWorkout,
  saveActiveWorkout,
  saveCompletedWorkout,
} from '../../../storage/workoutStorage'
import {
  initialWorkoutState,
  recoverWorkout,
  transitionWorkout,
  type CompletedWorkoutState,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import { RestAlertService, type RestAlertOptions } from '../services/restAlert'

interface WorkoutRuntimeOptions {
  restAlert: RestAlertOptions
  onsaved: (session: CompletedWorkoutState) => void
}

/** The workout as the interface sees it: its state, its clock, its alert. */
export class WorkoutRuntime {
  readonly #onsaved: (session: CompletedWorkoutState) => void
  readonly #alert = new RestAlertService()
  #restAlert: RestAlertOptions
  #restTarget: ReturnType<typeof setTimeout> | undefined
  /** Events are applied one at a time. This is the last one's turn. */
  #lastTurn: Promise<unknown> = Promise.resolve()
  #disposed = false

  #state: WorkoutState = $state.raw(initialWorkoutState)
  /** Whether an alert is sounding over and over until someone stops it. */
  #alertRepeating = $state(false)

  constructor(
    state: WorkoutState,
    { restAlert, onsaved }: WorkoutRuntimeOptions,
  ) {
    this.#state = state
    this.#restAlert = restAlert
    this.#onsaved = onsaved
    this.#sync()
  }

  get state() {
    return this.#state
  }

  get alertRepeating() {
    return this.#alertRepeating
  }

  dispatch(event: WorkoutEvent) {
    const turn = this.#lastTurn.then(() => this.#apply(event))
    this.#lastTurn = turn.catch(() => {})
    return turn
  }

  /** Written first: what is on screen is never ahead of what is kept. */
  async #apply(event: WorkoutEvent) {
    if (this.#disposed) throw new Error('The workout is closed')
    const previous = this.#state
    const next = transitionWorkout(previous, event)
    if (next === previous) return next

    if (next.status === 'completed') await saveCompletedWorkout(next)
    else if (next.status !== 'idle') await saveActiveWorkout(next)
    else if (previous.status !== 'completed') await clearActiveWorkout()

    this.#state = next
    if (!this.#disposed) this.#sync()
    if (next.status === 'completed') this.#onsaved(next)
    return next
  }

  /** Browsers only allow sound that a press has asked for. */
  primeRestAlert() {
    this.#alert.prime()
  }

  stopRestAlert() {
    const setId = this.#restedSetId()
    if (setId) this.#alert.stopManually(setId)
    this.#syncRestAlert()
  }

  updateRestAlert(options: RestAlertOptions) {
    this.#restAlert = options
    this.#syncRestAlert()
  }

  /** Resolves once nothing writes any more. */
  async dispose() {
    this.#disposed = true
    clearTimeout(this.#restTarget)
    this.#alert.dispose()
    await this.#lastTurn
  }

  #sync() {
    this.#scheduleRestTarget()
    this.#syncRestAlert()
  }

  #scheduleRestTarget() {
    clearTimeout(this.#restTarget)
    if (this.#state.status !== 'resting') return

    const { startedAtMs, targetDurationMs } = this.#state.rest
    const atMs = startedAtMs + targetDurationMs
    this.#restTarget = setTimeout(
      () => {
        this.dispatch({ type: 'restTargetReached', atMs }).catch(() => {
          // Not written: the next event carries the workout on from here.
        })
      },
      Math.max(0, atMs - Date.now()),
    )
  }

  /** The set whose rest is over, while the next one has not been done. */
  #restedSetId() {
    return this.#state.status === 'resting-overtime'
      ? this.#state.session.sets.at(-1)?.id
      : undefined
  }

  #syncRestAlert() {
    const setId = this.#restedSetId()
    if (setId) this.#alert.activate(setId, this.#restAlert)
    else this.#alert.stop()
    this.#alertRepeating = this.#alert.isRepeating
  }
}

export async function openWorkoutRuntime(options: WorkoutRuntimeOptions) {
  const stored = await loadActiveWorkout()
  if (!stored) return new WorkoutRuntime(initialWorkoutState, options)

  const workout = recoverWorkout(stored, Date.now())
  if (workout !== stored) await saveActiveWorkout(workout)
  return new WorkoutRuntime(workout, options)
}
