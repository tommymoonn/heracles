import {
  ACTIVE_WORKOUT_STORE,
  COMPLETED_SESSIONS_STORE,
  DATABASE_NAME,
  DATABASE_SCHEMA_VERSION,
  runDatabaseMigrations,
  type WorkoutStoreName,
} from './indexedDbSchema'
import type {
  StorageTransaction,
  StorageTransactionMode,
  WorkoutStorageDriver,
} from './workoutStorage'

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result), {
      once: true,
    })
    request.addEventListener(
      'error',
      () => reject(request.error ?? new Error('IndexedDB request failed')),
      { once: true },
    )
  })
}

function objectStoreEntries(store: IDBObjectStore) {
  return new Promise<Array<{ key: unknown; value: unknown }>>(
    (resolve, reject) => {
      const entries: Array<{ key: unknown; value: unknown }> = []
      const request = store.openCursor()

      request.addEventListener('success', () => {
        const cursor = request.result
        if (!cursor) {
          resolve(entries)
          return
        }

        entries.push({ key: cursor.key, value: cursor.value })
        cursor.continue()
      })
      request.addEventListener(
        'error',
        () => reject(request.error ?? new Error('IndexedDB cursor failed')),
        { once: true },
      )
    },
  )
}

function transactionCompletion(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve(), { once: true })
    transaction.addEventListener(
      'abort',
      () =>
        reject(transaction.error ?? new Error('IndexedDB transaction aborted')),
      { once: true },
    )
  })
}

class IndexedDbStorageTransaction implements StorageTransaction {
  constructor(private readonly transaction: IDBTransaction) {}

  async get(store: WorkoutStoreName, key: string) {
    return requestResult(this.transaction.objectStore(store).get(key))
  }

  async getAllEntries(store: WorkoutStoreName) {
    return objectStoreEntries(this.transaction.objectStore(store))
  }

  async put(store: WorkoutStoreName, key: string, value: unknown) {
    await requestResult(this.transaction.objectStore(store).put(value, key))
  }

  async delete(store: WorkoutStoreName, key: string) {
    await requestResult(this.transaction.objectStore(store).delete(key))
  }

  async clear(store: WorkoutStoreName) {
    await requestResult(this.transaction.objectStore(store).clear())
  }
}

class IndexedDbWorkoutStorageDriver implements WorkoutStorageDriver {
  constructor(private readonly database: IDBDatabase) {}

  async transaction<T>(
    stores: readonly WorkoutStoreName[],
    mode: StorageTransactionMode,
    operation: (transaction: StorageTransaction) => Promise<T>,
  ) {
    const transaction = this.database.transaction([...stores], mode)
    const completion = transactionCompletion(transaction)

    try {
      const result = await operation(
        new IndexedDbStorageTransaction(transaction),
      )
      await completion
      return result
    } catch (error) {
      try {
        transaction.abort()
      } catch {
        // The transaction may already be aborted by the failed request.
      }

      try {
        await completion
      } catch {
        // Preserve the original operation error.
      }
      throw error
    }
  }

  close() {
    this.database.close()
  }
}

export async function openIndexedDbDriver(
  factory: IDBFactory = globalThis.indexedDB,
  databaseName = DATABASE_NAME,
): Promise<WorkoutStorageDriver> {
  if (!factory) {
    throw new Error('IndexedDB is not available in this environment')
  }

  const request = factory.open(databaseName, DATABASE_SCHEMA_VERSION)

  request.addEventListener('upgradeneeded', (event) => {
    const database = request.result
    const oldVersion = event.oldVersion
    const targetVersion = event.newVersion ?? DATABASE_SCHEMA_VERSION

    runDatabaseMigrations(
      {
        hasObjectStore: (name) => database.objectStoreNames.contains(name),
        createObjectStore: (name) => {
          database.createObjectStore(name)
        },
        resetObjectStore: (name) => {
          if (database.objectStoreNames.contains(name)) {
            database.deleteObjectStore(name)
          }
          database.createObjectStore(name)
        },
      },
      oldVersion,
      targetVersion,
    )
  })

  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false

    request.addEventListener(
      'success',
      () => {
        if (settled) {
          request.result.close()
          return
        }

        settled = true
        resolve(request.result)
      },
      { once: true },
    )
    request.addEventListener(
      'error',
      () => {
        if (settled) {
          return
        }

        settled = true
        reject(request.error ?? new Error('Unable to open IndexedDB'))
      },
      { once: true },
    )
    request.addEventListener(
      'blocked',
      () => {
        if (settled) {
          return
        }

        settled = true
        reject(new Error('IndexedDB upgrade is blocked by another connection'))
      },
      { once: true },
    )
  })

  database.addEventListener('versionchange', () => database.close())

  for (const store of [
    ACTIVE_WORKOUT_STORE,
    COMPLETED_SESSIONS_STORE,
  ] as const) {
    if (!database.objectStoreNames.contains(store)) {
      database.close()
      throw new Error(`IndexedDB schema is missing required store: ${store}`)
    }
  }

  return new IndexedDbWorkoutStorageDriver(database)
}
