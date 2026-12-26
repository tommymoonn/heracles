import { SettingsStorage } from '../../storage/settingsStorage'
import { withWorkoutStorage } from '../../storage/workoutStorage'
import { createBackupDocument } from './backupFormat'

/** heracles-backup-20260115T100000Z.json */
function backupFilename(date: Date) {
  const stamp = date.toISOString().replace(/\.\d+|[-:]/g, '')
  return `heracles-backup-${stamp}.json`
}

function download(documentText: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([documentText], { type: 'application/json;charset=utf-8' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.hidden = true
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function exportBackup() {
  const sessions = await withWorkoutStorage((storage) =>
    storage.listCompletedSessions(),
  )
  const filename = backupFilename(new Date())
  download(
    createBackupDocument(sessions, new SettingsStorage().load()),
    filename,
  )
  return { filename, sessionCount: sessions.length }
}
