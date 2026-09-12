import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import { PersistedDataError } from './storageErrors'
import {
  deserializeActiveWorkoutState,
  deserializeCompletedSession,
  serializeActiveWorkoutState,
  serializeCompletedSession,
  type ActiveWorkoutState,
} from './workoutSerialization'

function startWorkout(): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'session-fixture',
    atMs: 1_000,
  })
}

function completeSet(
  state: WorkoutState,
  setId: string,
  atMs: number,
  restTargetMs = 1_000,
): WorkoutState {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId,
    atMs,
    restTargetMs,
  })
}

function asActive(state: WorkoutState): ActiveWorkoutState {
  if (state.status === 'idle' || state.status === 'completed') {
    throw new Error('Expected active workout fixture')
  }
  return state
}

function asRecord(
  value: unknown,
  description: string,
): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Expected ${description} to be a record`)
  }
  return value as Record<string, unknown>
}

function asArray(value: unknown, description: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Expected ${description} to be an array`)
  }
  return value
}

function serializedRestingState() {
  return serializeActiveWorkoutState(
    asActive(completeSet(startWorkout(), 'set-1', 2_000)),
  )
}

function serializedTwoSetState() {
  let state = completeSet(startWorkout(), 'set-1', 2_000)
  state = completeSet(state, 'set-2', 4_000)
  return serializeActiveWorkoutState(asActive(state))
}

function serializedCompletedState() {
  let state = completeSet(startWorkout(), 'set-1', 2_000)
  state = transitionWorkout(state, { type: 'finishRequested', atMs: 2_500 })
  state = transitionWorkout(state, { type: 'sessionSaved' })

  if (state.status !== 'completed') {
    throw new Error('Expected completed workout fixture')
  }

  return serializeCompletedSession(state)
}

describe('workout persistence serialization', () => {
  it('round-trips valid active, paused, finishing, and completed snapshots', () => {
    const active = asActive(startWorkout())
    const paused = transitionWorkout(active, {
      type: 'workoutPaused',
      atMs: 2_000,
    })
    const finishing = transitionWorkout(active, {
      type: 'finishRequested',
      atMs: 2_000,
    })
    const completed = transitionWorkout(finishing, { type: 'sessionSaved' })

    expect(
      deserializeActiveWorkoutState(serializeActiveWorkoutState(active)),
    ).toEqual(active)
    expect(
      deserializeActiveWorkoutState(
        serializeActiveWorkoutState(asActive(paused)),
      ),
    ).toEqual(paused)
    expect(
      deserializeActiveWorkoutState(
        serializeActiveWorkoutState(asActive(finishing)),
      ),
    ).toEqual(finishing)

    if (completed.status !== 'completed') {
      throw new Error('Expected completed workout fixture')
    }
    expect(
      deserializeCompletedSession(serializeCompletedSession(completed)),
    ).toEqual(completed)
  })

  it.each(['resting', 'resting-overtime'] as const)(
    'rejects %s without a completed set owning the live rest',
    (status) => {
      const active = serializeActiveWorkoutState(asActive(startWorkout()))
      const impossible = {
        status,
        session: active.session,
        rest: { startedAtMs: 1_000, targetDurationMs: 1_000 },
      }

      expect(() => deserializeActiveWorkoutState(impossible)).toThrow(
        PersistedDataError,
      )
    },
  )

  it('rejects a live rest target that disagrees with its owning set', () => {
    const persisted = serializedRestingState()
    const rest = asRecord(persisted.rest, 'rest')
    rest.targetDurationMs = 9_999

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a live rest whose owning set is already closed', () => {
    const persisted = serializedRestingState()
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const lastSet = asRecord(sets.at(-1), 'last set')
    lastSet.postSetIntervalMs = 250

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a completed session with an unclosed final rest', () => {
    const persisted = serializedCompletedState()
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const lastSet = asRecord(sets.at(-1), 'last set')
    lastSet.postSetIntervalMs = null

    expect(() => deserializeCompletedSession(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects decreasing active completion points across chronological sets', () => {
    const persisted = serializedTwoSetState()
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const secondSet = asRecord(sets[1], 'second set')
    secondSet.activeElapsedAtCompletionMs = 500

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects active completion time beyond the wall-clock span available at completion', () => {
    const persisted = serializedRestingState()
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const firstSet = asRecord(sets[0], 'first set')
    firstSet.activeElapsedAtCompletionMs = 1_001

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })
})
