import type { CompletedWorkoutState } from '../workout/model/workoutState'
import {
  SettingsStorage,
  validateAppSettings,
  type AppSettings,
} from '../../storage/settingsStorage'
import { PersistedDataError } from '../../storage/storageErrors'
import {
  deserializeCompletedSession,
  serializeCompletedSession,
} from '../../storage/workoutSerialization'
import { WorkoutStorage } from '../../storage/workoutStorage'

export const BACKUP_FORMAT = 'heracles-backup'
export const BACKUP_VERSION = 1

export type HeraclesBackupV1 = Readonly<{
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  sessions: readonly Record<string, unknown>[]
  settings: AppSettings | null
}>

type BackupWorkoutReader = Readonly<{
  listCompletedSessions: () => Promise<CompletedWorkoutState[]>
  close: () => void
}>

type BackupSettingsReader = Readonly<{
  load: () => AppSettings | null
}>

type BackupExportDependencies = Readonly<{
  openWorkoutStorage?: () => Promise<BackupWorkoutReader>
  settingsStorage?: BackupSettingsReader
  download?: (documentText: string, filename: string) => void
  now?: () => Date
}>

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

  const ids = new Set<string>()
  for (const session of validated) {
    if (ids.has(session.session.id)) {
      throw new PersistedDataError(
        'Backup source contains duplicate completed-session identifiers',
      )
    }
    ids.add(session.session.id)
  }

  return [...validated]
    .sort(compareStableIds)
    .map((session) => serializeCompletedSession(session))
}

export function createBackupDocument(
  sessions: readonly CompletedWorkoutState[],
  settings: AppSettings | null,
) {
  const envelope: HeraclesBackupV1 = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    sessions: validateAndSerializeSessions(sessions),
    settings: settings === null ? null : validateAppSettings(settings),
  }

  return `${JSON.stringify(envelope, null, 2)}\n`
}

function pad2(value: number) {
  return String(value).padStart(2, '0')
}

export function formatBackupFilename(date: Date) {
  if (!Number.isFinite(date.getTime())) {
    throw new RangeError('Backup timestamp must be a valid date')
  }

  const stamp = [
    String(date.getUTCFullYear()).padStart(4, '0'),
    pad2(date.getUTCMonth() + 1),
    pad2(date.getUTCDate()),
    'T',
    pad2(date.getUTCHours()),
    pad2(date.getUTCMinutes()),
    pad2(date.getUTCSeconds()),
    'Z',
  ].join('')

  return `heracles-backup-${stamp}.json`
}

export function downloadBackupDocument(documentText: string, filename: string) {
  const blob = new Blob([documentText], {
    type: 'application/json;charset=utf-8',
  })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = objectUrl
  anchor.download = filename
  anchor.hidden = true
  document.body.append(anchor)

  try {
    anchor.click()
  } finally {
    anchor.remove()
    URL.revokeObjectURL(objectUrl)
  }
}

export async function exportBackup(
  dependencies: BackupExportDependencies = {},
) {
  const openWorkoutStorage =
    dependencies.openWorkoutStorage ?? (() => WorkoutStorage.open())
  const settingsStorage = dependencies.settingsStorage ?? new SettingsStorage()
  const download = dependencies.download ?? downloadBackupDocument
  const now = dependencies.now ?? (() => new Date())
  const workoutStorage = await openWorkoutStorage()

  try {
    const sessions = await workoutStorage.listCompletedSessions()
    const settings = settingsStorage.load()
    const documentText = createBackupDocument(sessions, settings)
    const filename = formatBackupFilename(now())

    download(documentText, filename)

    return {
      filename,
      sessionCount: sessions.length,
    } as const
  } finally {
    workoutStorage.close()
  }
}
