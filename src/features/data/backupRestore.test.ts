import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
} from '../workout/model/workoutState'
import {
  SettingsStorage,
  type AppSettings,
} from '../../storage/settingsStorage'
import { createBackupDocument } from './backupFormat'
import {
  BackupRestoreRollbackError,
  restoreBackup,
  restoreBackupFromNativeFileInput,
} from './backupRestore'

const importedSettings: AppSettings = {
  defaultRestDurationMs: 120_000,
  restSoundEnabled: false,
  repeatRestAlertEnabled: true,
  theme: 'dark',
  confirmLowRiskDestructiveActions: false,
}

const localSettings: AppSettings = {
  defaultRestDurationMs: 45_000,
  restSoundEnabled: true,
  repeatRestAlertEnabled: false,
  theme: 'light',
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

function backupDocument(
  sessions: readonly CompletedWorkoutState[] = [],
  settings: AppSettings | null = importedSettings,
) {
  return createBackupDocument(sessions, settings)
}

beforeEach(() => {
  localStorage.clear()
})

describe('full backup restore', () => {
  it('rejects v1 before confirmation or any mutation', async () => {
    const confirmRestore = vi.fn()
    const openWorkoutStorage = vi.fn()
    const settingsStorage = {
      captureRollbackSnapshot: vi.fn(),
      replace: vi.fn(),
      restoreRollbackSnapshot: vi.fn(),
    }
    const v1 = JSON.parse(backupDocument()) as Record<string, unknown>
    v1.version = 1

    await expect(
      restoreBackup(JSON.stringify(v1), {
        confirmRestore,
        openWorkoutStorage,
        settingsStorage,
      }),
    ).rejects.toThrow('Backup version is not supported')
    expect(confirmRestore).not.toHaveBeenCalled()
    expect(openWorkoutStorage).not.toHaveBeenCalled()
    expect(settingsStorage.replace).not.toHaveBeenCalled()
  })

  it('waits for existing writers before opening replacement storage', async () => {
    let release!: () => void
    const drained = new Promise<void>((resolve) => {
      release = resolve
    })
    const beforeMutation = vi.fn(() => drained)
    const replaceAllWorkoutData = vi.fn(async () => {})
    const openWorkoutStorage = vi.fn(async () => ({
      replaceAllWorkoutData,
      close: vi.fn(),
    }))
    const settingsStorage = new SettingsStorage(localStorage)
    settingsStorage.save(localSettings)
    const restoring = restoreBackup(backupDocument(), {
      confirmRestore: () => true,
      beforeMutation,
      openWorkoutStorage,
      settingsStorage,
    })
    await Promise.resolve()
    expect(beforeMutation).toHaveBeenCalledOnce()
    expect(openWorkoutStorage).not.toHaveBeenCalled()
    expect(settingsStorage.load()).toEqual(localSettings)
    release()
    await expect(restoring).resolves.toEqual({ sessionCount: 0 })
    expect(replaceAllWorkoutData).toHaveBeenCalledOnce()
  })

  it('does not stop writers for invalid or cancelled restores', async () => {
    const beforeMutation = vi.fn()
    const dependencies = { beforeMutation, confirmRestore: () => false }
    await expect(restoreBackup('invalid', dependencies)).rejects.toThrow()
    await expect(
      restoreBackup(backupDocument(), dependencies),
    ).resolves.toBeNull()
    await expect(
      restoreBackupFromNativeFileInput({
        ...dependencies,
        selectFile: async () => null,
      }),
    ).resolves.toBeNull()
    expect(beforeMutation).not.toHaveBeenCalled()
  })

  it('does not replace data if stopping existing writers fails', async () => {
    const openWorkoutStorage = vi.fn()
    await expect(
      restoreBackup(backupDocument(), {
        confirmRestore: () => true,
        beforeMutation: async () => {
          throw new Error('drain failed')
        },
        openWorkoutStorage,
      }),
    ).rejects.toThrow('drain failed')
    expect(openWorkoutStorage).not.toHaveBeenCalled()
  })

  it('closes storage if capturing the settings rollback snapshot fails', async () => {
    const close = vi.fn()
    const replaceAllWorkoutData = vi.fn()
    await expect(
      restoreBackup(backupDocument(), {
        confirmRestore: () => true,
        openWorkoutStorage: async () => ({ close, replaceAllWorkoutData }),
        settingsStorage: {
          captureRollbackSnapshot: () => {
            throw new Error('snapshot failed')
          },
          replace: vi.fn(),
          restoreRollbackSnapshot: vi.fn(),
        },
      }),
    ).rejects.toThrow('snapshot failed')
    expect(close).toHaveBeenCalledOnce()
    expect(replaceAllWorkoutData).not.toHaveBeenCalled()
  })

  it('validates the complete backup before confirmation or mutable storage access', async () => {
    const confirmRestore = vi.fn()
    const openWorkoutStorage = vi.fn()
    const settingsStorage = new SettingsStorage(localStorage)

    await expect(
      restoreBackup('{not-json', {
        confirmRestore,
        openWorkoutStorage,
        settingsStorage,
      }),
    ).rejects.toThrow()

    expect(confirmRestore).not.toHaveBeenCalled()
    expect(openWorkoutStorage).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
  })

  it('uses one native blocking confirmation when no confirmation dependency is supplied', async () => {
    const confirm = vi.fn(() => false)
    const openWorkoutStorage = vi.fn()
    Object.defineProperty(window, 'confirm', {
      configurable: true,
      value: confirm,
    })

    try {
      await expect(
        restoreBackup(backupDocument(), {
          openWorkoutStorage,
          settingsStorage: new SettingsStorage(localStorage),
        }),
      ).resolves.toBeNull()

      expect(confirm).toHaveBeenCalledOnce()
      expect(confirm).toHaveBeenCalledWith(
        expect.stringContaining('Restore backup?'),
      )
      expect(openWorkoutStorage).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(window, 'confirm')
    }
  })

  it('always requires confirmation even when lower-risk destructive confirmations are disabled', async () => {
    const settingsStorage = new SettingsStorage(localStorage)
    settingsStorage.save(localSettings)
    const confirmRestore = vi.fn(async () => false)
    const openWorkoutStorage = vi.fn()

    await expect(
      restoreBackup(backupDocument(), {
        confirmRestore,
        openWorkoutStorage,
        settingsStorage,
      }),
    ).resolves.toBeNull()

    expect(confirmRestore).toHaveBeenCalledOnce()
    expect(openWorkoutStorage).not.toHaveBeenCalled()
    expect(settingsStorage.load()).toEqual(localSettings)
  })

  it('replaces settings and workout data only after confirmation', async () => {
    const imported = [
      completedSession('restored-a', 1_000, 4_000),
      completedSession('restored-b', 5_000, 9_000),
    ]
    const settingsStorage = new SettingsStorage(localStorage)
    settingsStorage.save(localSettings)
    const replaceAllWorkoutData = vi.fn(async () => {})
    const close = vi.fn()

    await expect(
      restoreBackup(backupDocument(imported), {
        confirmRestore: vi.fn(async () => true),
        settingsStorage,
        openWorkoutStorage: vi.fn(async () => ({
          replaceAllWorkoutData,
          close,
        })),
      }),
    ).resolves.toEqual({ sessionCount: 2 })

    expect(settingsStorage.load()).toEqual(importedSettings)
    expect(replaceAllWorkoutData).toHaveBeenCalledWith(imported)
    expect(close).toHaveBeenCalledOnce()
  })

  it('clears persisted settings when the valid backup explicitly contains settings null', async () => {
    const settingsStorage = new SettingsStorage(localStorage)
    settingsStorage.save(localSettings)

    await restoreBackup(backupDocument([], null), {
      confirmRestore: vi.fn(async () => true),
      settingsStorage,
      openWorkoutStorage: vi.fn(async () => ({
        replaceAllWorkoutData: vi.fn(async () => {}),
        close: vi.fn(),
      })),
    })

    expect(settingsStorage.load()).toBeNull()
  })

  it('does not mutate workout data when settings replacement fails', async () => {
    const settingsFailure = new Error('settings replacement failed')
    const replaceAllWorkoutData = vi.fn()

    await expect(
      restoreBackup(backupDocument(), {
        confirmRestore: vi.fn(async () => true),
        settingsStorage: {
          captureRollbackSnapshot: vi.fn(() => 'prior-settings'),
          replace: vi.fn(() => {
            throw settingsFailure
          }),
          restoreRollbackSnapshot: vi.fn(),
        },
        openWorkoutStorage: vi.fn(async () => ({
          replaceAllWorkoutData,
          close: vi.fn(),
        })),
      }),
    ).rejects.toBe(settingsFailure)

    expect(replaceAllWorkoutData).not.toHaveBeenCalled()
  })

  it('rolls settings back if the atomic workout-data replacement fails', async () => {
    const settingsStorage = new SettingsStorage(localStorage)
    settingsStorage.save(localSettings)
    const replacementError = new Error('indexeddb replacement failed')

    await expect(
      restoreBackup(backupDocument(), {
        confirmRestore: vi.fn(async () => true),
        settingsStorage,
        openWorkoutStorage: vi.fn(async () => ({
          replaceAllWorkoutData: vi.fn(async () => {
            throw replacementError
          }),
          close: vi.fn(),
        })),
      }),
    ).rejects.toBe(replacementError)

    expect(settingsStorage.load()).toEqual(localSettings)
  })

  it('reports an explicit rollback failure instead of hiding a partial cross-storage restore', async () => {
    const restoreFailure = new Error('indexeddb replacement failed')
    const rollbackFailure = new Error('settings rollback failed')
    const settingsStorage = {
      captureRollbackSnapshot: vi.fn(() => 'previous-settings'),
      replace: vi.fn(),
      restoreRollbackSnapshot: vi.fn(() => {
        throw rollbackFailure
      }),
    }

    await expect(
      restoreBackup(backupDocument(), {
        confirmRestore: vi.fn(async () => true),
        settingsStorage,
        openWorkoutStorage: vi.fn(async () => ({
          replaceAllWorkoutData: vi.fn(async () => {
            throw restoreFailure
          }),
          close: vi.fn(),
        })),
      }),
    ).rejects.toMatchObject({
      name: 'BackupRestoreRollbackError',
      restoreCause: restoreFailure,
      rollbackCause: rollbackFailure,
    } satisfies Partial<BackupRestoreRollbackError>)
  })

  it('does not report success until the durable workout replacement has completed', async () => {
    let finishReplacement!: () => void
    const replacement = new Promise<void>((resolve) => {
      finishReplacement = resolve
    })
    const restore = restoreBackup(backupDocument(), {
      confirmRestore: vi.fn(async () => true),
      settingsStorage: new SettingsStorage(localStorage),
      openWorkoutStorage: vi.fn(async () => ({
        replaceAllWorkoutData: vi.fn(() => replacement),
        close: vi.fn(),
      })),
    })
    let settled = false
    void restore.then(() => {
      settled = true
    })

    await Promise.resolve()
    await Promise.resolve()
    expect(settled).toBe(false)

    finishReplacement()
    await expect(restore).resolves.toEqual({ sessionCount: 0 })
    expect(settled).toBe(true)
  })
})

describe('native full-restore entry point', () => {
  it('restores a selected valid backup through exactly one confirmation', async () => {
    const confirmRestore = vi.fn(async () => true)
    const replaceAllWorkoutData = vi.fn(async () => {})
    const file = new File(
      [backupDocument([completedSession('native-restore', 1_000, 4_000)])],
      'heracles-backup.json',
      { type: 'application/json' },
    )

    await expect(
      restoreBackupFromNativeFileInput({
        selectFile: vi.fn(async () => file),
        confirmRestore,
        settingsStorage: new SettingsStorage(localStorage),
        openWorkoutStorage: vi.fn(async () => ({
          replaceAllWorkoutData,
          close: vi.fn(),
        })),
      }),
    ).resolves.toEqual({ sessionCount: 1 })

    expect(confirmRestore).toHaveBeenCalledOnce()
    expect(replaceAllWorkoutData).toHaveBeenCalledOnce()
  })

  it('does not confirm or mutate when file selection is cancelled', async () => {
    const confirmRestore = vi.fn()
    const openWorkoutStorage = vi.fn()

    await expect(
      restoreBackupFromNativeFileInput({
        selectFile: vi.fn(async () => null),
        confirmRestore,
        openWorkoutStorage,
        settingsStorage: new SettingsStorage(localStorage),
      }),
    ).resolves.toBeNull()

    expect(confirmRestore).not.toHaveBeenCalled()
    expect(openWorkoutStorage).not.toHaveBeenCalled()
  })
})
