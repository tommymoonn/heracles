import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import { PersistedDataError } from './storageErrors'
import { serializeCompletedSession } from './workoutSerialization'
import {
  ACTIVE_WORKOUT_STORE,
  COMPLETED_SESSIONS_STORE,
  type WorkoutStoreName,
} from './indexedDbSchema'
import {
  WorkoutStorage,
  type StorageTransaction,
  type StorageTransactionMode,
  type WorkoutStorageDriver,
} from './workoutStorage'

class MemoryWorkoutStorageDriver implements WorkoutStorageDriver {
  private stores = new Map<WorkoutStoreName, Map<string, unknown>>([
    [ACTIVE_WORKOUT_STORE, new Map()],
    [COMPLETED_SESSIONS_STORE, new Map()],
  ])

  failNextCommit = false

  seed(store: WorkoutStoreName, key: string, value: unknown) {
    this.stores.get(store)?.set(key, structuredClone(value))
  }

  async transaction<T>(
    stores: readonly WorkoutStoreName[],
    mode: StorageTransactionMode,
    operation: (transaction: StorageTransaction) => Promise<T>,
  ): Promise<T> {
    const working = new Map<WorkoutStoreName, Map<string, unknown>>()
    for (const [name, values] of this.stores) {
      working.set(name, new Map(values))
    }

    const ensureStore = (name: WorkoutStoreName) => {
      if (!stores.includes(name)) {
        throw new Error(`Store ${name} is outside this transaction`)
      }
      const store = working.get(name)
      if (!store) {
        throw new Error(`Missing store ${name}`)
      }
      return store
    }

    const transaction: StorageTransaction = {
      get: async (store, key) => structuredClone(ensureStore(store).get(key)),
      getAllEntries: async (store) =>
        [...ensureStore(store).entries()].map(([key, value]) => ({
          key,
          value: structuredClone(value),
        })),
      put: async (store, key, value) => {
        if (mode !== 'readwrite') {
          throw new Error('Cannot write in a readonly transaction')
        }
        ensureStore(store).set(key, structuredClone(value))
      },
      delete: async (store, key) => {
        if (mode !== 'readwrite') {
          throw new Error('Cannot delete in a readonly transaction')
        }
        ensureStore(store).delete(key)
      },
      clear: async (store) => {
        if (mode !== 'readwrite') {
          throw new Error('Cannot clear in a readonly transaction')
        }
        ensureStore(store).clear()
      },
    }

    const result = await operation(transaction)
    if (mode === 'readwrite' && this.failNextCommit) {
      this.failNextCommit = false
      throw new Error('fixture transaction failure')
    }
    if (mode === 'readwrite') {
      this.stores = working
    }
    return result
  }

  close() {}
}

function startWorkout(
  atMs = 1_000,
  sessionId = `session-${atMs}`,
): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId,
    atMs,
  })
}

function activeWorkout(): Extract<WorkoutState, { status: 'paused' }> {
  let state = startWorkout()
  state = transitionWorkout(state, {
    type: 'setCompleted',
    setId: 'set-active-fixture',
    atMs: 2_000,
    restTargetMs: 60_000,
  })
  state = transitionWorkout(state, { type: 'workoutPaused', atMs: 5_000 })

  if (state.status !== 'paused') {
    throw new Error('Expected paused workout fixture')
  }

  return state
}

function completedWorkout(
  startedAtMs = 1_000,
  finishedAtMs = 4_000,
  sessionId = `session-${startedAtMs}`,
): CompletedWorkoutState {
  let state = startWorkout(startedAtMs, sessionId)
  state = transitionWorkout(state, {
    type: 'finishRequested',
    atMs: finishedAtMs,
  })
  state = transitionWorkout(state, { type: 'sessionSaved' })

  if (state.status !== 'completed') {
    throw new Error('Expected completed workout fixture')
  }

  return state
}

