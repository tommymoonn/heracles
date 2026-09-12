import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
  type WorkoutEvent,
} from '../model/workoutState'
import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
import type { ActiveWorkoutState } from '../../../storage/workoutSerialization'
import {
  ACTIVE_WORKOUT_SNAPSHOT_INTERVAL_MS,
  WorkoutPersistenceController,
  type SnapshotScheduler,
  type WorkoutDurabilityStorage,
} from './workoutPersistenceController'

class MemoryDurabilityStorage implements WorkoutDurabilityStorage {
  active: ActiveWorkoutState | null = null
  completed = new Map<string, CompletedWorkoutState>()
  activeSaveCount = 0
  clearCount = 0
  completedMoveCount = 0
  failNextActiveSave = false
  failNextClear = false
  failNextCompletedMove = false
  closed = false

  async loadActiveWorkout() {
    return this.active
  }

  async saveActiveWorkout(state: ActiveWorkoutState) {
    if (this.failNextActiveSave) {
      this.failNextActiveSave = false
      throw new Error('fixture active save failure')
    }

    this.activeSaveCount += 1
    this.active = state
  }

  async clearActiveWorkout() {
    if (this.failNextClear) {
      this.failNextClear = false
      throw new Error('fixture clear failure')
    }

    this.clearCount += 1
    this.active = null
  }

  async saveCompletedSessionAndClearActiveWorkout(
    state: CompletedWorkoutState,
  ) {
    if (this.failNextCompletedMove) {
      this.failNextCompletedMove = false
      throw new Error('fixture completed move failure')
    }

    this.completedMoveCount += 1
    this.completed.set(state.session.id, state)
    this.active = null
  }

  close() {
    this.closed = true
  }
}

class ManualSnapshotScheduler implements SnapshotScheduler {
  intervalMs: number | null = null
  callback: (() => Promise<void>) | null = null
  cancelled = false

  schedule(callback: () => Promise<void>, intervalMs: number) {
    this.callback = callback
    this.intervalMs = intervalMs
    return 1
  }

  cancel(handle: unknown) {
    expect(handle).toBe(1)
    this.cancelled = true
  }

  async fire() {
    if (!this.callback) {
      throw new Error('No snapshot callback was scheduled')
    }
    await this.callback()
  }
}

function startedWorkout(atMs = 1_000): ActiveWorkoutState {
  const state = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'session-recovery',
    atMs,
  })
  if (state.status !== 'active-set') {
    throw new Error('Expected active-set fixture')
  }
  return state
}

function restingWorkout(restTargetMs = 10_000): ActiveWorkoutState {
  const state = transitionWorkout(startedWorkout(), {
    type: 'setCompleted',
    setId: 'set-1',
    atMs: 2_000,
    restTargetMs,
  })
  if (state.status !== 'resting') {
    throw new Error('Expected resting fixture')
  }
  return state
}

function overtimeWorkout(): ActiveWorkoutState {
  const state = transitionWorkout(restingWorkout(1_000), {
    type: 'restTargetReached',
    atMs: 3_000,
  })
  if (state.status !== 'resting-overtime') {
    throw new Error('Expected resting-overtime fixture')
  }
  return state
}

function completedWorkout(): CompletedWorkoutState {
  const finishing = transitionWorkout(startedWorkout(), {
    type: 'finishRequested',
    atMs: 2_000,
  })
  const completed = transitionWorkout(finishing, { type: 'sessionSaved' })
  if (completed.status !== 'completed') {
    throw new Error('Expected completed fixture')
  }
  return completed
}

async function initializedController(
  storage = new MemoryDurabilityStorage(),
  nowMs = 1_000,
  scheduler = new ManualSnapshotScheduler(),
) {
  const controller = new WorkoutPersistenceController(storage, {
    now: () => nowMs,
    scheduler,
  })
  await controller.initialize()
  return { controller, storage, scheduler }
}

async function dispatchAll(
  controller: WorkoutPersistenceController,
  events: readonly WorkoutEvent[],
) {
  for (const event of events) {
    await controller.dispatch(event)
  }
}

