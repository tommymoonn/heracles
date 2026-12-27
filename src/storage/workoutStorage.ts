import type {
  ActiveWorkoutState,
  CompletedWorkoutState,
} from '../features/workout/model/workoutState'
import { parseActiveWorkout, parseCompletedWorkout } from './parseWorkout'

const DATABASE_VERSION = 2
const ACTIVE_STORE = 'active-workout'
const COMPLETED_STORE = 'completed-sessions'
const ACTIVE_KEY = 'active'

type Stores = Readonly<{ active: IDBObjectStore; completed: IDBObjectStore }>

function resultOf<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function openDatabase() {
  const opening = indexedDB.open('heracles', DATABASE_VERSION)
  opening.onupgradeneeded = () => {
    const database = opening.result
    // Version 1 was never released, and timed rests differently.
    for (const name of [...database.objectStoreNames]) {
      database.deleteObjectStore(name)
    }
    database.createObjectStore(ACTIVE_STORE)
    database.createObjectStore(COMPLETED_STORE)
  }
  return resultOf(opening)
}

/** Everything the operation writes is kept, or none of it. */
async function transact<T>(
  mode: IDBTransactionMode,
  operation: (stores: Stores) => T | Promise<T>,
): Promise<T> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(
      [ACTIVE_STORE, COMPLETED_STORE],
      mode,
    )
    const committed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Nothing was written'))
    })
    try {
      const result = await operation({
        active: transaction.objectStore(ACTIVE_STORE),
        completed: transaction.objectStore(COMPLETED_STORE),
      })
      await committed
      return result
    } catch (error) {
      try {
        transaction.abort()
      } catch {
        // A failed request has aborted it already.
      }
      await committed.catch(() => {})
      throw error
    }
  } finally {
    database.close()
  }
}

export function loadActiveWorkout() {
  return transact('readonly', async ({ active }) => {
    const stored: unknown = await resultOf(active.get(ACTIVE_KEY))
    return stored === undefined ? null : parseActiveWorkout(stored)
  })
}

export function saveActiveWorkout(workout: ActiveWorkoutState) {
  return transact('readwrite', ({ active }) => {
    active.put(workout, ACTIVE_KEY)
  })
}

export function clearActiveWorkout() {
  return transact('readwrite', ({ active }) => {
    active.delete(ACTIVE_KEY)
  })
}

/** The workout under way becomes a saved session. */
export function saveCompletedWorkout(workout: CompletedWorkoutState) {
  return transact('readwrite', ({ active, completed }) => {
    completed.put(workout, workout.session.id)
    active.delete(ACTIVE_KEY)
  })
}

export function loadSession(id: string) {
  return transact('readonly', async ({ completed }) => {
    const stored: unknown = await resultOf(completed.get(id))
    return stored === undefined ? null : parseCompletedWorkout(stored)
  })
}

/** One session that cannot be read must not hide the others. */
export async function loadSessions() {
  const stored = await transact('readonly', ({ completed }) =>
    resultOf<unknown[]>(completed.getAll()),
  )
  const sessions: CompletedWorkoutState[] = []
  let unreadable = 0
  for (const value of stored) {
    try {
      sessions.push(parseCompletedWorkout(value))
    } catch {
      unreadable++
    }
  }
  return { sessions, unreadable }
}

export function deleteSession(id: string) {
  return transact('readwrite', ({ completed }) => {
    completed.delete(id)
  })
}

function isSame(stored: unknown, session: CompletedWorkoutState) {
  try {
    return (
      JSON.stringify(parseCompletedWorkout(stored)) === JSON.stringify(session)
    )
  } catch {
    return false
  }
}

/** Adds the sessions that are not here yet, and changes none that are. */
export function mergeSessions(sessions: readonly CompletedWorkoutState[]) {
  return transact('readwrite', async ({ completed }) => {
    const result = { added: 0, duplicates: 0, conflicts: 0 }
    for (const session of sessions) {
      const { id } = session.session
      const stored: unknown = await resultOf(completed.get(id))
      if (stored === undefined) {
        completed.put(session, id)
        result.added++
      } else if (isSame(stored, session)) result.duplicates++
      else result.conflicts++
    }
    return result
  })
}

/** Leaves these sessions and nothing else, no unfinished workout either. */
export function replaceSessions(sessions: readonly CompletedWorkoutState[]) {
  return transact('readwrite', ({ active, completed }) => {
    active.clear()
    completed.clear()
    for (const session of sessions) completed.put(session, session.session.id)
  })
}
