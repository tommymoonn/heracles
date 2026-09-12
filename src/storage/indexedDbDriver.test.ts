import { describe, expect, it } from 'vitest'

import { openIndexedDbDriver } from './indexedDbDriver'
import {
  ACTIVE_WORKOUT_STORE,
  COMPLETED_SESSIONS_STORE,
  DATABASE_SCHEMA_VERSION,
} from './indexedDbSchema'

class FixtureDatabase extends EventTarget {
  readonly stores = new Set<string>()
  readonly resets: string[] = []
  closed = false

  get objectStoreNames() {
    return {
      contains: (name: string) => this.stores.has(name),
    } as DOMStringList
  }

  createObjectStore(name: string) {
    this.stores.add(name)
    return {} as IDBObjectStore
  }

  deleteObjectStore(name: string) {
    this.resets.push(name)
    this.stores.delete(name)
  }

  close() {
    this.closed = true
  }
}

class FixtureOpenRequest extends EventTarget {
  result!: IDBDatabase
  error: DOMException | null = null
}

class FixtureFactory {
  requestedName: string | null = null
  requestedVersion: number | null = null
  readonly database = new FixtureDatabase()

  open(name: string, version?: number) {
    this.requestedName = name
    this.requestedVersion = version ?? null
    const request = new FixtureOpenRequest()

    queueMicrotask(() => {
      request.result = this.database as unknown as IDBDatabase
      const upgrade = new Event('upgradeneeded')
      Object.defineProperties(upgrade, {
        oldVersion: { value: 0 },
        newVersion: { value: version ?? null },
      })
      request.dispatchEvent(upgrade)
      request.dispatchEvent(new Event('success'))
    })

    return request as unknown as IDBOpenDBRequest
  }
}

describe('IndexedDB driver opening', () => {
  it('opens schema version 2 and applies the fresh-database reset migration', async () => {
    const factory = new FixtureFactory()

    const driver = await openIndexedDbDriver(
      factory as unknown as IDBFactory,
      'heracles-fixture',
    )

    expect(factory.requestedName).toBe('heracles-fixture')
    expect(factory.requestedVersion).toBe(DATABASE_SCHEMA_VERSION)
    expect([...factory.database.stores].sort()).toEqual([
      ACTIVE_WORKOUT_STORE,
      COMPLETED_SESSIONS_STORE,
    ])
    expect(factory.database.resets).toEqual([
      ACTIVE_WORKOUT_STORE,
      COMPLETED_SESSIONS_STORE,
    ])

    driver.close()
    expect(factory.database.closed).toBe(true)
  })
})
