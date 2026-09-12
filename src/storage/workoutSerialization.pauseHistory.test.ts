import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import { PersistedDataError } from './storageErrors'
import {
  deserializeActiveWorkoutState,
  serializeActiveWorkoutState,
  type ActiveWorkoutState,
} from './workoutSerialization'

function active(state: WorkoutState): ActiveWorkoutState {
  if (state.status === 'idle' || state.status === 'completed') {
    throw new Error('Expected active workout fixture')
  }
  return state
}

function start() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'pause-history-session',
    atMs: 1_000,
  })
}

function completeSet(state: WorkoutState, id: string, atMs: number) {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId: id,
    atMs,
    restTargetMs: 1_000,
  })
}

function pauseResume(
  state: WorkoutState,
  pausedAtMs: number,
  resumedAtMs: number,
) {
  state = transitionWorkout(state, {
    type: 'workoutPaused',
    atMs: pausedAtMs,
  })
  return transitionWorkout(state, {
    type: 'workoutResumed',
    atMs: resumedAtMs,
  })
}

function roundTrip(state: WorkoutState) {
  const value = active(state)
  expect(
    deserializeActiveWorkoutState(serializeActiveWorkoutState(value)),
  ).toEqual(value)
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

function restingAfterPauseDuringRest() {
  let state = completeSet(start(), 'set-1', 2_000)
  state = pauseResume(state, 2_500, 3_500)
  return active(state)
}

describe('persisted workout pause-history invariants', () => {
  it('round-trips reducer snapshots with pauses before and between sets', () => {
    let beforeFirstSet = pauseResume(start(), 1_500, 2_500)
    beforeFirstSet = completeSet(
      beforeFirstSet,
      'set-before-first-pause',
      3_000,
    )
    roundTrip(beforeFirstSet)

    let betweenSets = completeSet(start(), 'set-between-1', 2_000)
    betweenSets = pauseResume(betweenSets, 2_500, 3_500)
    betweenSets = completeSet(betweenSets, 'set-between-2', 5_000)
    roundTrip(betweenSets)

    let multipleBetweenSets = completeSet(start(), 'set-multiple-1', 2_000)
    multipleBetweenSets = pauseResume(multipleBetweenSets, 2_500, 3_000)
    multipleBetweenSets = pauseResume(multipleBetweenSets, 3_500, 4_500)
    multipleBetweenSets = completeSet(
      multipleBetweenSets,
      'set-multiple-2',
      5_500,
    )
    roundTrip(multipleBetweenSets)
  })

  it('round-trips reducer snapshots with suspension during the current live rest', () => {
    roundTrip(restingAfterPauseDuringRest())

    let state = completeSet(start(), 'set-final-pause-1', 2_000)
    state = pauseResume(state, 2_500, 3_500)
    state = completeSet(state, 'set-final-pause-2', 5_000)
    state = pauseResume(state, 5_500, 6_500)
    roundTrip(state)

    state = transitionWorkout(state, {
      type: 'restTargetReached',
      atMs: 7_000,
    })
    roundTrip(state)
  })

  it('rejects decreasing implied accumulated pause across sets', () => {
    let state = completeSet(start(), 'set-1', 5_000)
    state = completeSet(state, 'set-2', 6_000)
    const persisted = serializeActiveWorkoutState(active(state))
    const session = asRecord(persisted.session, 'session')
    const sets = asArray(session.sets, 'session.sets')
    const firstSet = asRecord(sets[0], 'first set')
    const secondSet = asRecord(sets[1], 'second set')
    const rest = asRecord(persisted.rest, 'rest')

    session.accumulatedPauseMs = 3_000
    session.liveEventFloorAtMs = 7_000
    firstSet.activeElapsedAtCompletionMs = 1_000
    firstSet.postSetIntervalMs = 2_000
    secondSet.activeElapsedAtCompletionMs = 3_000
    rest.startedAtMs = 7_000

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a live rest anchor shifted by too little suspension', () => {
    const persisted = serializeActiveWorkoutState(restingAfterPauseDuringRest())
    const rest = asRecord(persisted.rest, 'rest')
    rest.startedAtMs = 2_999

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a live rest anchor shifted by too much suspension', () => {
    const persisted = serializeActiveWorkoutState(restingAfterPauseDuringRest())
    const rest = asRecord(persisted.rest, 'rest')
    rest.startedAtMs = 3_001

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a live rest anchor claiming post-set suspension with no pause budget', () => {
    const state = active(completeSet(start(), 'set-1', 2_000))
    const persisted = serializeActiveWorkoutState(state)
    const rest = asRecord(persisted.rest, 'rest')
    rest.startedAtMs = 2_500

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('round-trips a paused latest-set undo whose event floor advances after pause', () => {
    let state = completeSet(start(), 'set-undo-1', 2_000)
    state = completeSet(state, 'set-undo-2', 5_000)
    state = transitionWorkout(state, {
      type: 'workoutPaused',
      atMs: 6_000,
    })
    state = transitionWorkout(state, {
      type: 'setCompletionUndone',
      setId: 'set-undo-2',
      atMs: 12_000,
    })

    expect(state.status).toBe('paused')
    roundTrip(state)
  })

  it('round-trips a restored live rest and its normal paused recovery shape', () => {
    let state = completeSet(start(), 'set-live-undo-1', 2_000)
    state = completeSet(state, 'set-live-undo-2', 5_000)
    state = transitionWorkout(state, {
      type: 'setCompletionUndone',
      setId: 'set-live-undo-2',
      atMs: 8_000,
    })
    roundTrip(state)

    state = transitionWorkout(state, {
      type: 'workoutPaused',
      atMs: 9_000,
    })
    roundTrip(state)
  })
})
