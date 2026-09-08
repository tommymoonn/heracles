import type { CompletedWorkoutState } from '../workout/model/workoutState'
import {
  SettingsStorage,
  type AppSettings,
} from '../../storage/settingsStorage'
import { WorkoutStorage } from '../../storage/workoutStorage'
import { parseBackupDocument } from './backupFormat'
import { selectBackupImportFile } from './backupImport'

type RestoreWorkoutStorage = Readonly<{
  replaceAllWorkoutData: (
    sessions: readonly CompletedWorkoutState[],
  ) => Promise<void>
  close: () => void
}>

type RestoreSettingsStorage = Readonly<{
  captureRollbackSnapshot: () => string | null
  replace: (settings: AppSettings | null) => void
  restoreRollbackSnapshot: (snapshot: string | null) => void
}>

export type BackupRestoreMutationLifecycle = Readonly<{
  beforeMutation?: () => void | Promise<void>
}>

type BackupRestoreDependencies = BackupRestoreMutationLifecycle &
  Readonly<{
    confirmRestore?: () => boolean | Promise<boolean>
    openWorkoutStorage?: () => Promise<RestoreWorkoutStorage>
    settingsStorage?: RestoreSettingsStorage
  }>

type NativeBackupRestoreDependencies = BackupRestoreDependencies &
  Readonly<{
    selectFile?: () => Promise<File | null>
  }>

export class BackupRestoreRollbackError extends Error {
  readonly restoreCause: unknown
  readonly rollbackCause: unknown

  constructor(restoreCause: unknown, rollbackCause: unknown) {
    super('Backup restore failed and previous settings could not be restored', {
      cause: restoreCause,
    })
    this.name = 'BackupRestoreRollbackError'
    this.restoreCause = restoreCause
    this.rollbackCause = rollbackCause
  }
}

export function confirmFullBackupRestore() {
  return window.confirm(
    [
      'Restore backup?',
      '',
      'This replaces saved sessions and settings and discards any unfinished workout. This cannot be undone.',
    ].join('\n'),
  )
}

export async function restoreBackup(
  documentText: string,
  dependencies: BackupRestoreDependencies = {},
) {
  const backup = parseBackupDocument(documentText)
  const confirmRestore = dependencies.confirmRestore ?? confirmFullBackupRestore

  if (!(await confirmRestore())) {
    return null
  }

  await dependencies.beforeMutation?.()

  const openWorkoutStorage =
    dependencies.openWorkoutStorage ?? (() => WorkoutStorage.open())
  const settingsStorage = dependencies.settingsStorage ?? new SettingsStorage()
  const workoutStorage = await openWorkoutStorage()

  try {
    const settingsSnapshot = settingsStorage.captureRollbackSnapshot()
    settingsStorage.replace(backup.settings)

    try {
      await workoutStorage.replaceAllWorkoutData(backup.sessions)
    } catch (restoreCause) {
      try {
        settingsStorage.restoreRollbackSnapshot(settingsSnapshot)
      } catch (rollbackCause) {
        throw new BackupRestoreRollbackError(restoreCause, rollbackCause)
      }
      throw restoreCause
    }

    return { sessionCount: backup.sessions.length } as const
  } finally {
    workoutStorage.close()
  }
}

export async function restoreBackupFile(
  file: File,
  dependencies: BackupRestoreDependencies = {},
) {
  return restoreBackup(await file.text(), dependencies)
}

export async function restoreBackupFromNativeFileInput(
  dependencies: NativeBackupRestoreDependencies = {},
) {
  const selectFile = dependencies.selectFile ?? selectBackupImportFile
  const file = await selectFile()
  if (file === null) {
    return null
  }

  return restoreBackupFile(file, dependencies)
}
