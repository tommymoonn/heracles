import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from './workoutState'
import { getRestTiming } from './workoutTiming'

function startWorkout(): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'undo-session',
    atMs: 1_000,
  })
}

function completeSet(
  state: WorkoutState,
  setId: string,
  atMs: number,
  restTargetMs = 10_000,
) {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId,
    atMs,
    restTargetMs,
  })
}

function twoSetWorkout(previousTargetMs = 10_000, latestTargetMs = 20_000) {
  let state = completeSet(startWorkout(), 'set-1', 2_000, previousTargetMs)
  state = completeSet(state, 'set-2', 5_000, latestTargetMs)
  return state
}

function undoLatest(state: WorkoutState, setId: string, atMs: number) {
  return transitionWorkout(state, {
    type: 'setCompletionUndone',
    setId,
    atMs,
  })
}

describe('latest set completion undo', () => {
  it.each(['resting', 'resting-overtime'] as const)(
    'returns Set 1 from %s to active Set 1 with no completed sets',
    (status) => {
      let state = completeSet(startWorkout(), 'set-1', 2_000, 1_000)
      if (status === 'resting-overtime') {
        state = transitionWorkout(state, {
          type: 'restTargetReached',
          atMs: 3_000,
        })
      }

      const undone = undoLatest(state, 'set-1', 4_000)

      expect(undone.status).toBe('active-set')
      if (undone.status !== 'active-set') {
        throw new Error('Expected active Set 1')
      }
      expect(undone.session.sets).toEqual([])
      expect(undone.session.liveEventFloorAtMs).toBe(4_000)
    },
  )

  it('removes Set N and restores Set N-1 as the live rest owner', () => {
    const undone = undoLatest(twoSetWorkout(10_000), 'set-2', 8_000)

    expect(undone.status).toBe('resting')
    if (undone.status !== 'resting') {
      throw new Error('Expected restored rest')
    }

    expect(undone.session.sets).toEqual([
      expect.objectContaining({
        id: 'set-1',
        setNumber: 1,
        restTargetMs: 10_000,
        postSetIntervalMs: null,
      }),
    ])
    expect(undone.rest.targetDurationMs).toBe(10_000)
    expect(getRestTiming(undone, 8_000)?.elapsedMs).toBe(6_000)
  })

  it('restores overtime when the prior target is already exceeded', () => {
    const undone = undoLatest(twoSetWorkout(5_000), 'set-2', 8_000)

    expect(undone.status).toBe('resting-overtime')
    expect(getRestTiming(undone, 8_000)).toMatchObject({
      targetMs: 5_000,
      elapsedMs: 6_000,
      overtimeMs: 1_000,
    })
  })

  it('extends restored rest with active time after the mistaken completion while excluding later pauses', () => {
    let state = twoSetWorkout(20_000)
    state = transitionWorkout(state, { type: 'workoutPaused', atMs: 6_000 })
    state = transitionWorkout(state, { type: 'workoutResumed', atMs: 10_000 })

    const undone = undoLatest(state, 'set-2', 12_000)

    expect(undone.status).toBe('resting')
    expect(getRestTiming(undone, 12_000)?.elapsedMs).toBe(6_000)
  })

  it('keeps a paused workout paused, freezes current paused time, and advances chronology for later Resume', () => {
    let state = twoSetWorkout(20_000)
    state = transitionWorkout(state, { type: 'workoutPaused', atMs: 6_000 })

    const undone = undoLatest(state, 'set-2', 12_000)

    expect(undone.status).toBe('paused')
    if (undone.status !== 'paused') {
      throw new Error('Expected paused state')
    }
    expect(undone.pausedAtMs).toBe(6_000)
    expect(undone.previous.status).toBe('resting')
    expect(getRestTiming(undone, 50_000)?.elapsedMs).toBe(4_000)
    expect(undone.previous.session.liveEventFloorAtMs).toBe(12_000)

    expect(
      transitionWorkout(undone, { type: 'workoutResumed', atMs: 11_999 }),
    ).toBe(undone)
    expect(
      transitionWorkout(undone, { type: 'workoutResumed', atMs: 12_000 }),
    ).not.toBe(undone)
  })

  it('restores an adjusted target owned by the previous set', () => {
    let state = completeSet(startWorkout(), 'set-1', 2_000, 10_000)
    state = transitionWorkout(state, {
      type: 'restTargetAdjusted',
      atMs: 3_000,
      deltaMs: 5_000,
    })
    state = completeSet(state, 'set-2', 5_000, 30_000)
    state = transitionWorkout(state, {
      type: 'restTargetAdjusted',
      atMs: 6_000,
      deltaMs: 10_000,
    })

    const undone = undoLatest(state, 'set-2', 7_000)

    expect(undone.status).toBe('resting')
    if (undone.status !== 'resting') {
      throw new Error('Expected restored rest')
    }
    expect(undone.rest.targetDurationMs).toBe(15_000)
    expect(undone.session.sets[0]?.restTargetMs).toBe(15_000)
    expect(undone.session.sets).toHaveLength(1)
  })

  it('ignores a wrong or non-newest set identifier', () => {
    const state = twoSetWorkout()

    expect(undoLatest(state, 'missing-set', 8_000)).toBe(state)
    expect(undoLatest(state, 'set-1', 8_000)).toBe(state)
  })

  it('rejects undo outside a live latest-set rest', () => {
    const active = startWorkout()
    const finishing = transitionWorkout(twoSetWorkout(), {
      type: 'finishRequested',
      atMs: 8_000,
    })
    const completed = transitionWorkout(finishing, { type: 'sessionSaved' })
    const pausedActive = transitionWorkout(active, {
      type: 'workoutPaused',
      atMs: 2_000,
    })

    for (const state of [
      initialWorkoutState,
      active,
      pausedActive,
      finishing,
      completed,
    ]) {
      expect(undoLatest(state, 'set-2', 9_000)).toBe(state)
    }
  })

  it('rejects stale undo events and preserves remaining stable IDs and sequence numbers', () => {
    let state = twoSetWorkout()
    state = transitionWorkout(state, {
      type: 'restTargetAdjusted',
      atMs: 7_000,
      deltaMs: 1_000,
    })

    expect(undoLatest(state, 'set-2', 6_999)).toBe(state)

    const undone = undoLatest(state, 'set-2', 7_000)
    expect(undone.status).toBe('resting')
    if (undone.status !== 'resting') {
      throw new Error('Expected restored rest')
    }
    expect(
      undone.session.sets.map(({ id, setNumber }) => ({ id, setNumber })),
    ).toEqual([{ id: 'set-1', setNumber: 1 }])
  })
})
