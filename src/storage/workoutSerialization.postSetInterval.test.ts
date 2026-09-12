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
import { PersistedDataError } from './storageErrors'

function twoSetWorkout(): ActiveWorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-post-set-interval-persistence',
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

describe('post-set interval persistence terminology', () => {
  it('writes the exact truthful set shape for new snapshots', () => {
    const persisted = serializeActiveWorkoutState(twoSetWorkout())
    const session = asRecord(persisted.session)
    const sets = session.sets as unknown[]
    const firstSet = asRecord(sets[0])

    expect(firstSet.postSetIntervalMs).toBe(10_000)
    expect(Object.keys(firstSet).sort()).toEqual([
      'activeElapsedAtCompletionMs',
      'completedAtMs',
      'id',
      'postSetIntervalMs',
      'restTargetMs',
      'setNumber',
    ])
    expect(Object.hasOwn(firstSet, 'actualRestMs')).toBe(false)
    expect(Object.hasOwn(firstSet, 'restIntervalMs')).toBe(false)
  })

  it.each(['actualRestMs', 'restIntervalMs'])(
    'rejects the obsolete %s serialized field',
    (obsoleteField) => {
      const persisted = serializeActiveWorkoutState(twoSetWorkout())
      const session = asRecord(persisted.session)
      const sets = session.sets as unknown[]

      for (const setValue of sets) {
        const set = asRecord(setValue)
        set[obsoleteField] = set.postSetIntervalMs
        delete set.postSetIntervalMs
      }

      expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
        PersistedDataError,
      )
    },
  )

  it('rejects mixed and unknown serialized set shapes', () => {
    const state = twoSetWorkout()
    const persisted = serializeActiveWorkoutState(state)
    const session = asRecord(persisted.session)
    const sets = session.sets as unknown[]
    const firstSet = asRecord(sets[0])
    firstSet.actualRestMs = firstSet.postSetIntervalMs
    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })

  it('rejects negative post-set intervals and accepts null for the open owner', () => {
    const persisted = serializeActiveWorkoutState(twoSetWorkout())
    const session = asRecord(persisted.session)
    const sets = session.sets as unknown[]
    const firstSet = asRecord(sets[0])
    const finalSet = asRecord(sets[1])
    expect(finalSet.postSetIntervalMs).toBeNull()
    expect(deserializeActiveWorkoutState(persisted)).toEqual(twoSetWorkout())

    firstSet.postSetIntervalMs = -1
    expect(() => deserializeActiveWorkoutState(persisted)).toThrow(
      PersistedDataError,
    )
  })
})
