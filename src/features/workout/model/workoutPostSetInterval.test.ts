import { describe, expect, it } from 'vitest'

import { initialWorkoutState, transitionWorkout } from './workoutState'

function completeSet(
  state: ReturnType<typeof transitionWorkout>,
  setId: string,
  atMs: number,
) {
  return transitionWorkout(state, {
    type: 'setCompleted',
    atMs,
    setId,
    restTargetMs: 30_000,
  })
}

describe('workout post-set interval semantics', () => {
  it('records active elapsed time between consecutive set completions', () => {
    let state = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-post-set-interval',
    })
    state = completeSet(state, 'set-1', 2_000)
    state = completeSet(state, 'set-2', 12_000)

    if (state.status !== 'resting') {
      throw new Error('Expected the one-tap loop to remain resting')
    }

    const firstSet = state.session.sets[0]
    expect(firstSet).toBeDefined()
    expect(Reflect.get(firstSet ?? {}, 'postSetIntervalMs')).toBe(10_000)
    expect(Reflect.has(firstSet ?? {}, 'actualRestMs')).toBe(false)
    expect(state.session.sets[1]?.postSetIntervalMs).toBeNull()
  })
})
