export const DATABASE_NAME = 'heracles'
export const DATABASE_SCHEMA_VERSION = 2

export const ACTIVE_WORKOUT_STORE = 'active-workout'
export const COMPLETED_SESSIONS_STORE = 'completed-sessions'

export type WorkoutStoreName =
  typeof ACTIVE_WORKOUT_STORE | typeof COMPLETED_SESSIONS_STORE

export type MigrationSchema = Readonly<{
  hasObjectStore: (name: WorkoutStoreName) => boolean
  createObjectStore: (name: WorkoutStoreName) => void
  resetObjectStore: (name: WorkoutStoreName) => void
}>

export type DatabaseMigration = Readonly<{
  version: number
  migrate: (schema: MigrationSchema) => void
}>

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 1,
    migrate: (schema) => {
      if (!schema.hasObjectStore(ACTIVE_WORKOUT_STORE)) {
        schema.createObjectStore(ACTIVE_WORKOUT_STORE)
      }
      if (!schema.hasObjectStore(COMPLETED_SESSIONS_STORE)) {
        schema.createObjectStore(COMPLETED_SESSIONS_STORE)
      }
    },
  },
  {
    version: 2,
    migrate: (schema) => {
      // Pre-release v1 persisted a misleading rest-labelled timing field.
      // Reset only workout stores so incompatible records cannot surface at
      // startup; settings live outside this IndexedDB database.
      schema.resetObjectStore(ACTIVE_WORKOUT_STORE)
      schema.resetObjectStore(COMPLETED_SESSIONS_STORE)
    },
  },
]

export function runDatabaseMigrations(
  schema: MigrationSchema,
  fromVersion: number,
  toVersion: number,
  migrations: readonly DatabaseMigration[] = DATABASE_MIGRATIONS,
) {
  if (
    !Number.isInteger(fromVersion) ||
    !Number.isInteger(toVersion) ||
    fromVersion < 0 ||
    toVersion < fromVersion
  ) {
    throw new Error(
      `Invalid database migration range: ${fromVersion} -> ${toVersion}`,
    )
  }

  for (let version = fromVersion + 1; version <= toVersion; version += 1) {
    const migration = migrations.find(
      (candidate) => candidate.version === version,
    )
    if (!migration) {
      throw new Error(`Missing database migration for version ${version}`)
    }
    migration.migrate(schema)
  }
}
