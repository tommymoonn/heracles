import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from './workoutState'
import {
  getActiveDurationMs,
  getRestTiming,
  getWallClockSpanMs,
} from './workoutTiming'

class TestClock {
  constructor(private currentMs = 0) {}

  now() {
    return this.currentMs
  }

  advance(milliseconds: number) {
    this.currentMs += milliseconds
  }
}

function startWorkout(clock: TestClock): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'workout-fixture',
    atMs: clock.now(),
  })
}

function completeSet(
  state: WorkoutState,
  clock: TestClock,
  restTargetMs = 60_000,
): WorkoutState {
  return transitionWorkout(state, {
    type: 'setCompleted',
    setId: `set-${clock.now()}`,
    atMs: clock.now(),
    restTargetMs,
  })
}

describe('deterministic workout timing', () => {
  it('includes rest in active duration, excludes whole-workout pauses, and keeps pauses in wall-clock span', () => {
    const clock = new TestClock(1_000)
    let state = startWorkout(clock)

    clock.advance(10_000)
    state = completeSet(state, clock)
    clock.advance(20_000)
    state = transitionWorkout(state, {
      type: 'workoutPaused',
      atMs: clock.now(),
    })

    clock.advance(30_000)
    expect(getActiveDurationMs(state, clock.now())).toBe(30_000)
    expect(getWallClockSpanMs(state, clock.now())).toBe(60_000)
    expect(getRestTiming(state, clock.now())?.elapsedMs).toBe(20_000)

    state = transitionWorkout(state, {
      type: 'workoutResumed',
      atMs: clock.now(),
    })
    clock.advance(10_000)

    expect(getActiveDurationMs(state, clock.now())).toBe(40_000)
    expect(getWallClockSpanMs(state, clock.now())).toBe(70_000)
    expect(getRestTiming(state, clock.now())?.elapsedMs).toBe(30_000)
  })

  it('records each set completion timestamp and point within active workout time', () => {
    const clock = new TestClock(10_000)
    let state = startWorkout(clock)

    clock.advance(5_000)
    state = transitionWorkout(state, {
      type: 'workoutPaused',
      atMs: clock.now(),
    })
    clock.advance(20_000)
    state = transitionWorkout(state, {
      type: 'workoutResumed',
      atMs: clock.now(),
    })
    clock.advance(7_000)
    state = completeSet(state, clock, 45_000)

    expect(state.status).toBe('resting')
    if (state.status !== 'resting') {
      throw new Error('Expected a resting workout')
    }

    expect(state.session.sets).toEqual([
      {
        id: 'set-42000',
        setNumber: 1,
        completedAtMs: 42_000,
        activeElapsedAtCompletionMs: 12_000,
        restTargetMs: 45_000,
        postSetIntervalMs: null,
      },
    ])
  })

  it('keeps rest target separate and closes the post-set interval at the next completion', () => {
    const clock = new TestClock()
    let state = startWorkout(clock)

    clock.advance(5_000)
    state = completeSet(state, clock, 30_000)
    clock.advance(35_000)

    expect(getRestTiming(state, clock.now())).toEqual({
      targetMs: 30_000,
      elapsedMs: 35_000,
      remainingMs: -5_000,
      overtimeMs: 5_000,
    })

    state = completeSet(state, clock, 45_000)
    expect(state.status).toBe('resting')
    if (state.status !== 'resting') {
      throw new Error('Expected a resting workout')
    }

    expect(state.session.sets[0]).toMatchObject({
      restTargetMs: 30_000,
      postSetIntervalMs: 35_000,
    })
    expect(state.session.sets[1]).toMatchObject({
      setNumber: 2,
      restTargetMs: 45_000,
      postSetIntervalMs: null,
    })
  })

  it('reaches zero exactly and then derives overtime from timestamps', () => {
    const clock = new TestClock()
    let state = startWorkout(clock)

    state = completeSet(state, clock, 30_000)
    clock.advance(30_000)

    expect(getRestTiming(state, clock.now())).toEqual({
      targetMs: 30_000,
      elapsedMs: 30_000,
      remainingMs: 0,
      overtimeMs: 0,
    })

    state = transitionWorkout(state, {
      type: 'restTargetReached',
      atMs: clock.now(),
    })
    expect(state.status).toBe('resting-overtime')

    clock.advance(17_000)
    expect(getRestTiming(state, clock.now())).toEqual({
      targetMs: 30_000,
      elapsedMs: 47_000,
      remainingMs: -17_000,
      overtimeMs: 17_000,
    })
  })

  it('freezes active and rest timing while paused and resumes from the frozen values', () => {
    const clock = new TestClock()
    let state = startWorkout(clock)

    clock.advance(8_000)
    state = completeSet(state, clock, 60_000)
    clock.advance(12_000)
    state = transitionWorkout(state, {
      type: 'workoutPaused',
      atMs: clock.now(),
    })

    const frozenActive = getActiveDurationMs(state, clock.now())
    const frozenRest = getRestTiming(state, clock.now())

    clock.advance(120_000)
    expect(getActiveDurationMs(state, clock.now())).toBe(frozenActive)
    expect(getRestTiming(state, clock.now())).toEqual(frozenRest)

    state = transitionWorkout(state, {
      type: 'workoutResumed',
      atMs: clock.now(),
    })
    clock.advance(3_000)

    expect(getActiveDurationMs(state, clock.now())).toBe(frozenActive + 3_000)
    expect(getRestTiming(state, clock.now())?.elapsedMs).toBe(
      (frozenRest?.elapsedMs ?? 0) + 3_000,
    )

    state = completeSet(state, clock)
    expect(state.status).toBe('resting')
    if (state.status !== 'resting') {
      throw new Error('Expected a resting workout')
    }

    expect(state.session.sets[0]?.postSetIntervalMs).toBe(15_000)
  })

  it('closes the final post-set interval at the Finish active-time point', () => {
    const clock = new TestClock()
    let state = startWorkout(clock)

    clock.advance(4_000)
    state = completeSet(state, clock, 60_000)
    clock.advance(23_000)
    state = transitionWorkout(state, {
      type: 'finishRequested',
      atMs: clock.now(),
    })

    expect(state.status).toBe('finishing')
    if (state.status !== 'finishing') {
      throw new Error('Expected a finishing workout')
    }

    expect(state.session.sets[0]?.postSetIntervalMs).toBe(23_000)
    expect(getActiveDurationMs(state, clock.now() + 50_000)).toBe(27_000)
    expect(getWallClockSpanMs(state, clock.now() + 50_000)).toBe(27_000)
  })

  it('does not lose elapsed time when update ticks are separated by long gaps', () => {
    const clock = new TestClock(50_000)
    let state = startWorkout(clock)

    clock.advance(3 * 60 * 60 * 1_000 + 321)
    expect(getActiveDurationMs(state, clock.now())).toBe(
      3 * 60 * 60 * 1_000 + 321,
    )

    state = completeSet(state, clock, 90_000)
    clock.advance(7 * 60 * 1_000 + 777)

    expect(getRestTiming(state, clock.now())?.elapsedMs).toBe(
      7 * 60 * 1_000 + 777,
    )
  })
})
