import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type LiveWorkoutState,
  type WorkoutEvent,
  type WorkoutState,
} from './workoutState'

const STARTED_AT_MS = 1_000
const VALID_EVENT_AT_MS = 20_000
const REST_TARGET_MS = 1_000

function startWorkout(): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: STARTED_AT_MS,
  })
}

function restingWorkout(completedSetCount = 1): WorkoutState {
  let state = startWorkout()

  for (let index = 0; index < completedSetCount; index += 1) {
    state = transitionWorkout(state, {
      type: 'setCompleted',
      atMs: 2_000 + index * 2_000,
      restTargetMs: REST_TARGET_MS,
    })
  }

  return state
}

function overtimeWorkout(): WorkoutState {
  return transitionWorkout(restingWorkout(), {
    type: 'restTargetReached',
    atMs: 3_000,
  })
}

function finishingWorkout(source: WorkoutState = startWorkout()): WorkoutState {
  return transitionWorkout(source, {
    type: 'finishRequested',
    atMs: VALID_EVENT_AT_MS,
  })
}

function expectIgnored(state: WorkoutState, event: WorkoutEvent) {
  expect(transitionWorkout(state, event)).toBe(state)
}

function expectLiveWorkout(
  state: WorkoutState,
): asserts state is LiveWorkoutState {
  if (
    state.status !== 'active-set' &&
    state.status !== 'resting' &&
    state.status !== 'resting-overtime'
  ) {
    throw new Error('Expected a live workout')
  }
}

