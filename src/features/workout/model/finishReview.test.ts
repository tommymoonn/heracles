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
  it('summarizes a zero-set finishing workout without inventing rest time', () => {
    const finishing = expectFinishing(
      transitionWorkout(startWorkout(), {
        type: 'finishRequested',
        atMs: 61_000,
      }),
    )

    expect(getFinishReviewSummary(finishing)).toEqual({
      workoutDurationMs: 60_000,
      setCount: 0,
      totalPostSetIntervalMs: 0,
    })
  })

  it('uses the post-set interval closed by Finish in the read-only summary', () => {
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
      totalPostSetIntervalMs: 30_000,
    })
  })

  it('sums finalized post-set intervals across the full finishing session', () => {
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
      totalPostSetIntervalMs: 39_000,
    })
  })
})
