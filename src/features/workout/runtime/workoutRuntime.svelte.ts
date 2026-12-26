import {
  openWorkoutPersistenceController,
  type WorkoutPersistenceController,
} from '../controller/workoutPersistenceController'
import type {
  CompletedWorkoutState,
  WorkoutEvent,
  WorkoutState,
} from '../model/workoutState'
import { RestAlertService, type RestAlertOptions } from '../services/restAlert'

interface WorkoutRuntimeOptions {
  restAlert: RestAlertOptions
  onsaved: (session: CompletedWorkoutState) => void
}

/** The workout as the interface sees it: its state, its clock, its alert. */
export class WorkoutRuntime {
  readonly #controller: WorkoutPersistenceController
  readonly #onsaved: (session: CompletedWorkoutState) => void
  readonly #alert = new RestAlertService()
  #restAlert: RestAlertOptions
  #restTarget: ReturnType<typeof setTimeout> | undefined
  #disposing: Promise<void> | null = null

  #state: WorkoutState = $state.raw({ status: 'idle' })
  /** Whether an alert is sounding over and over until someone stops it. */
  #alertRepeating = $state(false)

  constructor(
    controller: WorkoutPersistenceController,
    { restAlert, onsaved }: WorkoutRuntimeOptions,
  ) {
    this.#controller = controller
    this.#restAlert = restAlert
    this.#onsaved = onsaved
    this.#state = controller.getState()
    this.#sync()
  }

  get state() {
    return this.#state
  }

  get alertRepeating() {
    return this.#alertRepeating
  }

  async dispatch(event: WorkoutEvent) {
    if (this.#disposing) throw new Error('Workout runtime is disposed')

    const next = await this.#controller.dispatch(event)
    if (!this.#disposing && next !== this.#state) {
      this.#state = next
      this.#sync()
      if (next.status === 'completed') this.#onsaved(next)
    }
    return this.#state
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
    if (this.#disposing) return
    this.#restAlert = options
    this.#syncRestAlert()
  }

  dispose() {
    this.#disposing ??= this.#stop()
    return this.#disposing
  }

  #stop() {
    clearTimeout(this.#restTarget)
    this.#alert.dispose()
    this.#alertRepeating = false
    return this.#controller.dispose()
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
  return new WorkoutRuntime(await openWorkoutPersistenceController(), options)
}
