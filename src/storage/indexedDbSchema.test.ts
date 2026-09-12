import { describe, expect, it } from 'vitest'

import {
  DATABASE_SCHEMA_VERSION,
  runDatabaseMigrations,
  type DatabaseMigration,
  type MigrationSchema,
} from './indexedDbSchema'

describe('IndexedDB schema migrations', () => {
  it('creates an empty version 2 workout schema for a fresh database', () => {
    const stores = new Set<string>()
    const contents = new Map<string, unknown[]>([
      ['settings', [{ theme: 'dark' }]],
    ])
    const schema: MigrationSchema = {
      hasObjectStore: (name) => stores.has(name),
      createObjectStore: (name) => {
        stores.add(name)
        contents.set(name, [])
      },
      resetObjectStore: (name) => {
        stores.delete(name)
        contents.delete(name)
        stores.add(name)
        contents.set(name, [])
      },
    }

    runDatabaseMigrations(schema, 0, DATABASE_SCHEMA_VERSION)

    expect(DATABASE_SCHEMA_VERSION).toBe(2)
    expect([...stores].sort()).toEqual(['active-workout', 'completed-sessions'])
    expect(contents.get('active-workout')).toEqual([])
    expect(contents.get('completed-sessions')).toEqual([])
    expect(contents.get('settings')).toEqual([{ theme: 'dark' }])
  })

  it('resets incompatible version 1 workout data without touching settings', () => {
    const stores = new Set<string>(['active-workout', 'completed-sessions'])
    const contents = new Map<string, unknown[]>([
      ['active-workout', [{ status: 'resting' }]],
      ['completed-sessions', [{ status: 'completed' }]],
    ])
    const settings = new Map([['heracles:settings', '{"theme":"dark"}']])
    const schema: MigrationSchema = {
      hasObjectStore: (name) => stores.has(name),
      createObjectStore: (name) => {
        stores.add(name)
        contents.set(name, [])
      },
      resetObjectStore: (name) => {
        stores.delete(name)
        contents.delete(name)
        stores.add(name)
        contents.set(name, [])
      },
    }

    runDatabaseMigrations(schema, 1, 2)

    expect([...stores].sort()).toEqual(['active-workout', 'completed-sessions'])
    expect(contents.get('active-workout')).toEqual([])
    expect(contents.get('completed-sessions')).toEqual([])
    expect(settings.get('heracles:settings')).toBe('{"theme":"dark"}')
  })

  it('runs fixture migrations in strict version order from an older schema', () => {
    const applied: number[] = []
    const schema: MigrationSchema = {
      hasObjectStore: () => false,
      createObjectStore: () => undefined,
      resetObjectStore: () => undefined,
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
      resetObjectStore: () => undefined,
    }

    expect(() =>
      runDatabaseMigrations(schema, 1, 3, [
        { version: 3, migrate: () => undefined },
      ]),
    ).toThrow('Missing database migration for version 2')
  })
})
