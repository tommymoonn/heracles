import { describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
} from '../workout/model/workoutState'
import {
  SettingsStorage,
  type AppSettings,
} from '../../storage/settingsStorage'
import { serializeCompletedSession } from '../../storage/workoutSerialization'
import { BACKUP_FORMAT, BACKUP_VERSION } from './backupFormat'
import {
  formatSessionImportSummary,
  importBackupFromNativeFileInput,
  importBackupSessions,
  selectBackupImportFile,
} from './backupImport'

const settings: AppSettings = {
  defaultRestDurationMs: 120_000,
  restSoundEnabled: false,
  repeatRestAlertEnabled: true,
  theme: 'dark',
  confirmLowRiskDestructiveActions: false,
}

function completedSession(
  id: string,
  startedAtMs: number,
  finishedAtMs: number,
): CompletedWorkoutState {
  let state = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: id,
    atMs: startedAtMs,
  })
  state = transitionWorkout(state, {
    type: 'finishRequested',
    atMs: finishedAtMs,
  })
  state = transitionWorkout(state, { type: 'sessionSaved' })

  if (state.status !== 'completed') {
    throw new Error('Expected completed workout fixture')
  }

  return state
}

function backupDocument(sessions: readonly CompletedWorkoutState[]) {
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    sessions: sessions.map(serializeCompletedSession),
    settings,
  })
}

describe('best-effort session import', () => {
  it.each([1, BACKUP_VERSION + 1])(
    'rejects unsupported backup version %s before opening mutable storage',
    async (version) => {
      const openWorkoutStorage = vi.fn()
      const documentText = JSON.stringify({
        format: BACKUP_FORMAT,
        version,
        sessions: [],
        settings,
      })

      await expect(
        importBackupSessions(documentText, { openWorkoutStorage }),
      ).rejects.toThrow()

      expect(openWorkoutStorage).not.toHaveBeenCalled()
    },
  )

  it('validates every imported session before opening mutable storage', async () => {
    const valid = serializeCompletedSession(
      completedSession('valid-session', 1_000, 4_000),
    )
    const invalid = serializeCompletedSession(
      completedSession('invalid-session', 5_000, 8_000),
    )
    invalid.finishedAtMs = 4_000
    const openWorkoutStorage = vi.fn()

    await expect(
      importBackupSessions(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          sessions: [valid, invalid],
          settings,
        }),
        { openWorkoutStorage },
      ),
    ).rejects.toThrow()

    expect(openWorkoutStorage).not.toHaveBeenCalled()
  })

  it('merges completed sessions only and returns accurate result counts', async () => {
    const imported = [
      completedSession('new-session', 1_000, 4_000),
      completedSession('duplicate-session', 5_000, 8_000),
      completedSession('conflict-session', 9_000, 12_000),
    ]
    const mergeCompletedSessions = vi.fn(async () => ({
      addedSessionIds: ['new-session'],
      duplicateSessionIds: ['duplicate-session'],
      conflictSessionIds: ['conflict-session'],
    }))
    const close = vi.fn()

    const result = await importBackupSessions(backupDocument(imported), {
      openWorkoutStorage: vi.fn(async () => ({
        mergeCompletedSessions,
        close,
      })),
    })

    expect(mergeCompletedSessions).toHaveBeenCalledWith(imported)
    expect(result).toEqual({
      sessionsAdded: 1,
      duplicatesSkipped: 1,
      conflictsLeftUnchanged: 1,
      conflictSessionIds: ['conflict-session'],
    })
    expect(close).toHaveBeenCalledOnce()
  })

  it('does not replace persisted settings during ordinary Import', async () => {
    const settingsStorage = new SettingsStorage()
    const localSettings: AppSettings = {
      ...settings,
      theme: 'light',
      defaultRestDurationMs: 45_000,
    }
    settingsStorage.save(localSettings)

    await importBackupSessions(backupDocument([]), {
      openWorkoutStorage: vi.fn(async () => ({
        mergeCompletedSessions: vi.fn(async () => ({
          addedSessionIds: [],
          duplicateSessionIds: [],
          conflictSessionIds: [],
        })),
        close: vi.fn(),
      })),
    })

    expect(settingsStorage.load()).toEqual(localSettings)
    settingsStorage.clear()
  })

  it('provides the concise result copy required by the Import flow', () => {
    expect(
      formatSessionImportSummary({
        sessionsAdded: 42,
        duplicatesSkipped: 18,
        conflictsLeftUnchanged: 2,
        conflictSessionIds: ['a', 'b'],
      }),
    ).toBe(
      'Import complete\n\n42 sessions added\n18 duplicates skipped\n2 conflicts left unchanged',
    )
  })
})

describe('native backup file selection', () => {
  it('uses a native JSON file input and cleans it up after selection', async () => {
    const click = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(function (this: HTMLInputElement) {
        const file = new File(['{}'], 'backup.json', {
          type: 'application/json',
        })
        Object.defineProperty(this, 'files', {
          configurable: true,
          value: [file],
        })
        this.dispatchEvent(new Event('change'))
      })

    const file = await selectBackupImportFile()

    expect(file?.name).toBe('backup.json')
    expect(click).toHaveBeenCalledOnce()
    expect(document.querySelector('input[type="file"]')).toBeNull()
    click.mockRestore()
  })

  it('imports the selected native backup file through the validated session merge path', async () => {
    const mergeCompletedSessions = vi.fn(async () => ({
      addedSessionIds: ['native-session'],
      duplicateSessionIds: [],
      conflictSessionIds: [],
    }))
    const file = new File(
      [backupDocument([completedSession('native-session', 1_000, 4_000)])],
      'heracles-backup.json',
      { type: 'application/json' },
    )

    await expect(
      importBackupFromNativeFileInput({
        selectFile: vi.fn(async () => file),
        openWorkoutStorage: vi.fn(async () => ({
          mergeCompletedSessions,
          close: vi.fn(),
        })),
      }),
    ).resolves.toMatchObject({ sessionsAdded: 1 })
    expect(mergeCompletedSessions).toHaveBeenCalledOnce()
  })

  it('does not open storage when native file selection is cancelled', async () => {
    const openWorkoutStorage = vi.fn()

    await expect(
      importBackupFromNativeFileInput({
        selectFile: vi.fn(async () => null),
        openWorkoutStorage,
      }),
    ).resolves.toBeNull()
    expect(openWorkoutStorage).not.toHaveBeenCalled()
  })

  it('returns null and cleans up when the native file picker is cancelled', async () => {
    const click = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(function (this: HTMLInputElement) {
        this.dispatchEvent(new Event('cancel'))
      })

    await expect(selectBackupImportFile()).resolves.toBeNull()
    expect(document.querySelector('input[type="file"]')).toBeNull()
    click.mockRestore()
  })
})
