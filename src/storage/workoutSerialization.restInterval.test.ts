import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import {
  deserializeActiveWorkoutState,
  serializeActiveWorkoutState,
  type ActiveWorkoutState,
} from './workoutSerialization'

function twoSetWorkout(): ActiveWorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-rest-interval-persistence',
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: 30_000,
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 12_000,
    setId: 'set-2',
    restTargetMs: 30_000,
  })

  if (state.status === 'idle' || state.status === 'completed') {
    throw new Error('Expected an active workout fixture')
  }
  return state
}

function asRecord(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected a persisted record')
  }
  return value as Record<string, unknown>
}

describe('rest interval persistence terminology', () => {
  it('writes the neutral restIntervalMs field for new snapshots', () => {
    const persisted = serializeActiveWorkoutState(twoSetWorkout())
    const session = asRecord(persisted.session)
    const sets = session.sets as unknown[]
    const firstSet = asRecord(sets[0])

    expect(firstSet.restIntervalMs).toBe(10_000)
    expect(Object.hasOwn(firstSet, 'actualRestMs')).toBe(false)
  })

  it('still reads legacy v1 actualRestMs snapshots and converts them to the settled model field', () => {
    const state = twoSetWorkout()
    const persisted = serializeActiveWorkoutState(state)
    const session = asRecord(persisted.session)
    const sets = session.sets as unknown[]

    for (const setValue of sets) {
      const set = asRecord(setValue)
      set.actualRestMs = set.restIntervalMs
      delete set.restIntervalMs
    }

    expect(deserializeActiveWorkoutState(persisted)).toEqual(state)
  })
})
