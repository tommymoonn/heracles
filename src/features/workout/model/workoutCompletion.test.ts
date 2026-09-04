import { describe, expect, it } from 'vitest'

import { initialWorkoutState, transitionWorkout } from './workoutState'

function completedWorkout() {
  let state = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-completion',
  })
  state = transitionWorkout(state, { type: 'finishRequested', atMs: 5_000 })
  return transitionWorkout(state, { type: 'sessionSaved' })
}

describe('workout completion acknowledgement', () => {
  it('returns a durably completed workout to idle only after completion is acknowledged', () => {
    const completed = completedWorkout()

    expect(completed.status).toBe('completed')
    expect(
      transitionWorkout(completed, { type: 'completionAcknowledged' }),
    ).toEqual(initialWorkoutState)
  })
})