function completedSetCount(state: WorkoutState) {
  switch (state.status) {
    case 'idle':
      return 0
    case 'paused':
      return state.previous.session.sets.length
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
    case 'finishing':
    case 'completed':
      return state.session.sets.length
  }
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
        transitionWorkout(restingWorkout(), {
          type: 'workoutPaused',
          atMs: 5_000,
        }),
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
      { type: 'workoutStarted', atMs: VALID_EVENT_AT_MS },
      {
        type: 'setCompleted',
        atMs: VALID_EVENT_AT_MS,
        restTargetMs: REST_TARGET_MS,
      },
      { type: 'restTargetReached', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutPaused', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutResumed', atMs: VALID_EVENT_AT_MS },
      { type: 'finishRequested', atMs: VALID_EVENT_AT_MS },
      { type: 'finishCancelled', atMs: VALID_EVENT_AT_MS },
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

    expect(active).toEqual({
      status: 'active-set',
      session: {
        startedAtMs: STARTED_AT_MS,
        accumulatedPauseMs: 0,
        liveEventFloorAtMs: STARTED_AT_MS,
        sets: [],
      },
    })
    expectIgnored(active, { type: 'workoutStarted', atMs: VALID_EVENT_AT_MS })
  })

  it('completes sets into rest and starts a fresh rest when completing the next set', () => {
    const firstRest = restingWorkout()
    const nextRest = transitionWorkout(firstRest, {
      type: 'setCompleted',
      atMs: 2_500,
      restTargetMs: 2_000,
    })
    const overtimeNextRest = transitionWorkout(overtimeWorkout(), {
      type: 'setCompleted',
      atMs: 4_000,
      restTargetMs: 2_000,
    })

    expect(firstRest.status).toBe('resting')
    expect(completedSetCount(firstRest)).toBe(1)
    expect(nextRest.status).toBe('resting')
    expect(completedSetCount(nextRest)).toBe(2)
    expect(overtimeNextRest.status).toBe('resting')
    expect(completedSetCount(overtimeNextRest)).toBe(2)
  })

  it('moves resting into overtime only when the rest target is reached', () => {
    const resting = restingWorkout()

    expectIgnored(resting, { type: 'restTargetReached', atMs: 2_999 })

    const overtime = transitionWorkout(resting, {
      type: 'restTargetReached',
      atMs: 3_000,
    })

    expect(overtime.status).toBe('resting-overtime')
    expectIgnored(startWorkout(), {
      type: 'restTargetReached',
      atMs: VALID_EVENT_AT_MS,
    })
    expectIgnored(overtime, {
      type: 'restTargetReached',
      atMs: VALID_EVENT_AT_MS,
    })
  })

  it.each([
    ['active-set', startWorkout()],
    ['resting', restingWorkout()],
    ['resting-overtime', overtimeWorkout()],
  ] as const)(
    'pauses and resumes the exact %s live sub-state',
    (_name, liveState) => {
      expectLiveWorkout(liveState)
      const paused = transitionWorkout(liveState, {
        type: 'workoutPaused',
        atMs: 10_000,
      })

      expect(paused.status).toBe('paused')
      if (paused.status !== 'paused') {
        throw new Error('Expected a paused workout')
      }

      expect(paused.previous).toBe(liveState)

      const resumed = transitionWorkout(paused, {
        type: 'workoutResumed',
        atMs: 10_000,
      })

      expect(resumed.status).toBe(liveState.status)
      expectLiveWorkout(resumed)
      expect(resumed.session.sets).toBe(liveState.session.sets)
      if (
        'rest' in resumed &&
        (liveState.status === 'resting' ||
          liveState.status === 'resting-overtime')
      ) {
        expect(resumed.rest.targetDurationMs).toBe(
          liveState.rest.targetDurationMs,
        )
      }
    },
  )

  it('does not allow set completion, finish, or another pause while paused', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    })

    expectIgnored(paused, {
      type: 'setCompleted',
      atMs: VALID_EVENT_AT_MS,
      restTargetMs: REST_TARGET_MS,
    })
    expectIgnored(paused, {
      type: 'finishRequested',
      atMs: VALID_EVENT_AT_MS,
    })
    expectIgnored(paused, {
      type: 'workoutPaused',
      atMs: VALID_EVENT_AT_MS,
    })
  })

  it.each([
    ['active-set', startWorkout()],
    ['resting', restingWorkout()],
    ['resting-overtime', overtimeWorkout()],
  ] as const)(
    'finishes from %s and Continue restores the same live sub-state',
    (_name, liveState) => {
      expectLiveWorkout(liveState)
      const finishing = transitionWorkout(liveState, {
        type: 'finishRequested',
        atMs: 10_000,
      })

      expect(finishing.status).toBe('finishing')
      if (finishing.status !== 'finishing') {
        throw new Error('Expected a finishing workout')
      }

      expect(finishing.previous).toBe(liveState)

      const continued = transitionWorkout(finishing, {
        type: 'finishCancelled',
        atMs: 10_000,
      })

      expect(continued.status).toBe(liveState.status)
      expectLiveWorkout(continued)
      expect(continued.session.sets).toBe(liveState.session.sets)
      if (
        'rest' in continued &&
        (liveState.status === 'resting' ||
          liveState.status === 'resting-overtime')
      ) {
        expect(continued.rest).toEqual(liveState.rest)
      }
    },
  )

  it('allows a zero-set workout to finish and save', () => {
    const completed = transitionWorkout(finishingWorkout(), {
      type: 'sessionSaved',
    })

    expect(completed.status).toBe('completed')
    expect(completedSetCount(completed)).toBe(0)
  })

  it('saves the completed set timing from a finishing workout', () => {
    const completed = transitionWorkout(finishingWorkout(restingWorkout(3)), {
      type: 'sessionSaved',
    })

    expect(completed.status).toBe('completed')
    expect(completedSetCount(completed)).toBe(3)
  })

  it.each([
    startWorkout(),
    restingWorkout(),
    overtimeWorkout(),
    transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    }),
    finishingWorkout(restingWorkout()),
  ])('discards any unfinished workout back to idle', (state) => {
    expect(transitionWorkout(state, { type: 'workoutDiscarded' })).toEqual({
      status: 'idle',
    })
  })

  it('rejects non-monotonic timestamps and invalid rest targets without mutation', () => {
    const active = startWorkout()
    expectIgnored(active, {
      type: 'setCompleted',
      atMs: STARTED_AT_MS - 1,
      restTargetMs: REST_TARGET_MS,
    })
    expectIgnored(active, {
      type: 'setCompleted',
      atMs: 2_000,
      restTargetMs: -1,
    })

    const resting = restingWorkout()
    expectIgnored(resting, { type: 'workoutPaused', atMs: 1_999 })

    const paused = transitionWorkout(resting, {
      type: 'workoutPaused',
      atMs: 5_000,
    })
    expectIgnored(paused, { type: 'workoutResumed', atMs: 4_999 })
  })

  it('rejects events that are not valid for idle', () => {
    for (const event of [
      {
        type: 'setCompleted',
        atMs: VALID_EVENT_AT_MS,
        restTargetMs: REST_TARGET_MS,
      },
      { type: 'restTargetReached', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutPaused', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutResumed', atMs: VALID_EVENT_AT_MS },
      { type: 'finishRequested', atMs: VALID_EVENT_AT_MS },
      { type: 'finishCancelled', atMs: VALID_EVENT_AT_MS },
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
      { type: 'workoutStarted', atMs: VALID_EVENT_AT_MS },
      {
        type: 'setCompleted',
        atMs: VALID_EVENT_AT_MS,
        restTargetMs: REST_TARGET_MS,
      },
      { type: 'restTargetReached', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutPaused', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutResumed', atMs: VALID_EVENT_AT_MS },
      { type: 'finishRequested', atMs: VALID_EVENT_AT_MS },
      { type: 'finishCancelled', atMs: VALID_EVENT_AT_MS },
      { type: 'sessionSaved' },
      { type: 'workoutDiscarded' },
    ] satisfies WorkoutEvent[]) {
      expectIgnored(completed, event)
    }
  })
})
