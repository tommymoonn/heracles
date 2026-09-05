import { openIndexedDbDriver } from './indexedDbDriver'
import {
  ACTIVE_WORKOUT_STORE,
  COMPLETED_SESSIONS_STORE,
  type WorkoutStoreName,
} from './indexedDbSchema'
import {
  deserializeActiveWorkoutState,
  deserializeCompletedSession,
  serializeActiveWorkoutState,
  serializeCompletedSession,
  type ActiveWorkoutState,
} from './workoutSerialization'
import type { CompletedWorkoutState } from '../features/workout/model/workoutState'
import { PersistedDataError } from './storageErrors'

export type { ActiveWorkoutState } from './workoutSerialization'

const ACTIVE_WORKOUT_KEY = 'active'

export type CompletedSessionMergeResult = Readonly<{
  addedSessionIds: readonly string[]
  duplicateSessionIds: readonly string[]
  conflictSessionIds: readonly string[]
}>

function completedSessionsAreIdentical(
  local: CompletedWorkoutState,
  incoming: CompletedWorkoutState,
) {
  return (
    JSON.stringify(serializeCompletedSession(local)) ===
    JSON.stringify(serializeCompletedSession(incoming))
  )
}

function deserializeCompletedSessionForKey(key: unknown, value: unknown) {
  if (typeof key !== 'string') {
    throw new PersistedDataError(
      'Completed session storage key must be a string',
    )
  }

  const session = deserializeCompletedSession(value)
  if (session.session.id !== key) {
    throw new PersistedDataError(
      'Completed session identifier does not match its storage key',
    )
  }
  return session
}

export type StorageTransactionMode = 'readonly' | 'readwrite'

export type StorageEntry = Readonly<{ key: unknown; value: unknown }>

export type StorageTransaction = Readonly<{
  get: (store: WorkoutStoreName, key: string) => Promise<unknown>
  getAllEntries: (store: WorkoutStoreName) => Promise<StorageEntry[]>
  put: (store: WorkoutStoreName, key: string, value: unknown) => Promise<void>
  delete: (store: WorkoutStoreName, key: string) => Promise<void>
  clear: (store: WorkoutStoreName) => Promise<void>
}>

export type WorkoutStorageDriver = Readonly<{
  transaction: <T>(
    stores: readonly WorkoutStoreName[],
    mode: StorageTransactionMode,
    operation: (transaction: StorageTransaction) => Promise<T>,
  ) => Promise<T>
  close: () => void
}>

export class WorkoutStorage {
  constructor(private readonly driver: WorkoutStorageDriver) {}

  static async open() {
    return new WorkoutStorage(await openIndexedDbDriver())
  }

  async saveActiveWorkout(state: ActiveWorkoutState) {
    const serialized = serializeActiveWorkoutState(state)
    await this.driver.transaction(
      [ACTIVE_WORKOUT_STORE],
      'readwrite',
      async (transaction) => {
        await transaction.put(
          ACTIVE_WORKOUT_STORE,
          ACTIVE_WORKOUT_KEY,
          serialized,
        )
      },
    )
  }

  async loadActiveWorkout(): Promise<ActiveWorkoutState | null> {
    return this.driver.transaction(
      [ACTIVE_WORKOUT_STORE],
      'readonly',
      async (transaction) => {
        const stored = await transaction.get(
          ACTIVE_WORKOUT_STORE,
          ACTIVE_WORKOUT_KEY,
        )
        return stored === undefined
          ? null
          : deserializeActiveWorkoutState(stored)
      },
    )
  }

  async clearActiveWorkout() {
    await this.driver.transaction(
      [ACTIVE_WORKOUT_STORE],
      'readwrite',
      async (transaction) => {
        await transaction.delete(ACTIVE_WORKOUT_STORE, ACTIVE_WORKOUT_KEY)
      },
    )
  }

  async saveCompletedSession(state: CompletedWorkoutState) {
    const serialized = serializeCompletedSession(state)
    await this.driver.transaction(
      [COMPLETED_SESSIONS_STORE],
      'readwrite',
      async (transaction) => {
        await transaction.put(
          COMPLETED_SESSIONS_STORE,
          state.session.id,
          serialized,
        )
      },
    )
  }

