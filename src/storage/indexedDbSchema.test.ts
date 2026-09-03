import { describe, expect, it } from 'vitest'

import {
  DATABASE_SCHEMA_VERSION,
  runDatabaseMigrations,
  type DatabaseMigration,
  type MigrationSchema,
} from './indexedDbSchema'

describe('IndexedDB schema migrations', () => {
  it('creates the version 1 stores for a fresh database', () => {
    const stores = new Set<string>()
    const schema: MigrationSchema = {
      hasObjectStore: (name) => stores.has(name),
      createObjectStore: (name) => {
        stores.add(name)
      },
    }

    runDatabaseMigrations(schema, 0, DATABASE_SCHEMA_VERSION)

    expect(DATABASE_SCHEMA_VERSION).toBe(1)
    expect([...stores].sort()).toEqual(['active-workout', 'completed-sessions'])
  })

  it('runs fixture migrations in strict version order from an older schema', () => {
    const applied: number[] = []
    const schema: MigrationSchema = {
      hasObjectStore: () => false,
      createObjectStore: () => undefined,
    }
    const migrations: readonly DatabaseMigration[] = [
      { version: 2, migrate: () => applied.push(2) },
      { version: 3, migrate: () => applied.push(3) },
    ]

    runDatabaseMigrations(schema, 1, 3, migrations)

    expect(applied).toEqual([2, 3])
  })

  it('rejects a migration gap instead of guessing schema normalization', () => {
    const schema: MigrationSchema = {
      hasObjectStore: () => false,
      createObjectStore: () => undefined,
    }

    expect(() =>
      runDatabaseMigrations(schema, 1, 3, [
        { version: 3, migrate: () => undefined },
      ]),
    ).toThrow('Missing database migration for version 2')
  })
})
