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
  it('orders newest-first and exposes stable identity, completion point, and interval semantics', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)

    expect(rows).toEqual([
      {
        setId: 'set-alpha',
        setNumber: 2,
        completionElapsedMs: 4_000,
        postSetInterval: {
          status: 'live',
          elapsedMs: 500,
          paused: false,
        },
        undoCompletionAvailable: true,
      },
      {
        setId: 'set-zeta',
        setNumber: 1,
        completionElapsedMs: 1_000,
        postSetInterval: {
          status: 'finalized',
          durationMs: 3_000,
        },
        undoCompletionAvailable: false,
      },
    ])
  })

  it('updates only the live interval as time advances', () => {
    const state = buildTwoSetRestingState()
    const firstRead = getCurrentSessionLogRows(state, 5_500)
    const secondRead = getCurrentSessionLogRows(state, 6_500)

    expect(firstRead[0]?.postSetInterval).toEqual({
      status: 'live',
      elapsedMs: 500,
      paused: false,
    })
    expect(secondRead[0]?.postSetInterval).toEqual({
      status: 'live',
      elapsedMs: 1_500,
      paused: false,
    })
    expect(secondRead[1]).toEqual(firstRead[1])
  })

  it('freezes the live interval while paused without changing row identity', () => {
    const paused = transitionWorkout(buildTwoSetRestingState(), {
      type: 'workoutPaused',
      atMs: 5_600,
    })

    const rows = getCurrentSessionLogRows(paused, 50_000)

    expect(rows[0]).toMatchObject({
      setId: 'set-alpha',
      postSetInterval: {
        status: 'live',
        elapsedMs: 600,
        paused: true,
      },
      undoCompletionAvailable: true,
    })
  })

  it('finalizes the current interval in the finishing snapshot', () => {
    const finishing = transitionWorkout(buildTwoSetRestingState(), {
      type: 'finishRequested',
      atMs: 6_250,
    })

    const rows = getCurrentSessionLogRows(finishing, 99_000)

    expect(rows[0]?.postSetInterval).toEqual({
      status: 'finalized',
      durationMs: 1_250,
    })
    expect(rows[0]?.undoCompletionAvailable).toBe(false)
    expect(rows[1]?.postSetInterval).toEqual({
      status: 'finalized',
      durationMs: 3_000,
    })
  })

  it('does not expose completed history as the current-session log', () => {
    const finishing = transitionWorkout(buildTwoSetRestingState(), {
      type: 'finishRequested',
      atMs: 6_000,
    })
    const completed = transitionWorkout(finishing, { type: 'sessionSaved' })

    expect(getCurrentSessionLogRows(initialWorkoutState, 6_000)).toEqual([])
    expect(getCurrentSessionLogRows(completed, 6_000)).toEqual([])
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

    expect(getCurrentSessionLogRows(state, 6_000)[0]).toMatchObject({
      setId: 'set-after-pause',
      completionElapsedMs: 2_000,
    })
  })

  it('keeps stable set IDs independent from newest-first visual ordering', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)

    expect(rows.map((row) => row.setId)).toEqual(['set-alpha', 'set-zeta'])
    expect(rows.map((row) => row.setNumber)).toEqual([2, 1])
  })
})
