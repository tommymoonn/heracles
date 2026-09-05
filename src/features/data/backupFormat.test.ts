import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
} from '../workout/model/workoutState'
import { PersistedDataError } from '../../storage/storageErrors'
import type { AppSettings } from '../../storage/settingsStorage'
import { serializeCompletedSession } from '../../storage/workoutSerialization'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  parseBackupDocument,
} from './backupFormat'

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

function backupDocument(overrides: Record<string, unknown> = {}) {
  const session = completedSession('session-import', 1_000, 4_000)
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    sessions: [serializeCompletedSession(session)],
    settings,
    ...overrides,
  })
}

describe('backup v1 parsing', () => {
  it('validates and returns completed sessions plus settings', () => {
    const parsed = parseBackupDocument(backupDocument())

    expect(parsed.sessions).toEqual([
      completedSession('session-import', 1_000, 4_000),
    ])
    expect(parsed.settings).toEqual(settings)
  })

  it.each([
    ['format', { format: 'other-backup' }],
    ['version', { version: 2 }],
  ])('rejects an unsupported backup %s', (_label, overrides) => {
    expect(() => parseBackupDocument(backupDocument(overrides))).toThrow(
      PersistedDataError,
    )
  })

  it('rejects invalid JSON and malformed envelope shapes', () => {
    expect(() => parseBackupDocument('{not-json')).toThrow(PersistedDataError)
    expect(() =>
      parseBackupDocument(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          sessions: [],
        }),
      ),
    ).toThrow(PersistedDataError)
  })

  it('rejects any invalid session before import can mutate storage', () => {
    const invalid = serializeCompletedSession(
      completedSession('invalid-session', 1_000, 4_000),
    )
    invalid.finishedAtMs = 500

    expect(() =>
      parseBackupDocument(backupDocument({ sessions: [invalid] })),
    ).toThrow(PersistedDataError)
  })

  it('rejects duplicate stable IDs inside the imported backup', () => {
    const session = serializeCompletedSession(
      completedSession('duplicate-id', 1_000, 4_000),
    )

    expect(() =>
      parseBackupDocument(backupDocument({ sessions: [session, session] })),
    ).toThrow(PersistedDataError)
  })

  it('validates imported settings even though ordinary Import does not apply them', () => {
    expect(() =>
      parseBackupDocument(
        backupDocument({
          settings: { ...settings, defaultRestDurationMs: -1 },
        }),
      ),
    ).toThrow(PersistedDataError)
  })
})
