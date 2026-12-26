import { SettingsStorage } from '../../storage/settingsStorage'
import { withWorkoutStorage } from '../../storage/workoutStorage'
import { parseBackupDocument } from './backupFormat'
import { selectBackupFile } from './selectBackupFile'

const QUESTION = [
  'Restore backup?',
  '',
  'This replaces saved sessions and settings and discards any unfinished workout. This cannot be undone.',
].join('\n')

/**
 * Replaces everything with a file the user picks. Resolves to whether it did;
 * they can still decide against it. `stopWriters` runs once they have not.
 */
export async function restoreBackup(stopWriters: () => Promise<void>) {
  const file = await selectBackupFile()
  if (!file) return false
  const backup = parseBackupDocument(await file.text())
  if (!window.confirm(QUESTION)) return false

  await stopWriters()

  await withWorkoutStorage(async (workoutStorage) => {
    const settingsStorage = new SettingsStorage()
    const snapshot = settingsStorage.captureRollbackSnapshot()
    settingsStorage.replace(backup.settings)
    try {
      await workoutStorage.replaceAllWorkoutData(backup.sessions)
    } catch (error) {
      // The sessions are written all or none. The settings go with them.
      settingsStorage.restoreRollbackSnapshot(snapshot)
      throw error
    }
  })
  return true
}
