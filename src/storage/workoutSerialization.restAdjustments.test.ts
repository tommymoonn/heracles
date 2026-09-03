import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import {
  deserializeActiveWorkoutState,
  serializeActiveWorkoutState,
} from './workoutSerialization'

function adjustedRest(): WorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-adjusted-rest',
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: 90_000,
  })
  return transitionWorkout(state, {
    type: 'restTargetAdjusted',
    atMs: 32_000,
    deltaMs: -10_000,
  })
}

describe('rest target persistence', () => {
  it('round-trips a current adjusted rest target with its owning set', () => {
    const state = adjustedRest()
    if (state.status !== 'resting') {
      throw new Error('Expected an adjusted resting state')
    }

    expect(
      deserializeActiveWorkoutState(serializeActiveWorkoutState(state)),
    ).toEqual(state)
    expect(state.session.sets[0]?.restTargetMs).toBe(80_000)
    expect(state.rest.targetDurationMs).toBe(80_000)
  })

  it('round-trips an adjustment that immediately enters overtime', () => {
    let state: WorkoutState = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-adjusted-overtime',
    })
    state = transitionWorkout(state, {
      type: 'setCompleted',
      atMs: 2_000,
      setId: 'set-1',
      restTargetMs: 30_000,
    })
    state = transitionWorkout(state, {
      type: 'restTargetAdjusted',
      atMs: 27_000,
      deltaMs: -10_000,
    })

    if (state.status !== 'resting-overtime') {
      throw new Error('Expected adjusted target to enter overtime')
    }

    expect(
      deserializeActiveWorkoutState(serializeActiveWorkoutState(state)),
    ).toEqual(state)
  })
})
