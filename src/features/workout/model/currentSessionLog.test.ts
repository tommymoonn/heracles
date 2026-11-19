import { describe, expect, it } from 'vitest'

import { getCurrentSessionLogRows } from './currentSessionLog'
import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from './workoutState'

function buildTwoSetRestingState(): WorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-stable',
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-zeta',
    restTargetMs: 1_000,
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 5_000,
    setId: 'set-alpha',
    restTargetMs: 2_000,
  })
  return state
}

describe('current-session set log', () => {
  it('orders newest-first and exposes only stable identity, completion point, and rest target', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())

    expect(rows).toEqual([
      {
        setId: 'set-alpha',
        setNumber: 2,
        completionElapsedMs: 4_000,
        restTargetMs: 2_000,
        undoCompletionAvailable: true,
      },
      {
        setId: 'set-zeta',
        setNumber: 1,
        completionElapsedMs: 1_000,
        restTargetMs: 1_000,
        undoCompletionAvailable: false,
      },
    ])
  })

  it('does not change factual rows as live time advances', () => {
    const state = buildTwoSetRestingState()
    const firstRead = getCurrentSessionLogRows(state)
    const secondRead = getCurrentSessionLogRows(state)

    expect(secondRead).toEqual(firstRead)
  })

  it('keeps the same factual fields while paused', () => {
    const paused = transitionWorkout(buildTwoSetRestingState(), {
      type: 'workoutPaused',
      atMs: 5_600,
    })

    const rows = getCurrentSessionLogRows(paused)

    expect(rows[0]).toMatchObject({
      setId: 'set-alpha',
      completionElapsedMs: 4_000,
      restTargetMs: 2_000,
      undoCompletionAvailable: true,
    })
  })

  it('keeps post-set chronology out of the finishing snapshot read model', () => {
    const finishing = transitionWorkout(buildTwoSetRestingState(), {
      type: 'finishRequested',
      atMs: 6_250,
    })

    const rows = getCurrentSessionLogRows(finishing)

    expect(rows[0]).not.toHaveProperty('postSetInterval')
    expect(rows[0]).not.toHaveProperty('postSetIntervalMs')
    expect(rows[0]?.restTargetMs).toBe(2_000)
    expect(rows[0]?.undoCompletionAvailable).toBe(false)
    expect(rows[1]).not.toHaveProperty('postSetInterval')
    expect(rows[1]).not.toHaveProperty('postSetIntervalMs')
  })

  it('shows completed history read-only during the saved confirmation', () => {
    const finishing = transitionWorkout(buildTwoSetRestingState(), {
      type: 'finishRequested',
      atMs: 6_000,
    })
    const completed = transitionWorkout(finishing, { type: 'sessionSaved' })

    expect(getCurrentSessionLogRows(initialWorkoutState)).toEqual([])
    expect(getCurrentSessionLogRows(completed)).toHaveLength(2)
    expect(
      getCurrentSessionLogRows(completed).every(
        (row) => !row.undoCompletionAvailable,
      ),
    ).toBe(true)
  })

  it('uses active-workout completion time rather than wall-clock span', () => {
    let state: WorkoutState = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-paused',
    })
    state = transitionWorkout(state, {
      type: 'workoutPaused',
      atMs: 2_000,
    })
    state = transitionWorkout(state, {
      type: 'workoutResumed',
      atMs: 5_000,
    })
    state = transitionWorkout(state, {
      type: 'setCompleted',
      atMs: 6_000,
      setId: 'set-after-pause',
      restTargetMs: 1_000,
    })

    expect(getCurrentSessionLogRows(state)[0]).toMatchObject({
      setId: 'set-after-pause',
      completionElapsedMs: 2_000,
    })
  })

  it('keeps stable set IDs independent from newest-first visual ordering', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())

    expect(rows.map((row) => row.setId)).toEqual(['set-alpha', 'set-zeta'])
    expect(rows.map((row) => row.setNumber)).toEqual([2, 1])
  })
})
