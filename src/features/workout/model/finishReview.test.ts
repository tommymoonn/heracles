import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type FinishingWorkoutState,
  type WorkoutState,
} from './workoutState'
import { getFinishReviewSummary } from './finishReview'

function expectFinishing(state: WorkoutState): FinishingWorkoutState {
  if (state.status !== 'finishing') {
    throw new Error(`Expected finishing state, got ${state.status}`)
  }
  return state
}

function startWorkout() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-review',
  })
}

describe('finish review summary', () => {
  it('summarizes a zero-set finishing workout using observed facts only', () => {
    const finishing = expectFinishing(
      transitionWorkout(startWorkout(), {
        type: 'finishRequested',
        atMs: 61_000,
      }),
    )

    expect(getFinishReviewSummary(finishing)).toEqual({
      workoutDurationMs: 60_000,
      setCount: 0,
    })
  })

  it('does not expose the post-set interval closed by Finish', () => {
    const resting = transitionWorkout(startWorkout(), {
      type: 'setCompleted',
      atMs: 11_000,
      setId: 'set-1',
      restTargetMs: 30_000,
    })
    const finishing = expectFinishing(
      transitionWorkout(resting, {
        type: 'finishRequested',
        atMs: 41_000,
      }),
    )

    expect(getFinishReviewSummary(finishing)).toEqual({
      workoutDurationMs: 40_000,
      setCount: 1,
    })
  })

  it('does not aggregate internal post-set chronology', () => {
    let state = transitionWorkout(startWorkout(), {
      type: 'setCompleted',
      atMs: 11_000,
      setId: 'set-1',
      restTargetMs: 30_000,
    })
    state = transitionWorkout(state, {
      type: 'setCompleted',
      atMs: 30_000,
      setId: 'set-2',
      restTargetMs: 30_000,
    })
    const finishing = expectFinishing(
      transitionWorkout(state, {
        type: 'finishRequested',
        atMs: 50_000,
      }),
    )

    expect(getFinishReviewSummary(finishing)).toEqual({
      workoutDurationMs: 49_000,
      setCount: 2,
    })
  })
})
