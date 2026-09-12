import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from './workoutState'
import { getRestTiming } from './workoutTiming'

function startWorkout(atMs = 1_000): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'workout-fixture',
    atMs,
  })
}

function pauseAndResume(
  state: WorkoutState,
  pausedAtMs: number,
  resumedAtMs: number,
): WorkoutState {
  const paused = transitionWorkout(state, {
    type: 'workoutPaused',
    atMs: pausedAtMs,
  })

  return transitionWorkout(paused, {
    type: 'workoutResumed',
    atMs: resumedAtMs,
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

function expectIgnored(state: WorkoutState, event: WorkoutEvent) {
  expect(transitionWorkout(state, event)).toBe(state)
}

describe('workout suspension event ordering', () => {
  it('rejects active-set events before the accepted Resume timestamp and accepts the boundary timestamp', () => {
    const resumed = pauseAndResume(startWorkout(), 5_000, 10_000)

    expectIgnored(resumed, {
      type: 'setCompleted',
      setId: 'set-direct',
      atMs: 9_999,
      restTargetMs: 1_000,
    })
    expectIgnored(resumed, { type: 'workoutPaused', atMs: 9_999 })
    expectIgnored(resumed, { type: 'finishRequested', atMs: 9_999 })

    expect(
      transitionWorkout(resumed, {
        type: 'setCompleted',
        setId: 'boundary-set',
        atMs: 10_000,
        restTargetMs: 1_000,
      }),
    ).not.toBe(resumed)
    expect(
      transitionWorkout(resumed, { type: 'workoutPaused', atMs: 10_000 }),
    ).not.toBe(resumed)
    expect(
      transitionWorkout(resumed, { type: 'finishRequested', atMs: 10_000 }),
    ).not.toBe(resumed)
  })

  it('rejects a stale next-set completion after Resume without reducing the frozen rest value', () => {
    let state = completeSet(startWorkout(), 2_000, 10_000)
    state = transitionWorkout(state, { type: 'workoutPaused', atMs: 5_000 })

    expect(getRestTiming(state, 10_000)?.elapsedMs).toBe(3_000)

    const resumed = transitionWorkout(state, {
      type: 'workoutResumed',
      atMs: 10_000,
    })
    const sessionBefore =
      resumed.status === 'resting' ? resumed.session : undefined

    const stale = transitionWorkout(resumed, {
      type: 'setCompleted',
      setId: 'set-direct',
      atMs: 8_000,
      restTargetMs: 10_000,
    })

    expect(stale).toBe(resumed)
    expect(getRestTiming(stale, 10_000)?.elapsedMs).toBe(3_000)
    expect(stale.status).toBe('resting')
    if (stale.status !== 'resting') {
      throw new Error('Expected resting workout')
    }
    expect(stale.session).toBe(sessionBefore)
    expect(stale.session.sets[0]?.postSetIntervalMs).toBeNull()
  })

  it('rejects stale rest-target events from before Resume for resting and overtime states', () => {
    const resting = completeSet(startWorkout(), 2_000, 1_000)
    const resumedResting = pauseAndResume(resting, 5_000, 10_000)

    expectIgnored(resumedResting, {
      type: 'restTargetReached',
      atMs: 9_000,
    })
    expect(
      transitionWorkout(resumedResting, {
        type: 'restTargetReached',
        atMs: 10_000,
      }).status,
    ).toBe('resting-overtime')

    const overtime = transitionWorkout(resting, {
      type: 'restTargetReached',
      atMs: 3_000,
    })
    const resumedOvertime = pauseAndResume(overtime, 5_000, 10_000)

    expectIgnored(resumedOvertime, {
      type: 'restTargetReached',
      atMs: 9_000,
    })
  })

  it('keeps a monotonic event floor across repeated pause and Resume cycles', () => {
    let state = pauseAndResume(startWorkout(), 5_000, 10_000)
    state = pauseAndResume(state, 12_000, 15_000)

    expectIgnored(state, { type: 'finishRequested', atMs: 14_999 })
    expect(
      transitionWorkout(state, {
        type: 'setCompleted',
        setId: 'repeated-resume-set',
        atMs: 15_000,
        restTargetMs: 1_000,
      }),
    ).not.toBe(state)
  })

  it('rejects live events before Continue after a delayed Finish cancellation', () => {
    const finishing = transitionWorkout(startWorkout(), {
      type: 'finishRequested',
      atMs: 5_000,
    })
    const continued = transitionWorkout(finishing, {
      type: 'finishCancelled',
      atMs: 10_000,
    })

    expectIgnored(continued, {
      type: 'setCompleted',
      setId: 'set-direct',
      atMs: 8_000,
      restTargetMs: 1_000,
    })
    expectIgnored(continued, { type: 'workoutPaused', atMs: 9_000 })
    expectIgnored(continued, { type: 'finishRequested', atMs: 9_999 })

    expect(
      transitionWorkout(continued, {
        type: 'setCompleted',
        setId: 'continue-boundary-set',
        atMs: 10_000,
        restTargetMs: 1_000,
      }),
    ).not.toBe(continued)
  })
})
