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

function active(state: WorkoutState): ActiveWorkoutState {
  if (state.status === 'idle' || state.status === 'completed') {
    throw new Error('Expected active workout fixture')
  }
  return state
}

function completed(state: WorkoutState): CompletedWorkoutState {
  if (state.status !== 'completed') {
    throw new Error('Expected completed workout fixture')
  }
  return state
}

function start() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'resume-floor-session',
    atMs: 1_000,
  })
}

function completeSet(state: WorkoutState, setId: string, atMs: number) {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId,
    atMs,
    restTargetMs: 1_000,
  })
}

function pauseResume(
  state: WorkoutState,
  pausedAtMs: number,
  resumedAtMs: number,
) {
  state = transitionWorkout(state, { type: 'workoutPaused', atMs: pausedAtMs })
  return transitionWorkout(state, {
    type: 'workoutResumed',
    atMs: resumedAtMs,
  })
}

function finishAndSave(state: WorkoutState, finishedAtMs: number) {
  state = transitionWorkout(state, {
    type: 'finishRequested',
    atMs: finishedAtMs,
  })
  return completed(transitionWorkout(state, { type: 'sessionSaved' }))
}

function sessionRecord(value: Record<string, unknown>) {
  if (
    typeof value.session !== 'object' ||
    value.session === null ||
    Array.isArray(value.session)
  ) {
    throw new Error('Expected persisted session record')
  }
  return value.session as Record<string, unknown>
}

function restingAfterPostSetPause() {
  let state = completeSet(start(), 'set-1', 2_000)
  state = pauseResume(state, 2_500, 3_500)
  return active(state)
}

function restingAfterBetweenSetPause() {
  let state = completeSet(start(), 'set-1', 5_000)
  state = pauseResume(state, 5_000, 6_000)
  state = completeSet(state, 'set-2', 7_000)
  return active(state)
}

function restingAfterMultiplePauseIntervals() {
  let state = pauseResume(start(), 1_200, 1_700)
  state = completeSet(state, 'set-1', 3_000)
  state = pauseResume(state, 3_500, 4_500)
  state = completeSet(state, 'set-2', 5_500)
  state = pauseResume(state, 6_000, 6_500)
  return active(state)
}

describe('persisted workout Resume-floor invariants', () => {
  it('rejects a live rest whose post-final-set pause requires a later Resume floor', () => {
    const persisted = serializeActiveWorkoutState(restingAfterPostSetPause())
    sessionRecord(persisted).liveEventFloorAtMs = 2_000

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects between-set pause history whose committing Resume is later than the floor', () => {
    const persisted = serializeActiveWorkoutState(restingAfterBetweenSetPause())
    sessionRecord(persisted).liveEventFloorAtMs = 2_000

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects a completed session whose post-final-set pause requires a later Resume floor', () => {
    const completedState = finishAndSave(restingAfterPostSetPause(), 4_000)
    const persisted = serializeCompletedSession(completedState)
    sessionRecord(persisted).liveEventFloorAtMs = 2_000

    expect(() => deserializeCompletedSession(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('uses the latest lower bound when several pause intervals contribute to the total', () => {
    const persisted = serializeActiveWorkoutState(
      restingAfterMultiplePauseIntervals(),
    )
    sessionRecord(persisted).liveEventFloorAtMs = 3_000

    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('round-trips reducer snapshots carrying the required Resume chronology', () => {
    for (const state of [
      restingAfterPostSetPause(),
      restingAfterBetweenSetPause(),
      restingAfterMultiplePauseIntervals(),
    ]) {
      expect(
        deserializeActiveWorkoutState(serializeActiveWorkoutState(state)),
      ).toEqual(state)
    }

    const completedState = finishAndSave(restingAfterPostSetPause(), 4_000)
    expect(
      deserializeCompletedSession(serializeCompletedSession(completedState)),
    ).toEqual(completedState)
  })
})