describe('WorkoutStorage', () => {
  it('keeps active and completed sessions logically separate even when their stable id matches', async () => {
    const storage = new WorkoutStorage(new MemoryWorkoutStorageDriver())
    const active = activeWorkout()
    const completed = completedWorkout(1_000, 4_000, active.previous.session.id)

    await storage.saveActiveWorkout(active)
    await storage.saveCompletedSession(completed)

    await expect(storage.loadActiveWorkout()).resolves.toEqual(active)
    await expect(
      storage.loadCompletedSession(completed.session.id),
    ).resolves.toEqual(completed)
  })

  it('round-trips a completed session with its stable session identifier', async () => {
    const storage = new WorkoutStorage(new MemoryWorkoutStorageDriver())
    const session = completedWorkout(8_000, 19_000, 'session-4f7d21')

    await storage.saveCompletedSession(session)

    await expect(
      storage.loadCompletedSession(session.session.id),
    ).resolves.toEqual(session)
    await expect(storage.listCompletedSessions()).resolves.toEqual([session])
  })

  it('rejects a completed session stored under a different stable identifier', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const session = completedWorkout(8_000, 19_000, 'session-B')

    driver.seed(
      COMPLETED_SESSIONS_STORE,
      'session-A',
      serializeCompletedSession(session),
    )

    await expect(
      storage.loadCompletedSession('session-A'),
    ).rejects.toBeInstanceOf(PersistedDataError)
  })

  it('lists multiple completed sessions when each record matches its storage key', async () => {
    const storage = new WorkoutStorage(new MemoryWorkoutStorageDriver())
    const first = completedWorkout(1_000, 4_000, 'session-list-A')
    const second = completedWorkout(8_000, 12_000, 'session-list-B')

    await storage.saveCompletedSession(first)
    await storage.saveCompletedSession(second)

    await expect(storage.listCompletedSessions()).resolves.toEqual([
      first,
      second,
    ])
  })

  it('rejects completed-session listing when a record identifier does not match its storage key', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const session = completedWorkout(8_000, 19_000, 'session-B')

    driver.seed(
      COMPLETED_SESSIONS_STORE,
      'session-A',
      serializeCompletedSession(session),
    )

    await expect(storage.listCompletedSessions()).rejects.toBeInstanceOf(
      PersistedDataError,
    )
  })

  it('round-trips active workout timing and stable set identifiers without creating history', async () => {
    const storage = new WorkoutStorage(new MemoryWorkoutStorageDriver())
    const active = activeWorkout()

    await storage.saveActiveWorkout(active)

    await expect(storage.loadActiveWorkout()).resolves.toEqual(active)
    await expect(storage.listCompletedSessions()).resolves.toEqual([])
  })

  it('rejects corrupt persisted records instead of normalizing them', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    driver.seed(COMPLETED_SESSIONS_STORE, 'corrupt-session', {
      status: 'completed',
      finishedAtMs: 'not-a-timestamp',
      session: {},
    })

    await expect(
      storage.loadCompletedSession('corrupt-session'),
    ).rejects.toBeInstanceOf(PersistedDataError)
  })

  it('rejects persisted completed timing that contradicts workout chronology', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    driver.seed(COMPLETED_SESSIONS_STORE, 'backwards-session', {
      status: 'completed',
      finishedAtMs: 900,
      session: {
        id: 'backwards-session',
        startedAtMs: 1_000,
        accumulatedPauseMs: 0,
        liveEventFloorAtMs: 1_000,
        sets: [],
      },
    })

    await expect(
      storage.loadCompletedSession('backwards-session'),
    ).rejects.toBeInstanceOf(PersistedDataError)
  })

  it('rejects persisted paused timing that predates the live workout timing', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    driver.seed(ACTIVE_WORKOUT_STORE, 'active', {
      status: 'paused',
      pausedAtMs: 1_500,
      previous: {
        status: 'resting-overtime',
        session: {
          id: 'paused-session',
          startedAtMs: 1_000,
          accumulatedPauseMs: 0,
          liveEventFloorAtMs: 3_000,
          sets: [
            {
              id: 'set-1',
              setNumber: 1,
              completedAtMs: 2_000,
              activeElapsedAtCompletionMs: 1_000,
              restTargetMs: 1_000,
              postSetIntervalMs: null,
            },
          ],
        },
        rest: { startedAtMs: 2_000, targetDurationMs: 1_000 },
      },
    })

    await expect(storage.loadActiveWorkout()).rejects.toBeInstanceOf(
      PersistedDataError,
    )
  })

  it('leaves prior durable session data intact when a write transaction fails after staging a replacement', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const original = completedWorkout(1_000, 4_000, 'stable-session-id')
    const replacement = completedWorkout(10_000, 20_000, 'stable-session-id')

    await storage.saveCompletedSession(original)
    driver.failNextCommit = true

    await expect(storage.saveCompletedSession(replacement)).rejects.toThrow(
      'fixture transaction failure',
    )
    await expect(
      storage.loadCompletedSession(original.session.id),
    ).resolves.toEqual(original)
  })

  it('merges completed sessions conservatively by stable id without overwriting local conflicts', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const duplicate = completedWorkout(1_000, 4_000, 'duplicate-session')
    const localConflict = completedWorkout(5_000, 8_000, 'conflict-session')
    const importedConflict = completedWorkout(5_000, 9_000, 'conflict-session')
    const localOnly = completedWorkout(10_000, 14_000, 'local-only')
    const added = completedWorkout(20_000, 24_000, 'new-session')

    await storage.saveCompletedSession(duplicate)
    await storage.saveCompletedSession(localConflict)
    await storage.saveCompletedSession(localOnly)

    await expect(
      storage.mergeCompletedSessions([added, duplicate, importedConflict]),
    ).resolves.toEqual({
      addedSessionIds: ['new-session'],
      duplicateSessionIds: ['duplicate-session'],
      conflictSessionIds: ['conflict-session'],
    })

    await expect(
      storage.loadCompletedSession(added.session.id),
    ).resolves.toEqual(added)
    await expect(
      storage.loadCompletedSession(localConflict.session.id),
    ).resolves.toEqual(localConflict)
    await expect(
      storage.loadCompletedSession(localOnly.session.id),
    ).resolves.toEqual(localOnly)
  })

  it('does not partially add imported sessions when the merge transaction fails', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const first = completedWorkout(1_000, 4_000, 'import-first')
    const second = completedWorkout(5_000, 8_000, 'import-second')

    driver.failNextCommit = true

    await expect(
      storage.mergeCompletedSessions([first, second]),
    ).rejects.toThrow('fixture transaction failure')
    await expect(storage.listCompletedSessions()).resolves.toEqual([])
  })

  it('deletes only the targeted completed session', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const target = completedWorkout(1_000, 4_000, 'target-session')
    const survivor = completedWorkout(10_000, 14_000, 'survivor-session')

    await storage.saveCompletedSession(target)
    await storage.saveCompletedSession(survivor)
    await storage.deleteCompletedSession(target.session.id)

    await expect(
      storage.loadCompletedSession(target.session.id),
    ).resolves.toBeNull()
    await expect(
      storage.loadCompletedSession(survivor.session.id),
    ).resolves.toEqual(survivor)
  })
})

