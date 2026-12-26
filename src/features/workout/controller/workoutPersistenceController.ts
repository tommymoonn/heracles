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

const ACTIVE_WORKOUT_SNAPSHOT_INTERVAL_MS = 30_000

type WorkoutDurabilityStorage = Readonly<{
  loadActiveWorkout: () => Promise<ActiveWorkoutState | null>
  saveActiveWorkout: (state: ActiveWorkoutState) => Promise<void>
  clearActiveWorkout: () => Promise<void>
  saveCompletedSessionAndClearActiveWorkout: (
    state: CompletedWorkoutState,
  ) => Promise<void>
  close: () => void
}>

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
  private snapshotTimer: ReturnType<typeof setInterval> | undefined
  private operationTail: Promise<void> = Promise.resolve()

  constructor(private readonly storage: WorkoutDurabilityStorage) {}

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

  private syncSafetySnapshots() {
    clearInterval(this.snapshotTimer)
    if (this.disposed || !isActiveWorkoutState(this.state)) return

    this.snapshotTimer = setInterval(() => {
      this.snapshot().catch(() => {
        // The next one, or the next event, writes it again.
      })
    }, ACTIVE_WORKOUT_SNAPSHOT_INTERVAL_MS)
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
        const recovered = recoverPaused(persisted, Date.now())
        if (recovered !== persisted) {
          await this.storage.saveActiveWorkout(recovered)
        }
        this.state = recovered
      }

      this.initialized = true
      this.syncSafetySnapshots()
      return this.state
    })
  }

  getState() {
    return this.state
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
      this.syncSafetySnapshots()
      return this.state
    })
  }

  private async snapshot() {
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
    clearInterval(this.snapshotTimer)
    await this.operationTail
    this.storage.close()
  }
}

export async function openWorkoutPersistenceController() {
  const storage = await WorkoutStorage.open()
  const controller = new WorkoutPersistenceController(storage)

  try {
    await controller.initialize()
    return controller
  } catch (error) {
    storage.close()
    throw error
  }
}
