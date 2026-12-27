import { describe, expect, it } from 'vitest'
import {
  initialWorkoutState,
  recoverWorkout,
  transitionWorkout,
  type ActiveWorkoutState,
  type WorkoutEvent,
} from './workoutState'
import { getActiveDurationMs, getRestTiming, sessionOf } from './workoutTiming'

type EventAt = WorkoutEvent extends infer Event
  ? Event extends { atMs: number }
    ? Omit<Event, 'atMs'>
    : never
  : never

/** Plays events at the given seconds, and tells what the timer then shows. */
function play(...events: [atS: number, event: EventAt][]) {
  let state = initialWorkoutState as ReturnType<typeof transitionWorkout>
  for (const [atS, event] of events) {
    state = transitionWorkout(state, {
      ...event,
      atMs: atS * 1_000,
    } as WorkoutEvent)
  }
  return {
    state,
    at(atS: number) {
      return {
        workoutS: getActiveDurationMs(state, atS * 1_000) / 1_000,
        restLeftS:
          (getRestTiming(state, atS * 1_000)?.remainingMs ?? 0) / 1_000,
        sets: sessionOf(state)?.sets.length,
      }
    },
  }
}

const start: EventAt = { type: 'workoutStarted', sessionId: 'workout' }
const pause: EventAt = { type: 'workoutPaused' }
const resume: EventAt = { type: 'workoutResumed' }
const finish: EventAt = { type: 'finishRequested' }
const keepGoing: EventAt = { type: 'finishCancelled' }
const complete = (setId: string): EventAt => ({
  type: 'setCompleted',
  setId,
  restTargetMs: 90_000,
})

describe('a workout', () => {
  it('counts a pause toward neither the workout nor the rest', () => {
    const paused = play([0, start], [60, complete('a')], [80, pause])
    expect(paused.at(500)).toEqual({ workoutS: 80, restLeftS: 70, sets: 1 })

    const resumed = play(
      [0, start],
      [60, complete('a')],
      [80, pause],
      [500, resume],
    )
    expect(resumed.at(510)).toEqual({ workoutS: 90, restLeftS: 60, sets: 1 })
  })

  it('leaves the pause out when it is finished from one', () => {
    const finished = play([0, start], [60, pause], [500, finish])
    expect(finished.state.status).toBe('finishing')
    expect(finished.at(900).workoutS).toBe(60)
  })

  it('goes on where it was when the user decides not to finish', () => {
    const resumed = play(
      [0, start],
      [60, complete('a')],
      [80, finish],
      [200, keepGoing],
    )
    expect(resumed.at(210).workoutS).toBe(90)
  })

  it('takes up the rest before a set again when that set is undone', () => {
    const undone = play(
      [0, start],
      [60, complete('a')],
      [80, complete('b')],
      [85, { type: 'setCompletionUndone', setId: 'b' }],
    )
    expect(undone.at(90)).toEqual({ workoutS: 90, restLeftS: 60, sets: 1 })
  })

  it('ends a rest that is shortened to less than what has passed', () => {
    const adjust = (deltaMs: number): EventAt => ({
      type: 'restTargetAdjusted',
      deltaMs,
    })
    const rest = [
      [0, start],
      [60, complete('a')],
    ] as [number, EventAt][]
    expect(play(...rest, [140, adjust(-10_000)]).state.status).toBe(
      'resting-overtime',
    )
    const longer = play(...rest, [140, adjust(10_000)])
    expect(longer.state.status).toBe('resting')
    expect(longer.at(140).restLeftS).toBe(20)
  })

  it.each([
    ['resting', []],
    ['paused', [[80, pause]]],
    ['about to finish', [[80, finish]]],
  ] as [string, [number, EventAt][]][])(
    'goes on when it is reopened %s and the clock was set back',
    (_, last) => {
      const { state } = play(
        [1_000, start],
        [1_060, complete('a')],
        ...last.map(([atS, event]): [number, EventAt] => [atS + 1_000, event]),
      )
      const reopened = recoverWorkout(state as ActiveWorkoutState, 500_000)
      const before = getActiveDurationMs(reopened, 500_000)
      const resumed = transitionWorkout(reopened, {
        type: 'workoutResumed',
        atMs: 510_000,
      })
      expect(resumed.status).toBe('resting')
      expect(getActiveDurationMs(resumed, 520_000)).toBe(before + 10_000)
      expect(before).toBe(last.length === 0 ? 60_000 : 80_000)
    },
  )

  it('is not disturbed by a clock that is set back', () => {
    const disturbed = play([0, start], [60, complete('a')], [30, complete('b')])
    expect(disturbed.at(70)).toEqual({ workoutS: 70, restLeftS: 80, sets: 1 })
  })
})
