import { describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
} from '../workout/model/workoutState'
import { PersistedDataError } from '../../storage/storageErrors'
import type { AppSettings } from '../../storage/settingsStorage'
import { deserializeCompletedSession } from '../../storage/workoutSerialization'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  createBackupDocument,
  downloadBackupDocument,
  exportBackup,
  formatBackupFilename,
} from './backupExport'

const settings: AppSettings = {
  defaultRestDurationMs: 90_000,
  restSoundEnabled: true,
  repeatRestAlertEnabled: false,
  theme: 'system',
  confirmLowRiskDestructiveActions: true,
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

describe('backup document', () => {
  it('uses the v2 envelope and truthful set terminology with unchanged settings', () => {
    let session = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      sessionId: 'session-backup',
      atMs: 10_000,
    })
    session = transitionWorkout(session, {
      type: 'setCompleted',
      setId: 'set-1',
      atMs: 20_000,
      restTargetMs: 90_000,
    })
    session = transitionWorkout(session, {
      type: 'finishRequested',
      atMs: 70_000,
    })
    session = transitionWorkout(session, { type: 'sessionSaved' })
    if (session.status !== 'completed')
      throw new Error('Expected completed fixture')
    const documentText = createBackupDocument([session], settings)
    const parsed = JSON.parse(documentText) as Record<string, unknown>

    expect(parsed).toMatchObject({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      settings,
    })
    expect(parsed.version).toBe(2)
    expect(documentText).toContain('"postSetIntervalMs"')
    expect(documentText).not.toContain('"restIntervalMs"')
    expect(documentText).not.toContain('"actualRestMs"')
    expect(parsed).not.toHaveProperty('activeWorkout')

    const sessions = parsed.sessions as unknown[]
    expect(sessions).toHaveLength(1)
    expect(deserializeCompletedSession(sessions[0])).toEqual(session)
  })

  it('represents installation-default settings explicitly when nothing has been persisted', () => {
    expect(JSON.parse(createBackupDocument([], null))).toEqual({
      format: 'heracles-backup',
      version: 2,
      sessions: [],
      settings: null,
    })
  })

  it('serializes sessions deterministically independent of storage enumeration order', () => {
    const first = completedSession('session-a', 30_000, 90_000)
    const second = completedSession('session-b', 10_000, 20_000)

    expect(createBackupDocument([second, first], settings)).toBe(
      createBackupDocument([first, second], settings),
    )
  })

  it('rejects invalid in-memory session data instead of producing a misleading backup', () => {
    const valid = completedSession('session-invalid', 10_000, 20_000)
    const invalid = {
      ...valid,
      finishedAtMs: 5_000,
    } as CompletedWorkoutState

    expect(() => createBackupDocument([invalid], settings)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects invalid in-memory settings instead of serializing them', () => {
    const invalidSettings = {
      ...settings,
      defaultRestDurationMs: -1,
    } as AppSettings

    expect(() => createBackupDocument([], invalidSettings)).toThrow(
      PersistedDataError,
    )
  })
})

describe('backup export', () => {
  it('reads completed sessions and settings only, closes storage, and downloads the generated document', async () => {
    const session = completedSession('session-export', 1_000, 4_000)
    const listCompletedSessions = vi.fn(async () => [session])
    const loadActiveWorkout = vi.fn(async () => null)
    const close = vi.fn()
    const download = vi.fn()

    await exportBackup({
      openWorkoutStorage: vi.fn(async () => ({
        listCompletedSessions,
        loadActiveWorkout,
        close,
      })),
      settingsStorage: { load: vi.fn(() => settings) },
      download,
      now: () => new Date('2026-09-05T12:34:56.789Z'),
    })

    expect(listCompletedSessions).toHaveBeenCalledOnce()
    expect(loadActiveWorkout).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
    expect(download).toHaveBeenCalledOnce()

    const [text, filename] = download.mock.calls[0] as [string, string]
    expect(filename).toBe('heracles-backup-20260905T123456Z.json')
    expect(JSON.parse(text)).toMatchObject({
      format: 'heracles-backup',
      version: 2,
      settings,
    })
  })

  it('does not download when source data is invalid and still closes storage', async () => {
    const valid = completedSession('session-bad-source', 1_000, 4_000)
    const invalid = { ...valid, finishedAtMs: 500 } as CompletedWorkoutState
    const close = vi.fn()
    const download = vi.fn()

    await expect(
      exportBackup({
        openWorkoutStorage: vi.fn(async () => ({
          listCompletedSessions: vi.fn(async () => [invalid]),
          close,
        })),
        settingsStorage: { load: vi.fn(() => settings) },
        download,
      }),
    ).rejects.toBeInstanceOf(PersistedDataError)

    expect(download).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })
})

describe('browser download', () => {
  it('uses a safe deterministic timestamp filename', () => {
    expect(formatBackupFilename(new Date('2026-09-05T01:02:03.999Z'))).toBe(
      'heracles-backup-20260905T010203Z.json',
    )
  })

  it('uses a native object URL download and revokes it afterward', () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:heracles-backup')
    const revokeObjectURL = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined)
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)

    downloadBackupDocument(
      '{"format":"heracles-backup"}\n',
      'heracles-backup-20260905T010203Z.json',
    )

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(createObjectURL.mock.calls[0]?.[0]).toBeInstanceOf(Blob)
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:heracles-backup')
    expect(
      document.querySelector(
        'a[download="heracles-backup-20260905T010203Z.json"]',
      ),
    ).toBeNull()

    click.mockRestore()
    revokeObjectURL.mockRestore()
    createObjectURL.mockRestore()
  })
})