describe('WorkoutStorage active/completed move', () => {
  it('atomically saves a completed session and clears the active workout', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const active = activeWorkout()
    const completed = completedWorkout(1_000, 4_000, active.previous.session.id)

    await storage.saveActiveWorkout(active)
    await storage.saveCompletedSessionAndClearActiveWorkout(completed)

    await expect(storage.loadActiveWorkout()).resolves.toBeNull()
    await expect(
      storage.loadCompletedSession(completed.session.id),
    ).resolves.toEqual(completed)
  })

  it('rolls back both stores when the atomic completed-session move fails', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const active = activeWorkout()
    const completed = completedWorkout(1_000, 4_000, active.previous.session.id)

    await storage.saveActiveWorkout(active)
    driver.failNextCommit = true

    await expect(
      storage.saveCompletedSessionAndClearActiveWorkout(completed),
    ).rejects.toThrow('fixture transaction failure')
    await expect(storage.loadActiveWorkout()).resolves.toEqual(active)
    await expect(
      storage.loadCompletedSession(completed.session.id),
    ).resolves.toBeNull()
  })
})

describe('WorkoutStorage full restore replacement', () => {
  it('atomically clears the active workout and replaces all completed sessions', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const active = activeWorkout()
    const localA = completedWorkout(1_000, 4_000, 'local-a')
    const localB = completedWorkout(5_000, 8_000, 'local-b')
    const restored = completedWorkout(10_000, 14_000, 'restored')

    await storage.saveActiveWorkout(active)
    await storage.saveCompletedSession(localA)
    await storage.saveCompletedSession(localB)

    await storage.replaceAllWorkoutData([restored])

    await expect(storage.loadActiveWorkout()).resolves.toBeNull()
    await expect(storage.listCompletedSessions()).resolves.toEqual([restored])
    await expect(
      storage.loadCompletedSession(localA.session.id),
    ).resolves.toBeNull()
    await expect(
      storage.loadCompletedSession(localB.session.id),
    ).resolves.toBeNull()
  })

  it('keeps the prior active workout and completed history when full replacement fails', async () => {
    const driver = new MemoryWorkoutStorageDriver()
    const storage = new WorkoutStorage(driver)
    const active = activeWorkout()
    const local = completedWorkout(1_000, 4_000, 'local-session')
    const restored = completedWorkout(10_000, 14_000, 'restored-session')

    await storage.saveActiveWorkout(active)
    await storage.saveCompletedSession(local)
    driver.failNextCommit = true

    await expect(storage.replaceAllWorkoutData([restored])).rejects.toThrow(
      'fixture transaction failure',
    )

    await expect(storage.loadActiveWorkout()).resolves.toEqual(active)
    await expect(storage.listCompletedSessions()).resolves.toEqual([local])
  })
})
