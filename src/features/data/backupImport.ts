import type { CompletedWorkoutState } from '../workout/model/workoutState'
import {
  WorkoutStorage,
  type CompletedSessionMergeResult,
} from '../../storage/workoutStorage'
import { parseBackupDocument } from './backupFormat'

export type SessionImportResult = Readonly<{
  sessionsAdded: number
  duplicatesSkipped: number
  conflictsLeftUnchanged: number
  conflictSessionIds: readonly string[]
}>

type ImportWorkoutStorage = Readonly<{
  mergeCompletedSessions: (
    sessions: readonly CompletedWorkoutState[],
  ) => Promise<CompletedSessionMergeResult>
  close: () => void
}>

type BackupImportDependencies = Readonly<{
  openWorkoutStorage?: () => Promise<ImportWorkoutStorage>
}>

type NativeBackupImportDependencies = BackupImportDependencies &
  Readonly<{
    selectFile?: () => Promise<File | null>
  }>

function toSessionImportResult(
  result: CompletedSessionMergeResult,
): SessionImportResult {
  return {
    sessionsAdded: result.addedSessionIds.length,
    duplicatesSkipped: result.duplicateSessionIds.length,
    conflictsLeftUnchanged: result.conflictSessionIds.length,
    conflictSessionIds: result.conflictSessionIds,
  }
}

export async function importBackupSessions(
  documentText: string,
  dependencies: BackupImportDependencies = {},
): Promise<SessionImportResult> {
  const backup = parseBackupDocument(documentText)
  const openWorkoutStorage =
    dependencies.openWorkoutStorage ?? (() => WorkoutStorage.open())
  const workoutStorage = await openWorkoutStorage()

  try {
    return toSessionImportResult(
      await workoutStorage.mergeCompletedSessions(backup.sessions),
    )
  } finally {
    workoutStorage.close()
  }
}

export async function importBackupFile(
  file: File,
  dependencies: BackupImportDependencies = {},
) {
  return importBackupSessions(await file.text(), dependencies)
}

export function selectBackupImportFile(): Promise<File | null> {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.hidden = true
  document.body.append(input)

  return new Promise((resolve) => {
    const finish = (file: File | null) => {
      input.removeEventListener('change', onChange)
      input.removeEventListener('cancel', onCancel)
      input.remove()
      resolve(file)
    }
    const onChange = () => finish(input.files?.[0] ?? null)
    const onCancel = () => finish(null)

    input.addEventListener('change', onChange, { once: true })
    input.addEventListener('cancel', onCancel, { once: true })
    input.click()
  })
}

export async function importBackupFromNativeFileInput(
  dependencies: NativeBackupImportDependencies = {},
): Promise<SessionImportResult | null> {
  const selectFile = dependencies.selectFile ?? selectBackupImportFile
  const file = await selectFile()
  if (file === null) {
    return null
  }

  return importBackupFile(file, dependencies)
}

export function formatSessionImportSummary(result: SessionImportResult) {
  return [
    'Import complete',
    '',
    `${result.sessionsAdded} sessions added`,
    `${result.duplicatesSkipped} duplicates skipped`,
    `${result.conflictsLeftUnchanged} conflicts left unchanged`,
  ].join('\n')
}
