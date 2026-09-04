import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import {
  WorkoutStorage,
  type ActiveWorkoutState,
} from '../../../storage/workoutStorage'

export const ACTIVE_WORKOUT_SNAPSHOT_INTERVAL_MS = 30_000

export type WorkoutDurabilityStorage = Readonly<{
  loadActiveWorkout: () => Promise<ActiveWorkoutState | null>
  saveActiveWorkout: (state: ActiveWorkoutState) => Promise<void>
  clearActiveWorkout: () => Promise<void>
  saveCompletedSessionAndClearActiveWorkout: (
    state: CompletedWorkoutState,
  ) => Promise<void>
  close: () => void
}>

export type SnapshotScheduler = Readonly<{
  schedule: (callback: () => Promise<void>, intervalMs: number) => unknown
  cancel: (handle: unknown) => void
}>

type WorkoutPersistenceControllerOptions = Readonly<{
  now?: () => number
  scheduler?: SnapshotScheduler
}>

const defaultSnapshotScheduler: SnapshotScheduler = {
  schedule: (callback, intervalMs) =>
    globalThis.setInterval(() => {
      void callback()
    }, intervalMs),
  cancel: (handle) => {
    globalThis.clearInterval(
      handle as ReturnType<typeof globalThis.setInterval>,
    )
  },
}

function isActiveWorkoutState(
  state: WorkoutState,
): state is ActiveWorkoutState {
  return state.status !== 'idle' && state.status !== 'completed'
}

function recoverPaused(
  state: ActiveWorkoutState,
  recoveryAtMs: number,
): ActiveWorkoutState {
  if (state.status === 'paused') {
    return state
  }

  let liveState: WorkoutState = state
  if (state.status === 'finishing') {
    liveState = transitionWorkout(state, {
      type: 'finishCancelled',
      atMs: recoveryAtMs,
    })
  }

  const recovered = transitionWorkout(liveState, {
    type: 'workoutPaused',
    atMs: recoveryAtMs,
  })

  if (recovered.status !== 'paused') {
    throw new Error(
      'Unable to recover active workout as paused at the current clock time',
    )
  }

  return recovered
}

export class WorkoutPersistenceController {
  private state: WorkoutState = initialWorkoutState
  private initialized = false
  private disposed = false
  private snapshotHandle: unknown = null
  private lastSnapshotError: unknown = null
  private operationTail: Promise<void> = Promise.resolve()

  private readonly now: () => number
  private readonly scheduler: SnapshotScheduler

  constructor(
    private readonly storage: WorkoutDurabilityStorage,
    options: WorkoutPersistenceControllerOptions = {},
  ) {
    this.now = options.now ?? Date.now
    this.scheduler = options.scheduler ?? defaultSnapshotScheduler
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operationTail.then(operation, operation)
    this.operationTail = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  private requireReady() {
    if (!this.initialized) {
      throw new Error('Workout persistence controller is not initialized')
    }
    if (this.disposed) {
      throw new Error('Workout persistence controller is disposed')
    }
  }

  private startSafetySnapshots() {
    if (this.snapshotHandle !== null || this.disposed) {
      return
    }

    this.snapshotHandle = this.scheduler.schedule(async () => {
      try {
        await this.snapshot()
        this.lastSnapshotError = null
      } catch (error) {
        this.lastSnapshotError = error
      }
    }, ACTIVE_WORKOUT_SNAPSHOT_INTERVAL_MS)
  }

  private stopSafetySnapshots() {
    if (this.snapshotHandle === null) {
      return
    }

    this.scheduler.cancel(this.snapshotHandle)
    this.snapshotHandle = null
  }

  private syncSafetySnapshotLifecycle() {
    if (isActiveWorkoutState(this.state)) {
      this.startSafetySnapshots()
    } else {
      this.stopSafetySnapshots()
    }
  }

  async initialize() {
    return this.enqueue(async () => {
      if (this.disposed) {
        throw new Error('Workout persistence controller is disposed')
      }
      if (this.initialized) {
        return this.state
      }

      const persisted = await this.storage.loadActiveWorkout()
      if (persisted === null) {
        this.state = initialWorkoutState
      } else {
        const recovered = recoverPaused(persisted, this.now())
        if (recovered !== persisted) {
          await this.storage.saveActiveWorkout(recovered)
        }
        this.state = recovered
      }

      this.initialized = true
      this.syncSafetySnapshotLifecycle()
      return this.state
    })
  }

  getState() {
    return this.state
  }

  getLastSnapshotError() {
    return this.lastSnapshotError
  }

  async dispatch(event: WorkoutEvent) {
    return this.enqueue(async () => {
      this.requireReady()

      const nextState = transitionWorkout(this.state, event)
      if (nextState === this.state) {
        return this.state
      }

      if (nextState.status === 'completed') {
        await this.storage.saveCompletedSessionAndClearActiveWorkout(nextState)
      } else if (nextState.status === 'idle') {
        if (this.state.status !== 'completed') {
          await this.storage.clearActiveWorkout()
        }
      } else {
        await this.storage.saveActiveWorkout(nextState)
      }

      this.state = nextState
      this.syncSafetySnapshotLifecycle()
      return this.state
    })
  }

  async snapshot() {
    return this.enqueue(async () => {
      this.requireReady()
      if (!isActiveWorkoutState(this.state)) {
        return
      }

      await this.storage.saveActiveWorkout(this.state)
    })
  }

  async dispose() {
    if (this.disposed) {
      await this.operationTail
      return
    }

    this.disposed = true
    this.stopSafetySnapshots()
    await this.operationTail
    this.storage.close()
  }
}

export async function openWorkoutPersistenceController(
  options: WorkoutPersistenceControllerOptions = {},
) {
  const storage = await WorkoutStorage.open()
  const controller = new WorkoutPersistenceController(storage, options)

  try {
    await controller.initialize()
    return controller
  } catch (error) {
    storage.close()
    throw error
  }
}
