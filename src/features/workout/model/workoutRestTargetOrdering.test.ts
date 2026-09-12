import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from './workoutState'

function startWorkout(atMs = 1_000): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'workout-fixture',
    atMs,
  })
}

function completeSet(
  state: WorkoutState,
  atMs: number,
  restTargetMs = 1_000,
): WorkoutState {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId: `set-${atMs}`,
    atMs,
    restTargetMs,
  })
}

function enterOvertime(state: WorkoutState, atMs: number): WorkoutState {
  return transitionWorkout(state, {
    type: 'restTargetReached',
    atMs,
  })
}

function expectIgnored(state: WorkoutState, event: WorkoutEvent) {
  expect(transitionWorkout(state, event)).toBe(state)
}

describe('rest-target live-event ordering', () => {
  it('rejects a set older than an accepted rest-target transition without rewriting rest timing', () => {
    const resting = completeSet(startWorkout(), 2_000, 1_000)
    const overtime = enterOvertime(resting, 3_000)

    expect(overtime.status).toBe('resting-overtime')
    if (overtime.status !== 'resting-overtime') {
      throw new Error('Expected resting overtime workout')
    }

    const sessionBefore = overtime.session
    const setsBefore = overtime.session.sets
    const firstSetBefore = overtime.session.sets[0]

    const stale = transitionWorkout(overtime, {
      type: 'setCompleted',
      setId: 'set-direct',
      atMs: 2_500,
      restTargetMs: 1_000,
    })

    expect(stale).toBe(overtime)
    expect(stale.status).toBe('resting-overtime')
    if (stale.status !== 'resting-overtime') {
      throw new Error('Expected resting overtime workout')
    }
    expect(stale.session).toBe(sessionBefore)
    expect(stale.session.sets).toBe(setsBefore)
    expect(stale.session.sets[0]).toBe(firstSetBefore)
    expect(stale.session.sets[0]?.postSetIntervalMs).toBeNull()
  })

  it('rejects Pause and Finish timestamps older than an accepted rest-target transition', () => {
    const overtime = enterOvertime(
      completeSet(startWorkout(), 2_000, 1_000),
      3_000,
    )

    expectIgnored(overtime, { type: 'workoutPaused', atMs: 2_500 })
    expectIgnored(overtime, { type: 'finishRequested', atMs: 2_500 })
  })

  it('accepts supported events exactly at or after the rest-target timestamp', () => {
    const overtime = enterOvertime(
      completeSet(startWorkout(), 2_000, 1_000),
      3_000,
    )

    expect(
      transitionWorkout(overtime, {
        type: 'setCompleted',
        setId: 'target-boundary-set',
        atMs: 3_000,
        restTargetMs: 2_000,
      }),
    ).not.toBe(overtime)
    expect(
      transitionWorkout(overtime, { type: 'workoutPaused', atMs: 3_000 }),
    ).not.toBe(overtime)
    expect(
      transitionWorkout(overtime, {
        type: 'finishRequested',
        atMs: 3_001,
      }),
    ).not.toBe(overtime)
  })

  it('keeps the rest-target floor monotonic when overtime begins after Resume', () => {
    let state = completeSet(startWorkout(), 2_000, 1_000)
    state = transitionWorkout(state, { type: 'workoutPaused', atMs: 2_500 })
    state = transitionWorkout(state, { type: 'workoutResumed', atMs: 5_000 })
    state = enterOvertime(state, 5_500)

    expect(state.status).toBe('resting-overtime')
    expectIgnored(state, {
      type: 'setCompleted',
      setId: 'set-direct',
      atMs: 5_250,
      restTargetMs: 1_000,
    })
    expectIgnored(state, { type: 'workoutPaused', atMs: 5_499 })

    expect(
      transitionWorkout(state, {
        type: 'setCompleted',
        setId: 'resumed-target-boundary-set',
        atMs: 5_500,
        restTargetMs: 1_000,
      }),
    ).not.toBe(state)
  })
})
