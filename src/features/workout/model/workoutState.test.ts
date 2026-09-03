import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from './workoutState'

function startWorkout(): WorkoutState {
  return transitionWorkout(initialWorkoutState, { type: 'workoutStarted' })
}

function restingWorkout(completedSetCount = 1): WorkoutState {
  let state = startWorkout()

  for (let index = 0; index < completedSetCount; index += 1) {
    state = transitionWorkout(state, { type: 'setCompleted' })
  }

  return state
}

function overtimeWorkout(): WorkoutState {
  return transitionWorkout(restingWorkout(), { type: 'restTargetReached' })
}

function finishingWorkout(source: WorkoutState = startWorkout()): WorkoutState {
  return transitionWorkout(source, { type: 'finishRequested' })
}

function expectIgnored(state: WorkoutState, event: WorkoutEvent) {
  expect(transitionWorkout(state, event)).toBe(state)
}

describe('workout state transitions', () => {
  it('rejects every event outside the transition contract', () => {
    const states = [
      ['idle', initialWorkoutState, ['workoutStarted']],
      [
        'active-set',
        startWorkout(),
        [
          'setCompleted',
          'workoutPaused',
          'finishRequested',
          'workoutDiscarded',
        ],
      ],
      [
        'resting',
        restingWorkout(),
        [
          'setCompleted',
          'restTargetReached',
          'workoutPaused',
          'finishRequested',
          'workoutDiscarded',
        ],
      ],
      [
        'resting-overtime',
        overtimeWorkout(),
        [
          'setCompleted',
          'workoutPaused',
          'finishRequested',
          'workoutDiscarded',
        ],
      ],
      [
        'paused',
        transitionWorkout(restingWorkout(), { type: 'workoutPaused' }),
        ['workoutResumed', 'workoutDiscarded'],
      ],
      [
        'finishing',
        finishingWorkout(restingWorkout()),
        ['finishCancelled', 'sessionSaved', 'workoutDiscarded'],
      ],
      [
        'completed',
        transitionWorkout(finishingWorkout(), { type: 'sessionSaved' }),
        [],
      ],
    ] as const
    const events: WorkoutEvent[] = [
      { type: 'workoutStarted' },
      { type: 'setCompleted' },
      { type: 'restTargetReached' },
      { type: 'workoutPaused' },
      { type: 'workoutResumed' },
      { type: 'finishRequested' },
      { type: 'finishCancelled' },
      { type: 'sessionSaved' },
      { type: 'workoutDiscarded' },
    ]

    for (const [status, state, allowedEvents] of states) {
      for (const event of events) {
        const nextState = transitionWorkout(state, event)
        const isAllowed = (allowedEvents as readonly string[]).includes(
          event.type,
        )

        if (isAllowed) {
          expect(nextState, `${status} should accept ${event.type}`).not.toBe(
            state,
          )
        } else {
          expect(nextState, `${status} should reject ${event.type}`).toBe(state)
        }
      }
    }
  })

  it('starts exactly one workout from idle', () => {
    const active = startWorkout()

    expect(active).toEqual({ status: 'active-set', completedSetCount: 0 })
    expectIgnored(active, { type: 'workoutStarted' })
  })

  it('completes sets into rest and starts a fresh rest when completing the next set', () => {
    const firstRest = transitionWorkout(startWorkout(), {
      type: 'setCompleted',
    })
    const nextRest = transitionWorkout(firstRest, { type: 'setCompleted' })

    const overtime = transitionWorkout(firstRest, { type: 'restTargetReached' })
    const overtimeNextRest = transitionWorkout(overtime, {
      type: 'setCompleted',
    })

    expect(firstRest).toEqual({ status: 'resting', completedSetCount: 1 })
    expect(nextRest).toEqual({ status: 'resting', completedSetCount: 2 })
    expect(overtimeNextRest).toEqual({
      status: 'resting',
      completedSetCount: 2,
    })
  })

  it('moves resting into overtime only when the rest target is reached', () => {
    const resting = restingWorkout()
    const overtime = transitionWorkout(resting, { type: 'restTargetReached' })

    expect(overtime).toEqual({
      status: 'resting-overtime',
      completedSetCount: 1,
    })
    expectIgnored(startWorkout(), { type: 'restTargetReached' })
    expectIgnored(overtime, { type: 'restTargetReached' })
  })

  it.each([
    ['active-set', startWorkout()],
    ['resting', restingWorkout()],
    ['resting-overtime', overtimeWorkout()],
  ] as const)(
    'pauses and resumes the exact %s live sub-state',
    (_name, liveState) => {
      const paused = transitionWorkout(liveState, { type: 'workoutPaused' })

      expect(paused).toEqual({ status: 'paused', previous: liveState })
      expect(transitionWorkout(paused, { type: 'workoutResumed' })).toBe(
        liveState,
      )
    },
  )

  it('does not allow set completion, finish, or another pause while paused', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
    })

    expectIgnored(paused, { type: 'setCompleted' })
    expectIgnored(paused, { type: 'finishRequested' })
    expectIgnored(paused, { type: 'workoutPaused' })
  })

  it.each([
    ['active-set', startWorkout()],
    ['resting', restingWorkout()],
    ['resting-overtime', overtimeWorkout()],
  ] as const)(
    'finishes from %s and Continue restores the exact live state',
    (_name, liveState) => {
      const finishing = transitionWorkout(liveState, {
        type: 'finishRequested',
      })

      expect(finishing).toEqual({ status: 'finishing', previous: liveState })
      expect(transitionWorkout(finishing, { type: 'finishCancelled' })).toBe(
        liveState,
      )
    },
  )

  it('allows a zero-set workout to finish and save', () => {
    const completed = transitionWorkout(finishingWorkout(), {
      type: 'sessionSaved',
    })

    expect(completed).toEqual({ status: 'completed', completedSetCount: 0 })
  })

  it('saves the completed set count from a finishing workout', () => {
    const completed = transitionWorkout(finishingWorkout(restingWorkout(3)), {
      type: 'sessionSaved',
    })

    expect(completed).toEqual({ status: 'completed', completedSetCount: 3 })
  })

  it.each([
    startWorkout(),
    restingWorkout(),
    overtimeWorkout(),
    transitionWorkout(restingWorkout(), { type: 'workoutPaused' }),
    finishingWorkout(restingWorkout()),
  ])('discards any unfinished workout back to idle', (state) => {
    expect(transitionWorkout(state, { type: 'workoutDiscarded' })).toEqual({
      status: 'idle',
    })
  })

  it('rejects events that are not valid for idle', () => {
    for (const event of [
      { type: 'setCompleted' },
      { type: 'restTargetReached' },
      { type: 'workoutPaused' },
      { type: 'workoutResumed' },
      { type: 'finishRequested' },
      { type: 'finishCancelled' },
      { type: 'sessionSaved' },
      { type: 'workoutDiscarded' },
    ] satisfies WorkoutEvent[]) {
      expectIgnored(initialWorkoutState, event)
    }
  })

  it('rejects events that are not valid for completed', () => {
    const completed = transitionWorkout(finishingWorkout(restingWorkout()), {
      type: 'sessionSaved',
    })

    for (const event of [
      { type: 'workoutStarted' },
      { type: 'setCompleted' },
      { type: 'restTargetReached' },
      { type: 'workoutPaused' },
      { type: 'workoutResumed' },
      { type: 'finishRequested' },
      { type: 'finishCancelled' },
      { type: 'sessionSaved' },
      { type: 'workoutDiscarded' },
    ] satisfies WorkoutEvent[]) {
      expectIgnored(completed, event)
    }
  })

  it('rejects resume, save, and continue outside their owning states', () => {
    const active = startWorkout()
    const resting = restingWorkout()

    expectIgnored(active, { type: 'workoutResumed' })
    expectIgnored(active, { type: 'finishCancelled' })
    expectIgnored(active, { type: 'sessionSaved' })
    expectIgnored(resting, { type: 'workoutResumed' })
    expectIgnored(resting, { type: 'finishCancelled' })
    expectIgnored(resting, { type: 'sessionSaved' })
  })
})
