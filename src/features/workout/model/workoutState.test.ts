import { describe, expect, it } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type LiveWorkoutState,
  type WorkoutEvent,
  type WorkoutState,
} from './workoutState'
import { calculateActiveDurationMs } from './workoutTiming'

const STARTED_AT_MS = 1_000
const VALID_EVENT_AT_MS = 20_000
const REST_TARGET_MS = 1_000

function startWorkout(): WorkoutState {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    sessionId: 'workout-fixture',
    atMs: STARTED_AT_MS,
  })
}

function restingWorkout(completedSetCount = 1): WorkoutState {
  let state = startWorkout()

  for (let index = 0; index < completedSetCount; index += 1) {
    state = transitionWorkout(state, {
      type: 'setCompleted',
      setId: `set-${index + 1}`,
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
          'setCompletionUndone',
          'restTargetReached',
          'restTargetAdjusted',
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
          'setCompletionUndone',
          'restTargetAdjusted',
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
        [
          'setCompletionUndone',
          'workoutResumed',
          'finishRequested',
          'workoutDiscarded',
        ],
      ],
      [
        'finishing',
        finishingWorkout(restingWorkout()),
        ['finishCancelled', 'sessionSaved', 'workoutDiscarded'],
      ],
      [
        'completed',
        transitionWorkout(finishingWorkout(), { type: 'sessionSaved' }),
        ['completionAcknowledged'],
      ],
    ] as const
    const events: WorkoutEvent[] = [
      {
        type: 'workoutStarted',
        sessionId: 'workout-fixture',
        atMs: VALID_EVENT_AT_MS,
      },
      {
        type: 'setCompleted',
        setId: 'matrix-set',
        atMs: VALID_EVENT_AT_MS,
        restTargetMs: REST_TARGET_MS,
      },
      {
        type: 'setCompletionUndone',
        setId: 'set-1',
        atMs: VALID_EVENT_AT_MS,
      },
      { type: 'restTargetReached', atMs: VALID_EVENT_AT_MS },
      { type: 'restTargetAdjusted', atMs: VALID_EVENT_AT_MS, deltaMs: 10_000 },
      { type: 'workoutPaused', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutResumed', atMs: VALID_EVENT_AT_MS },
      { type: 'finishRequested', atMs: VALID_EVENT_AT_MS },
      { type: 'finishCancelled', atMs: VALID_EVENT_AT_MS },
      { type: 'sessionSaved' },
      { type: 'completionAcknowledged' },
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

  it('starts exactly one workout from idle with a stable session identifier', () => {
    expectIgnored(initialWorkoutState, {
      type: 'workoutStarted',
      sessionId: '   ',
      atMs: STARTED_AT_MS,
    })

    const active = startWorkout()

    expect(active).toEqual({
      status: 'active-set',
      session: {
        id: 'workout-fixture',
        startedAtMs: STARTED_AT_MS,
        accumulatedPauseMs: 0,
        liveEventFloorAtMs: STARTED_AT_MS,
        sets: [],
      },
    })
    expectIgnored(active, {
      type: 'workoutStarted',
      sessionId: 'workout-fixture',
      atMs: VALID_EVENT_AT_MS,
    })
  })

  it('completes sets into rest and starts a fresh rest when completing the next set', () => {
    const firstRest = restingWorkout()
    const nextRest = transitionWorkout(firstRest, {
      type: 'setCompleted',
      setId: 'set-next',
      atMs: 2_500,
      restTargetMs: 2_000,
    })
    const overtimeNextRest = transitionWorkout(overtimeWorkout(), {
      type: 'setCompleted',
      setId: 'set-overtime-next',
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

  it('rejects an empty or duplicate stable set identifier', () => {
    const resting = restingWorkout()

    expectIgnored(startWorkout(), {
      type: 'setCompleted',
      setId: '   ',
      atMs: 2_000,
      restTargetMs: REST_TARGET_MS,
    })
    expectIgnored(resting, {
      type: 'setCompleted',
      setId: 'set-1',
      atMs: 2_500,
      restTargetMs: REST_TARGET_MS,
    })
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

  it('does not allow set completion or another pause while paused', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    })

    expectIgnored(paused, {
      type: 'setCompleted',
      setId: 'set-fixture',
      atMs: VALID_EVENT_AT_MS,
      restTargetMs: REST_TARGET_MS,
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
      setId: 'set-fixture',
      atMs: STARTED_AT_MS - 1,
      restTargetMs: REST_TARGET_MS,
    })
    expectIgnored(active, {
      type: 'setCompleted',
      setId: 'set-fixture',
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
        setId: 'matrix-set',
        atMs: VALID_EVENT_AT_MS,
        restTargetMs: REST_TARGET_MS,
      },
      { type: 'restTargetReached', atMs: VALID_EVENT_AT_MS },
      { type: 'restTargetAdjusted', atMs: VALID_EVENT_AT_MS, deltaMs: 10_000 },
      { type: 'workoutPaused', atMs: VALID_EVENT_AT_MS },
      { type: 'workoutResumed', atMs: VALID_EVENT_AT_MS },
      { type: 'finishRequested', atMs: VALID_EVENT_AT_MS },
      { type: 'finishCancelled', atMs: VALID_EVENT_AT_MS },
      { type: 'sessionSaved' },
      { type: 'completionAcknowledged' },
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
      {
        type: 'workoutStarted',
        sessionId: 'workout-fixture',
        atMs: VALID_EVENT_AT_MS,
      },
      {
        type: 'setCompleted',
        setId: 'matrix-set',
        atMs: VALID_EVENT_AT_MS,
        restTargetMs: REST_TARGET_MS,
      },
      { type: 'restTargetReached', atMs: VALID_EVENT_AT_MS },
      { type: 'restTargetAdjusted', atMs: VALID_EVENT_AT_MS, deltaMs: 10_000 },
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

  it('finishes a paused workout without counting the pause', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    })
    const finishing = transitionWorkout(paused, {
      type: 'finishRequested',
      atMs: 65_000,
    })
    const direct = transitionWorkout(restingWorkout(), {
      type: 'finishRequested',
      atMs: 5_000,
    })
    if (finishing.status !== 'finishing' || direct.status !== 'finishing') {
      throw new Error('Expected finishing workouts')
    }

    expect(
      calculateActiveDurationMs(finishing.session, finishing.finishedAtMs),
    ).toBe(calculateActiveDurationMs(direct.session, direct.finishedAtMs))
    expect(
      transitionWorkout(finishing, { type: 'finishCancelled', atMs: 66_000 })
        .status,
    ).toBe('resting')
    // A finish from before the pause is not one.
    expectIgnored(paused, { type: 'finishRequested', atMs: 4_999 })
  })

  it('preserves stable session identity across suspension, finish continuation, and save', () => {
    const started = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      sessionId: 'session-stable-id',
      atMs: 1_000,
    })
    const paused = transitionWorkout(started, {
      type: 'workoutPaused',
      atMs: 2_000,
    })
    const resumed = transitionWorkout(paused, {
      type: 'workoutResumed',
      atMs: 3_000,
    })
    const finishing = transitionWorkout(resumed, {
      type: 'finishRequested',
      atMs: 4_000,
    })
    const continued = transitionWorkout(finishing, {
      type: 'finishCancelled',
      atMs: 5_000,
    })
    const finishingAgain = transitionWorkout(continued, {
      type: 'finishRequested',
      atMs: 6_000,
    })
    const completed = transitionWorkout(finishingAgain, {
      type: 'sessionSaved',
    })

    const sessionIds = [
      started,
      paused,
      resumed,
      finishing,
      continued,
      finishingAgain,
      completed,
    ].map((state) => {
      switch (state.status) {
        case 'idle':
          return null
        case 'paused':
          return state.previous.session.id
        case 'active-set':
        case 'resting':
        case 'resting-overtime':
        case 'finishing':
        case 'completed':
          return state.session.id
      }
    })

    expect(sessionIds).toEqual(Array(7).fill('session-stable-id'))
  })

  it('preserves stable set identity through rest and overtime independently of set numbering', () => {
    let state = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      sessionId: 'session-set-id-fixture',
      atMs: 1_000,
    })
    state = transitionWorkout(state, {
      type: 'setCompleted',
      setId: 'opaque-set-alpha',
      atMs: 2_000,
      restTargetMs: 1_000,
    })
    state = transitionWorkout(state, { type: 'restTargetReached', atMs: 3_000 })

    if (state.status !== 'resting-overtime') {
      throw new Error('Expected overtime fixture')
    }
    expect(state.session.sets[0]).toMatchObject({
      id: 'opaque-set-alpha',
      setNumber: 1,
    })

    state = transitionWorkout(state, {
      type: 'setCompleted',
      setId: 'opaque-set-zeta',
      atMs: 4_000,
      restTargetMs: 1_000,
    })

    if (state.status !== 'resting') {
      throw new Error('Expected resting fixture')
    }
    expect(
      state.session.sets.map(({ id, setNumber }) => ({ id, setNumber })),
    ).toEqual([
      { id: 'opaque-set-alpha', setNumber: 1 },
      { id: 'opaque-set-zeta', setNumber: 2 },
    ])
  })
})
