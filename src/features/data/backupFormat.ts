import type { CompletedWorkoutState } from '../workout/model/workoutState'
import {
  validateAppSettings,
  type AppSettings,
} from '../../storage/settingsStorage'
import { PersistedDataError } from '../../storage/storageErrors'
import {
  deserializeCompletedSession,
  serializeCompletedSession,
} from '../../storage/workoutSerialization'

export const BACKUP_FORMAT = 'heracles-backup'
export const BACKUP_VERSION = 2

export type HeraclesBackupV2 = Readonly<{
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  sessions: readonly Record<string, unknown>[]
  settings: AppSettings | null
}>

export type ParsedHeraclesBackupV2 = Readonly<{
  sessions: readonly CompletedWorkoutState[]
  settings: AppSettings | null
}>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateUniqueSessionIds(
  sessions: readonly CompletedWorkoutState[],
  message: string,
) {
  const ids = new Set<string>()
  for (const session of sessions) {
    if (ids.has(session.session.id)) {
      throw new PersistedDataError(message)
    }
    ids.add(session.session.id)
  }
}

function compareStableIds(
  first: CompletedWorkoutState,
  second: CompletedWorkoutState,
) {
  if (first.session.id < second.session.id) return -1
  if (first.session.id > second.session.id) return 1
  return 0
}

function validateAndSerializeSessions(
  sessions: readonly CompletedWorkoutState[],
): readonly Record<string, unknown>[] {
  const validated = sessions.map((session) =>
    deserializeCompletedSession(serializeCompletedSession(session)),
  )

  validateUniqueSessionIds(
    validated,
    'Backup source contains duplicate completed-session identifiers',
  )

  return [...validated]
    .sort(compareStableIds)
    .map((session) => serializeCompletedSession(session))
}

export function createBackupDocument(
  sessions: readonly CompletedWorkoutState[],
  settings: AppSettings | null,
) {
  const envelope: HeraclesBackupV2 = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    sessions: validateAndSerializeSessions(sessions),
    settings: settings === null ? null : validateAppSettings(settings),
  }

  return `${JSON.stringify(envelope, null, 2)}\n`
}

export function parseBackupDocument(
  documentText: string,
): ParsedHeraclesBackupV2 {
  let parsed: unknown
  try {
    parsed = JSON.parse(documentText)
  } catch (error) {
    throw new PersistedDataError('Backup file is not valid JSON', {
      cause: error,
    })
  }

  if (!isRecord(parsed)) {
    throw new PersistedDataError('Backup envelope must be an object')
  }

  const expectedKeys = ['format', 'sessions', 'settings', 'version']
  const actualKeys = Object.keys(parsed).sort()
  if (
    actualKeys.length !== expectedKeys.length ||
    actualKeys.some((key, index) => key !== expectedKeys[index])
  ) {
    throw new PersistedDataError('Backup envelope has an unexpected shape')
  }

  if (parsed.format !== BACKUP_FORMAT) {
    throw new PersistedDataError('Backup format is not supported')
  }
  if (parsed.version !== BACKUP_VERSION) {
    throw new PersistedDataError('Backup version is not supported')
  }
  if (!Array.isArray(parsed.sessions)) {
    throw new PersistedDataError('Backup sessions must be an array')
  }

  const sessions = parsed.sessions.map((session) =>
    deserializeCompletedSession(session),
  )
  validateUniqueSessionIds(
    sessions,
    'Backup contains duplicate completed-session identifiers',
  )

  const settings =
    parsed.settings === null ? null : validateAppSettings(parsed.settings)

  return { sessions, settings }
}
