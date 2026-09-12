import { describe, expect, it } from 'vitest'

import { initialWorkoutState, transitionWorkout } from './workoutState'
import { getRestTiming } from './workoutTiming'

function restingWorkout(targetMs = 90_000) {
  const active = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-adjust',
  })

  return transitionWorkout(active, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: targetMs,
  })
}

describe('rest target adjustments', () => {
  it('updates the live and owning-set target without changing elapsed countdown time', () => {
    const resting = restingWorkout()
    const adjusted = transitionWorkout(resting, {
      type: 'restTargetAdjusted',
      atMs: 32_000,
      deltaMs: -10_000,
    })

    expect(adjusted.status).toBe('resting')
    if (adjusted.status !== 'resting') {
      throw new Error('Expected resting state')
    }

    expect(adjusted.rest.targetDurationMs).toBe(80_000)
    expect(adjusted.session.sets[0]?.restTargetMs).toBe(80_000)
    expect(adjusted.session.sets[0]?.postSetIntervalMs).toBeNull()
    expect(getRestTiming(adjusted, 32_000)).toMatchObject({
      elapsedMs: 30_000,
      remainingMs: 50_000,
    })

    const nextSet = transitionWorkout(adjusted, {
      type: 'setCompleted',
      atMs: 32_000,
      setId: 'set-2',
      restTargetMs: 45_000,
    })
    expect(nextSet.status).toBe('resting')
    if (nextSet.status !== 'resting') {
      throw new Error('Expected next set completion to start rest')
    }
    expect(nextSet.session.sets[0]?.postSetIntervalMs).toBe(30_000)
  })

  it('advances the live chronology floor so stale later rest events cannot move backward', () => {
    const resting = restingWorkout()
    const adjusted = transitionWorkout(resting, {
      type: 'restTargetAdjusted',
      atMs: 32_000,
      deltaMs: 10_000,
    })

    const stale = transitionWorkout(adjusted, {
      type: 'restTargetAdjusted',
      atMs: 31_999,
      deltaMs: -10_000,
    })

    expect(stale).toBe(adjusted)
  })

  it('moves into or back out of overtime when the adjusted target crosses elapsed rest', () => {
    const resting = restingWorkout(30_000)
    const overtime = transitionWorkout(resting, {
      type: 'restTargetAdjusted',
      atMs: 27_000,
      deltaMs: -10_000,
    })

    expect(overtime.status).toBe('resting-overtime')

    const extended = transitionWorkout(overtime, {
      type: 'restTargetAdjusted',
      atMs: 27_000,
      deltaMs: 10_000,
    })

    expect(extended.status).toBe('resting')
    if (extended.status !== 'resting') {
      throw new Error('Expected target extension to return to countdown')
    }
    expect(extended.rest.targetDurationMs).toBe(30_000)
  })

  it('clamps the target at zero and ignores adjustments outside a live rest', () => {
    const resting = restingWorkout(5_000)
    const adjusted = transitionWorkout(resting, {
      type: 'restTargetAdjusted',
      atMs: 2_000,
      deltaMs: -10_000,
    })

    expect(adjusted.status).toBe('resting-overtime')
    if (adjusted.status !== 'resting-overtime') {
      throw new Error('Expected zero target to be reached immediately')
    }
    expect(adjusted.rest.targetDurationMs).toBe(0)

    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-active',
    })
    expect(
      transitionWorkout(active, {
        type: 'restTargetAdjusted',
        atMs: 2_000,
        deltaMs: 10_000,
      }),
    ).toBe(active)
  })
})
