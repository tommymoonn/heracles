import {
  openWorkoutPersistenceController,
  type WorkoutPersistenceController,
} from '../controller/workoutPersistenceController'
import { type WorkoutEvent, type WorkoutState } from '../model/workoutState'
import {
  RestAlertService,
  type RestAlertOptions,
  type RestAlertServiceContract,
} from '../services/restAlertService'

export type WorkoutRuntimeController = Pick<
  WorkoutPersistenceController,
  'getState' | 'dispatch' | 'dispose'
>

export type RestTargetScheduler = Readonly<{
  schedule: (callback: () => void, delayMs: number) => unknown
  cancel: (handle: unknown) => void
}>

export type WorkoutRuntimeContract = Readonly<{
  getState: () => WorkoutState
  dispatch: (event: WorkoutEvent) => Promise<WorkoutState>
  subscribe: (listener: (state: WorkoutState) => void) => () => void
  primeRestAlert: () => void
  stopRestAlert: (setId: string) => void
  isRestAlertActive: () => boolean
  updateRestAlertSettings: (options: RestAlertOptions) => void
  dispose: () => Promise<void>
}>

export type WorkoutRuntimeOptions = Readonly<{
  now?: () => number
  targetScheduler?: RestTargetScheduler
  alertService?: RestAlertServiceContract
  restSoundEnabled?: boolean
  repeatRestAlertEnabled?: boolean
}>

export type OpenWorkoutRuntimeOptions = WorkoutRuntimeOptions &
  Readonly<{
    controllerFactory?: () => Promise<WorkoutRuntimeController>
  }>

const timeoutScheduler: RestTargetScheduler = {
  schedule: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  cancel: (handle) => {
    globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>)
  },
}

export class WorkoutRuntime implements WorkoutRuntimeContract {
  private state: WorkoutState
  private readonly listeners = new Set<(state: WorkoutState) => void>()
  private readonly now: () => number
  private readonly targetScheduler: RestTargetScheduler
  private readonly alertService: RestAlertServiceContract
  private restSoundEnabled: boolean
  private repeatRestAlertEnabled: boolean
  private targetHandle: unknown = null
  private activeAlertSetId: string | null = null
  private disposed = false
  private disposePromise: Promise<void> | null = null

  constructor(
    private readonly controller: WorkoutRuntimeController,
    options: WorkoutRuntimeOptions = {},
  ) {
    this.state = controller.getState()
    this.now = options.now ?? Date.now
    this.targetScheduler = options.targetScheduler ?? timeoutScheduler
    this.alertService = options.alertService ?? new RestAlertService()
    this.restSoundEnabled = options.restSoundEnabled ?? true
    this.repeatRestAlertEnabled = options.repeatRestAlertEnabled ?? false
    this.syncRuntimeLifecycle()
  }

  getState() {
    return this.state
  }

  subscribe(listener: (state: WorkoutState) => void) {
    if (this.disposed) {
      return () => undefined
    }

    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async dispatch(event: WorkoutEvent) {
    if (this.disposed) {
      throw new Error('Workout runtime is disposed')
    }

    const nextState = await this.controller.dispatch(event)
    if (this.disposed) {
      return this.state
    }

    if (nextState !== this.state) {
      this.state = nextState
      this.syncRuntimeLifecycle()
      this.notifyListeners()
    }

    return this.state
  }

  primeRestAlert() {
    if (!this.disposed) {
      this.alertService.prime()
    }
  }

  stopRestAlert(setId: string) {
    if (!this.disposed) {
      const wasActive = this.isRestAlertActive()
      this.alertService.stopManually(setId)
      if (wasActive !== this.isRestAlertActive()) this.notifyListeners()
    }
  }

  updateRestAlertSettings(options: RestAlertOptions) {
    if (this.disposed) {
      return
    }

    const wasActive = this.isRestAlertActive()
    this.restSoundEnabled = options.soundEnabled
    this.repeatRestAlertEnabled = options.repeatEnabled
    this.syncRestAlert()
    if (wasActive !== this.isRestAlertActive()) this.notifyListeners()
  }

  isRestAlertActive() {
    return (
      !this.disposed &&
      this.state.status === 'resting-overtime' &&
      this.activeAlertSetId !== null &&
      this.alertService.isRepeating(this.activeAlertSetId)
    )
  }

  private notifyListeners() {
    for (const listener of this.listeners) listener(this.state)
  }

  async dispose() {
    if (this.disposePromise) {
      return this.disposePromise
    }

    this.disposed = true
    this.cancelRestTarget()
    this.listeners.clear()
    this.activeAlertSetId = null
    this.alertService.dispose()
    this.disposePromise = this.controller.dispose()
    return this.disposePromise
  }

  private syncRuntimeLifecycle() {
    this.syncRestTarget()
    this.syncRestAlert()
  }

  private syncRestTarget() {
    this.cancelRestTarget()
    if (this.state.status !== 'resting') {
      return
    }

    const targetAtMs =
      this.state.rest.startedAtMs + this.state.rest.targetDurationMs
    const delayMs = Math.max(0, targetAtMs - this.now())
    this.targetHandle = this.targetScheduler.schedule(() => {
      this.targetHandle = null
      if (this.disposed) {
        return
      }

      void this.dispatch({ type: 'restTargetReached', atMs: targetAtMs }).catch(
        () => undefined,
      )
    }, delayMs)
  }

  private cancelRestTarget() {
    if (this.targetHandle === null) {
      return
    }
    this.targetScheduler.cancel(this.targetHandle)
    this.targetHandle = null
  }

  private syncRestAlert() {
    if (this.state.status !== 'resting-overtime') {
      this.suspendRestAlert()
      return
    }

    const setId =
      this.state.session.sets[this.state.session.sets.length - 1]?.id
    if (!setId) {
      this.suspendRestAlert()
      return
    }

    this.alertService.activate(setId, {
      soundEnabled: this.restSoundEnabled,
      repeatEnabled: this.repeatRestAlertEnabled,
    })
    this.activeAlertSetId = setId
  }

  private suspendRestAlert() {
    if (this.activeAlertSetId === null) {
      return
    }

    this.activeAlertSetId = null
    this.alertService.stop()
  }
}

export async function openWorkoutRuntime(
  options: OpenWorkoutRuntimeOptions = {},
): Promise<WorkoutRuntime> {
  const controller = options.controllerFactory
    ? await options.controllerFactory()
    : await openWorkoutPersistenceController(
        options.now ? { now: options.now } : {},
      )

  return new WorkoutRuntime(controller, options)
}
