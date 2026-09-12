import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type CompletedWorkoutState,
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

function startWorkout(
  atMs = 1_000,
  sessionId = 'followup-2-session',
): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId,
    atMs,
  })
}

function completeSet(
  state: WorkoutState,
  setId: string,
  atMs: number,
  restTargetMs = 1_000,
) {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId,
    atMs,
    restTargetMs,
  })
}

function asActive(state: WorkoutState): ActiveWorkoutState {
  if (state.status === 'idle' || state.status === 'completed') {
    throw new Error('Expected an active workout fixture')
  }
  return state
}

function asCompleted(state: WorkoutState): CompletedWorkoutState {
  if (state.status !== 'completed') {
    throw new Error('Expected a completed workout fixture')
  }
  return state
}

function asRecord(value: unknown, description: string) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Expected ${description} to be a record`)
  }
  return value as Record<string, unknown>
}

function asArray(value: unknown, description: string) {
  if (!Array.isArray(value)) {
    throw new Error(`Expected ${description} to be an array`)
  }
  return value
}

function restingWorkout() {
  return asActive(completeSet(startWorkout(), 'set-1', 2_000))
}

function overtimeWorkout() {
  return asActive(
    transitionWorkout(restingWorkout(), {
      type: 'restTargetReached',
      atMs: 3_000,
    }),
  )
}

function twoSetWorkout() {
  let state = completeSet(startWorkout(), 'set-1', 2_000)
  state = completeSet(state, 'set-2', 4_000)
  return asActive(state)
}

function finish(state: WorkoutState, atMs: number) {
  return asActive(transitionWorkout(state, { type: 'finishRequested', atMs }))
}

function complete(state: WorkoutState, atMs: number) {
  return asCompleted(
    transitionWorkout(finish(state, atMs), { type: 'sessionSaved' }),
  )
}

function paused(state: WorkoutState, atMs: number) {
  return asActive(transitionWorkout(state, { type: 'workoutPaused', atMs }))
}

function roundTripActive(state: ActiveWorkoutState) {
  expect(
    deserializeActiveWorkoutState(serializeActiveWorkoutState(state)),
  ).toEqual(state)
}

function roundTripCompleted(state: CompletedWorkoutState) {
  expect(deserializeCompletedSession(serializeCompletedSession(state))).toEqual(
    state,
  )
}

describe('workout persistence reducer-reachable invariants', () => {
  it('round-trips reducer-generated live, paused, finishing, and completed snapshots', () => {
    const activeSet = asActive(startWorkout())
    const resting = restingWorkout()
    const overtime = overtimeWorkout()

    for (const state of [
      activeSet,
      resting,
      overtime,
      paused(activeSet, 1_500),
      paused(resting, 2_500),
      paused(overtime, 3_500),
      finish(activeSet, 2_000),
      finish(resting, 2_500),
      finish(overtime, 3_500),
    ]) {
      roundTripActive(state)
    }

    roundTripCompleted(complete(activeSet, 2_000))

    let multiSet = completeSet(startWorkout(), 'set-1', 2_000)
    multiSet = transitionWorkout(multiSet, {
      type: 'workoutPaused',
      atMs: 2_500,
    })
    multiSet = transitionWorkout(multiSet, {
      type: 'workoutResumed',
      atMs: 3_500,
    })
    multiSet = completeSet(multiSet, 'set-2', 5_000)
    roundTripCompleted(complete(multiSet, 5_500))
  })

  it('rejects active-set with completed sets', () => {
    const persisted = serializeActiveWorkoutState(restingWorkout())
    persisted.status = 'active-set'
    delete persisted.rest

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects accumulated pause larger than accepted live chronology span', () => {
    const persisted = serializeActiveWorkoutState(asActive(startWorkout()))
    const session = asRecord(persisted.session, 'session')
    session.accumulatedPauseMs = 5_000

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects active elapsed below the snapshot-safe pause-budget lower bound', () => {
    const state = asActive(completeSet(startWorkout(), 'set-1', 5_000, 1_000))
    const persisted = serializeActiveWorkoutState(state)
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const firstSet = asRecord(sets[0], 'first set')
    firstSet.activeElapsedAtCompletionMs = 1

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects an intermediate post-set interval that disagrees with active-time history', () => {
    const persisted = serializeActiveWorkoutState(twoSetWorkout())
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const firstSet = asRecord(sets[0], 'first set')
    firstSet.postSetIntervalMs = 1

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects overtime without a target-reached chronology boundary', () => {
    const persisted = serializeActiveWorkoutState(overtimeWorkout())
    const session = asRecord(persisted.session, 'session')
    session.liveEventFloorAtMs = 2_500

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects finishing session content unrelated to its pre-finish session', () => {
    const persisted = serializeActiveWorkoutState(
      finish(restingWorkout(), 2_500),
    )
    const session = asRecord(persisted.session, 'finishing session')
    const sets = asArray(session.sets, 'finishing session sets')
    const finalSet = asRecord(sets.at(-1), 'final set')
    finalSet.restTargetMs = 9_999

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a final post-set interval that contradicts Finish active-time history', () => {
    const persisted = serializeCompletedSession(
      complete(restingWorkout(), 2_500),
    )
    const session = asRecord(persisted.session, 'completed session')
    const sets = asArray(session.sets, 'completed session sets')
    const finalSet = asRecord(sets.at(-1), 'final set')
    finalSet.postSetIntervalMs = 9_999

    expect(() => deserializeCompletedSession(persisted)).toThrow(
      PersistedDataError,
    )
  })
})
