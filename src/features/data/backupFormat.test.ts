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

function completedSessionWithSet() {
  let state = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'session-import',
    atMs: 1_000,
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'session-import-set-1',
    restTargetMs: 90_000,
  })
  state = transitionWorkout(state, { type: 'finishRequested', atMs: 4_000 })
  state = transitionWorkout(state, { type: 'sessionSaved' })
  if (state.status !== 'completed')
    throw new Error('Expected completed fixture')
  return state
}

function backupDocument(overrides: Record<string, unknown> = {}) {
  const session = completedSessionWithSet()
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    sessions: [serializeCompletedSession(session)],
    settings,
    ...overrides,
  })
}

describe('backup v2 parsing', () => {
  it('validates and returns completed sessions plus settings', () => {
    const parsed = parseBackupDocument(backupDocument())

    expect(parsed.sessions).toEqual([completedSessionWithSet()])
    expect(parsed.settings).toEqual(settings)
  })

  it.each([
    ['format', { format: 'other-backup' }],
    ['version 1', { version: 1 }],
    ['future version', { version: BACKUP_VERSION + 1 }],
  ])('rejects an unsupported backup %s', (_label, overrides) => {
    expect(() => parseBackupDocument(backupDocument(overrides))).toThrow(
      PersistedDataError,
    )
  })

  it.each(['restIntervalMs', 'actualRestMs'])(
    'rejects a v2 session containing obsolete %s',
    (obsoleteField) => {
      const raw = JSON.parse(backupDocument()) as {
        sessions: Array<{ session: { sets: Record<string, unknown>[] } }>
      }
      const set = raw.sessions[0]?.session.sets[0]
      expect(set).toBeDefined()
      if (!set) return
      set[obsoleteField] = set.postSetIntervalMs
      delete set.postSetIntervalMs

      expect(() => parseBackupDocument(JSON.stringify(raw))).toThrow(
        PersistedDataError,
      )
    },
  )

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
