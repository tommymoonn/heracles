import { parseCompletedWorkout, parseRecord } from '../../storage/parseWorkout'
import {
  parseSettings,
  saveSettings,
  type AppSettings,
} from '../../storage/settingsStorage'
import { loadSessions, replaceSessions } from '../../storage/workoutStorage'
import { preferences } from '../settings/preferences.svelte'
import type { CompletedWorkoutState } from '../workout/model/workoutState'

const FORMAT = 'heracles-backup'
const VERSION = 2

export type Backup = Readonly<{
  sessions: readonly CompletedWorkoutState[]
  /** Null when the defaults were never changed. */
  settings: AppSettings | null
}>

function parseBackup(text: string): Backup {
  const { format, version, sessions, settings } = parseRecord(JSON.parse(text))
  if (format !== FORMAT || version !== VERSION || !Array.isArray(sessions)) {
    throw new Error('Not a backup this version can read')
  }
  return {
    sessions: sessions.map(parseCompletedWorkout),
    settings: settings === null ? null : parseSettings(settings),
  }
}

function pickFile() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.hidden = true
  document.body.append(input)

  return new Promise<File | null>((resolve) => {
    const finish = () => {
      input.remove()
      resolve(input.files?.[0] ?? null)
    }
    input.addEventListener('change', finish)
    input.addEventListener('cancel', finish)
    input.click()
  })
}

/** Null when the user picks no file. */
export async function pickBackup() {
  const file = await pickFile()
  return file && parseBackup(await file.text())
}

function download(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/json' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export async function exportBackup() {
  const { sessions, unreadable } = await loadSessions()
  const document = {
    format: FORMAT,
    version: VERSION,
    sessions,
    settings: preferences.settings,
  }
  // heracles-backup-20260115T100000Z.json
  const stamp = new Date().toISOString().replace(/\.\d+|[-:]/g, '')
  const filename = `heracles-backup-${stamp}.json`
  download(`${JSON.stringify(document, null, 2)}\n`, filename)
  return { filename, sessionCount: sessions.length, unreadable }
}

/** All of it or nothing: without the sessions, the settings go back too. */
export async function restoreBackup({ sessions, settings }: Backup) {
  const undoSettings = saveSettings(settings)
  try {
    await replaceSessions(sessions)
  } catch (error) {
    undoSettings()
    throw error
  }
}