  async saveCompletedSessionAndClearActiveWorkout(
    state: CompletedWorkoutState,
  ) {
    const serialized = serializeCompletedSession(state)
    await this.driver.transaction(
      [ACTIVE_WORKOUT_STORE, COMPLETED_SESSIONS_STORE],
      'readwrite',
      async (transaction) => {
        await transaction.put(
          COMPLETED_SESSIONS_STORE,
          state.session.id,
          serialized,
        )
        await transaction.delete(ACTIVE_WORKOUT_STORE, ACTIVE_WORKOUT_KEY)
      },
    )
  }

  async loadCompletedSession(
    id: string,
  ): Promise<CompletedWorkoutState | null> {
    return this.driver.transaction(
      [COMPLETED_SESSIONS_STORE],
      'readonly',
      async (transaction) => {
        const stored = await transaction.get(COMPLETED_SESSIONS_STORE, id)
        if (stored === undefined) {
          return null
        }

        return deserializeCompletedSessionForKey(id, stored)
      },
    )
  }

  async replaceAllWorkoutData(sessions: readonly CompletedWorkoutState[]) {
    const serializedSessions = sessions.map((session) => ({
      id: session.session.id,
      value: serializeCompletedSession(session),
    }))
    const ids = new Set<string>()
    for (const session of serializedSessions) {
      if (ids.has(session.id)) {
        throw new PersistedDataError(
          'Full workout-data replacement contains duplicate session identifiers',
        )
      }
      ids.add(session.id)
    }

    await this.driver.transaction(
      [ACTIVE_WORKOUT_STORE, COMPLETED_SESSIONS_STORE],
      'readwrite',
      async (transaction) => {
        await transaction.clear(ACTIVE_WORKOUT_STORE)
        await transaction.clear(COMPLETED_SESSIONS_STORE)

        for (const session of serializedSessions) {
          await transaction.put(
            COMPLETED_SESSIONS_STORE,
            session.id,
            session.value,
          )
        }
      },
    )
  }

  async mergeCompletedSessions(
    sessions: readonly CompletedWorkoutState[],
  ): Promise<CompletedSessionMergeResult> {
    return this.driver.transaction(
      [COMPLETED_SESSIONS_STORE],
      'readwrite',
      async (transaction) => {
        const entries = await transaction.getAllEntries(
          COMPLETED_SESSIONS_STORE,
        )
        const localById = new Map(
          entries.map(({ key, value }) => {
            const session = deserializeCompletedSessionForKey(key, value)
            return [session.session.id, session] as const
          }),
        )
        const addedSessionIds: string[] = []
        const duplicateSessionIds: string[] = []
        const conflictSessionIds: string[] = []

        for (const incoming of sessions) {
          const local = localById.get(incoming.session.id)
          if (local === undefined) {
            await transaction.put(
              COMPLETED_SESSIONS_STORE,
              incoming.session.id,
              serializeCompletedSession(incoming),
            )
            localById.set(incoming.session.id, incoming)
            addedSessionIds.push(incoming.session.id)
            continue
          }

          if (completedSessionsAreIdentical(local, incoming)) {
            duplicateSessionIds.push(incoming.session.id)
          } else {
            conflictSessionIds.push(incoming.session.id)
          }
        }

        return {
          addedSessionIds,
          duplicateSessionIds,
          conflictSessionIds,
        }
      },
    )
  }

  async deleteCompletedSession(id: string) {
    await this.driver.transaction(
      [COMPLETED_SESSIONS_STORE],
      'readwrite',
      async (transaction) => {
        await transaction.delete(COMPLETED_SESSIONS_STORE, id)
      },
    )
  }

  async listCompletedSessions(): Promise<CompletedWorkoutState[]> {
    return this.driver.transaction(
      [COMPLETED_SESSIONS_STORE],
      'readonly',
      async (transaction) => {
        const entries = await transaction.getAllEntries(
          COMPLETED_SESSIONS_STORE,
        )
        return entries.map(({ key, value }) =>
          deserializeCompletedSessionForKey(key, value),
        )
      },
    )
  }

  close() {
    this.driver.close()
  }
}
