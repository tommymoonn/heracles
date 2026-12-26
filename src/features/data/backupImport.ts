import { withWorkoutStorage } from '../../storage/workoutStorage'
import { parseBackupDocument } from './backupFormat'
import { selectBackupFile } from './selectBackupFile'

/** Adds the sessions of a file the user picks. Null when they pick none. */
export async function importBackup() {
  const file = await selectBackupFile()
  if (!file) return null

  const { sessions } = parseBackupDocument(await file.text())
  return withWorkoutStorage((storage) =>
    storage.mergeCompletedSessions(sessions),
  )
}