describe('WorkoutPersistenceController', () => {
  it('persists every meaningful unfinished transition and skips reducer no-ops', async () => {
    const { controller, storage } = await initializedController()

    await dispatchAll(controller, [
      { type: 'workoutStarted', sessionId: 'session-A', atMs: 1_000 },
      {
        type: 'setCompleted',
        setId: 'set-A',
        atMs: 2_000,
        restTargetMs: 1_000,
      },
      { type: 'restTargetReached', atMs: 3_000 },
      { type: 'workoutPaused', atMs: 4_000 },
      { type: 'workoutResumed', atMs: 5_000 },
      { type: 'finishRequested', atMs: 6_000 },
      { type: 'finishCancelled', atMs: 7_000 },
    ])

    expect(storage.activeSaveCount).toBe(7)
    const stateBeforeInvalidStart = controller.getState()

    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'second-session',
      atMs: 8_000,
    })

    expect(controller.getState()).toBe(stateBeforeInvalidStart)
    expect(storage.activeSaveCount).toBe(7)
  })

  it('takes periodic safety snapshots without changing product state', async () => {
    const { controller, storage, scheduler } = await initializedController()
    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'session-snapshot',
      atMs: 1_000,
    })

    const before = controller.getState()
    expect(scheduler.intervalMs).toBe(ACTIVE_WORKOUT_SNAPSHOT_INTERVAL_MS)

    await scheduler.fire()

    expect(controller.getState()).toBe(before)
    expect(storage.activeSaveCount).toBe(2)
  })

  it('keeps a scheduled snapshot failure out of product state and exposes the error', async () => {
    const { controller, storage, scheduler } = await initializedController()
    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'session-snapshot-failure',
      atMs: 1_000,
    })
    const before = controller.getState()
    storage.failNextActiveSave = true

    await scheduler.fire()

    expect(controller.getState()).toBe(before)
    expect(controller.getLastSnapshotError()).toEqual(
      new Error('fixture active save failure'),
    )
  })

  it('restores an interrupted active-set paused and resumes from the recovery boundary', async () => {
    const storage = new MemoryDurabilityStorage()
    storage.active = startedWorkout()
    const scheduler = new ManualSnapshotScheduler()
    const controller = new WorkoutPersistenceController(storage, {
      now: () => 5_000,
      scheduler,
    })

    await controller.initialize()

    const recovered = controller.getState()
    expect(recovered.status).toBe('paused')
    if (recovered.status !== 'paused') {
      throw new Error('Expected paused recovery')
    }
    expect(recovered.previous.status).toBe('active-set')
    expect(recovered.pausedAtMs).toBe(5_000)
    expect(getActiveDurationMs(recovered, 50_000)).toBe(4_000)
    expect(storage.active).toEqual(recovered)

    await controller.dispatch({ type: 'workoutResumed', atMs: 8_000 })
    const resumed = controller.getState()
    expect(resumed.status).toBe('active-set')
    if (resumed.status !== 'active-set') {
      throw new Error('Expected resumed active-set')
    }
    expect(resumed.session.accumulatedPauseMs).toBe(3_000)
    expect(getActiveDurationMs(resumed, 8_000)).toBe(4_000)
  })

  it.each([
    ['resting', restingWorkout(), 7_000, 5_000],
    ['resting-overtime', overtimeWorkout(), 5_000, 3_000],
  ] as const)(
    'restores interrupted %s timing paused exactly at recovery',
    async (_label, persisted, recoveryAtMs, expectedRestElapsedMs) => {
      const storage = new MemoryDurabilityStorage()
      storage.active = persisted
      const controller = new WorkoutPersistenceController(storage, {
        now: () => recoveryAtMs,
        scheduler: new ManualSnapshotScheduler(),
      })

      await controller.initialize()

      const recovered = controller.getState()
      expect(recovered.status).toBe('paused')
      if (recovered.status !== 'paused') {
        throw new Error('Expected paused recovery')
      }
      expect(recovered.previous.status).toBe(persisted.status)
      expect(getRestTiming(recovered, recoveryAtMs)?.elapsedMs).toBe(
        expectedRestElapsedMs,
      )
      expect(getRestTiming(recovered, recoveryAtMs + 100_000)?.elapsedMs).toBe(
        expectedRestElapsedMs,
      )
      expect(storage.completed.size).toBe(0)
    },
  )

  it('keeps an already-paused persisted workout frozen without re-pausing it', async () => {
    const storage = new MemoryDurabilityStorage()
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 4_000,
    })
    if (paused.status !== 'paused') {
      throw new Error('Expected paused fixture')
    }
    storage.active = paused

    const controller = new WorkoutPersistenceController(storage, {
      now: () => 20_000,
      scheduler: new ManualSnapshotScheduler(),
    })
    await controller.initialize()

    expect(controller.getState()).toEqual(paused)
    expect(getRestTiming(controller.getState(), 50_000)?.elapsedMs).toBe(2_000)
    expect(storage.activeSaveCount).toBe(0)
  })

  it('recovers an interrupted finishing state to the exact pre-Finish live state, paused', async () => {
    const storage = new MemoryDurabilityStorage()
    const finishing = transitionWorkout(restingWorkout(), {
      type: 'finishRequested',
      atMs: 5_000,
    })
    if (finishing.status !== 'finishing') {
      throw new Error('Expected finishing fixture')
    }
    storage.active = finishing

    const controller = new WorkoutPersistenceController(storage, {
      now: () => 10_000,
      scheduler: new ManualSnapshotScheduler(),
    })
    await controller.initialize()

    const recovered = controller.getState()
    expect(recovered.status).toBe('paused')
    if (recovered.status !== 'paused') {
      throw new Error('Expected paused recovery')
    }
    expect(recovered.previous.status).toBe('resting')
    expect(getRestTiming(recovered, 50_000)?.elapsedMs).toBe(3_000)
  })

  it('does not expose a recovered paused state when persisting recovery fails', async () => {
    const storage = new MemoryDurabilityStorage()
    storage.active = startedWorkout()
    storage.failNextActiveSave = true
    const scheduler = new ManualSnapshotScheduler()
    const controller = new WorkoutPersistenceController(storage, {
      now: () => 5_000,
      scheduler,
    })

    await expect(controller.initialize()).rejects.toThrow(
      'fixture active save failure',
    )

    expect(controller.getState()).toEqual(initialWorkoutState)
    expect(scheduler.callback).toBeNull()
  })

  it('blocks Start-new when a recovered active workout already exists', async () => {
    const storage = new MemoryDurabilityStorage()
    storage.active = startedWorkout()
    const controller = new WorkoutPersistenceController(storage, {
      now: () => 5_000,
      scheduler: new ManualSnapshotScheduler(),
    })
    await controller.initialize()

    const recovered = controller.getState()
    const writesBeforeStart = storage.activeSaveCount
    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'new-session',
      atMs: 6_000,
    })

    expect(controller.getState()).toBe(recovered)
    expect(storage.activeSaveCount).toBe(writesBeforeStart)
  })

  it('durably discards before reporting idle and keeps prior state on clear failure', async () => {
    const storage = new MemoryDurabilityStorage()
    const existingCompleted = completedWorkout()
    storage.completed.set(existingCompleted.session.id, existingCompleted)
    const { controller, scheduler } = await initializedController(storage)
    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'session-discard',
      atMs: 1_000,
    })
    const active = controller.getState()

    storage.failNextClear = true
    await expect(
      controller.dispatch({ type: 'workoutDiscarded' }),
    ).rejects.toThrow('fixture clear failure')
    expect(controller.getState()).toBe(active)
    expect(storage.active).toBe(active)

    await controller.dispatch({ type: 'workoutDiscarded' })
    expect(controller.getState()).toEqual(initialWorkoutState)
    expect(storage.active).toBeNull()
    expect(storage.completed.get(existingCompleted.session.id)).toBe(
      existingCompleted,
    )
    expect(storage.completedMoveCount).toBe(0)
    expect(scheduler.cancelled).toBe(true)
  })

  it('atomically moves Save to completed history before reporting completed state', async () => {
    const { controller, storage, scheduler } = await initializedController()
    await dispatchAll(controller, [
      { type: 'workoutStarted', sessionId: 'session-save', atMs: 1_000 },
      { type: 'finishRequested', atMs: 4_000 },
    ])
    const finishing = controller.getState()
    expect(finishing.status).toBe('finishing')

    storage.failNextCompletedMove = true
    await expect(controller.dispatch({ type: 'sessionSaved' })).rejects.toThrow(
      'fixture completed move failure',
    )
    expect(controller.getState()).toBe(finishing)
    expect(storage.active).toBe(finishing)
    expect(storage.completed.size).toBe(0)

    await controller.dispatch({ type: 'sessionSaved' })
    const completed = controller.getState()
    expect(completed.status).toBe('completed')
    if (completed.status !== 'completed') {
      throw new Error('Expected completed state')
    }
    expect(storage.active).toBeNull()
    expect(storage.completed.get(completed.session.id)).toEqual(completed)
    expect(storage.completedMoveCount).toBe(1)
    expect(scheduler.cancelled).toBe(true)
  })

  it('commits a completed session exactly once and returns completed success to idle without another storage write', async () => {
    const { controller, storage } = await initializedController()
    await dispatchAll(controller, [
      { type: 'workoutStarted', sessionId: 'session-save-once', atMs: 1_000 },
      {
        type: 'setCompleted',
        setId: 'set-save-once',
        atMs: 2_000,
        restTargetMs: 60_000,
      },
      { type: 'finishRequested', atMs: 5_000 },
    ])

    await controller.dispatch({ type: 'sessionSaved' })
    await controller.dispatch({ type: 'sessionSaved' })

    expect(storage.completedMoveCount).toBe(1)
    const saved = storage.completed.get('session-save-once')
    expect(saved?.session.sets[0]?.postSetIntervalMs).toBe(3_000)

    const clearsBeforeAcknowledgement = storage.clearCount
    await controller.dispatch({ type: 'completionAcknowledged' })

    expect(controller.getState()).toEqual(initialWorkoutState)
    expect(storage.completedMoveCount).toBe(1)
    expect(storage.clearCount).toBe(clearsBeforeAcknowledgement)
  })

  it('keeps product state unchanged when an ordinary transition write fails', async () => {
    const { controller, storage } = await initializedController()
    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'session-write-failure',
      atMs: 1_000,
    })
    const before = controller.getState()
    storage.failNextActiveSave = true

    await expect(
      controller.dispatch({
        type: 'setCompleted',
        setId: 'set-failed-write',
        atMs: 2_000,
        restTargetMs: 60_000,
      }),
    ).rejects.toThrow('fixture active save failure')

    expect(controller.getState()).toBe(before)
    expect(storage.active).toBe(before)
  })

  it('stops scheduled safety snapshots and closes storage when disposed', async () => {
    const { controller, storage, scheduler } = await initializedController()
    await controller.dispatch({
      type: 'workoutStarted',
      sessionId: 'session-dispose',
      atMs: 1_000,
    })

    await controller.dispose()

    expect(scheduler.cancelled).toBe(true)
    expect(storage.closed).toBe(true)
  })

  it('persists latest-set undo before publishing the restored workout state', async () => {
    const { controller, storage } = await initializedController()
    await dispatchAll(controller, [
      { type: 'workoutStarted', sessionId: 'session-undo', atMs: 1_000 },
      {
        type: 'setCompleted',
        setId: 'set-undo-1',
        atMs: 2_000,
        restTargetMs: 10_000,
      },
      {
        type: 'setCompleted',
        setId: 'set-undo-2',
        atMs: 5_000,
        restTargetMs: 10_000,
      },
    ])

    const before = controller.getState()
    storage.failNextActiveSave = true

    await expect(
      controller.dispatch({
        type: 'setCompletionUndone',
        setId: 'set-undo-2',
        atMs: 8_000,
      }),
    ).rejects.toThrow('fixture active save failure')

    expect(controller.getState()).toBe(before)
    expect(storage.active).toBe(before)

    await controller.dispatch({
      type: 'setCompletionUndone',
      setId: 'set-undo-2',
      atMs: 8_000,
    })

    expect(controller.getState()).toBe(storage.active)
    expect(controller.getState().status).toBe('resting')
  })

  it('reloads a persisted restored rest through normal paused recovery', async () => {
    const storage = new MemoryDurabilityStorage()
    const first = new WorkoutPersistenceController(storage, {
      now: () => 8_000,
      scheduler: new ManualSnapshotScheduler(),
    })
    await first.initialize()
    await dispatchAll(first, [
      { type: 'workoutStarted', sessionId: 'session-undo-reload', atMs: 1_000 },
      {
        type: 'setCompleted',
        setId: 'set-reload-1',
        atMs: 2_000,
        restTargetMs: 10_000,
      },
      {
        type: 'setCompleted',
        setId: 'set-reload-2',
        atMs: 5_000,
        restTargetMs: 10_000,
      },
      {
        type: 'setCompletionUndone',
        setId: 'set-reload-2',
        atMs: 8_000,
      },
    ])

    const restored = first.getState()
    expect(restored.status).toBe('resting')

    const recovered = new WorkoutPersistenceController(storage, {
      now: () => 9_000,
      scheduler: new ManualSnapshotScheduler(),
    })
    await recovered.initialize()

    expect(recovered.getState().status).toBe('paused')
    expect(getRestTiming(recovered.getState(), 50_000)?.elapsedMs).toBe(7_000)
  })
})
