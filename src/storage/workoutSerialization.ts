import type {
  CompletedWorkoutState,
  LiveWorkoutState,
  RestPeriodTiming,
  WorkoutSessionTiming,
  WorkoutSetTiming,
  WorkoutState,
} from '../features/workout/model/workoutState'
import { PersistedDataError } from './storageErrors'

export type ActiveWorkoutState = Exclude<
  WorkoutState,
  { status: 'idle' | 'completed' }
>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function expectRecord(value: unknown, description: string) {
  if (!isRecord(value)) {
    throw new PersistedDataError(`${description} must be an object`)
  }
  return value
}

function expectExactKeys(
  value: Record<string, unknown>,
  expectedKeys: readonly string[],
  description: string,
) {
  const actualKeys = Object.keys(value).sort()
  const expected = [...expectedKeys].sort()
  if (
    actualKeys.length !== expected.length ||
    actualKeys.some((key, index) => key !== expected[index])
  ) {
    throw new PersistedDataError(`${description} contains an unexpected shape`)
  }
}

function expectNonEmptyString(value: unknown, description: string) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new PersistedDataError(`${description} must be a non-empty string`)
  }
  return value
}

function expectDuration(value: unknown, description: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new PersistedDataError(`${description} must be a non-negative number`)
  }
  return value
}

function expectPositiveInteger(value: unknown, description: string) {
  if (!Number.isInteger(value) || typeof value !== 'number' || value <= 0) {
    throw new PersistedDataError(`${description} must be a positive integer`)
  }
  return value
}

function parseSet(value: unknown, index: number): WorkoutSetTiming {
  const record = expectRecord(value, `session.sets[${index}]`)
  const hasRestInterval = Object.hasOwn(record, 'restIntervalMs')
  const hasLegacyActualRest = Object.hasOwn(record, 'actualRestMs')
  if (hasRestInterval === hasLegacyActualRest) {
    throw new PersistedDataError(
      `session.sets[${index}] contains an unexpected shape`,
    )
  }

  expectExactKeys(
    record,
    [
      'id',
      'setNumber',
      'completedAtMs',
      'activeElapsedAtCompletionMs',
      'restTargetMs',
      hasRestInterval ? 'restIntervalMs' : 'actualRestMs',
    ],
    `session.sets[${index}]`,
  )

  const setNumber = expectPositiveInteger(
    record.setNumber,
    `session.sets[${index}].setNumber`,
  )
  if (setNumber !== index + 1) {
    throw new PersistedDataError(
      `session.sets[${index}].setNumber does not match its chronological position`,
    )
  }

  const persistedRestInterval = hasRestInterval
    ? record.restIntervalMs
    : record.actualRestMs
  const restIntervalMs =
    persistedRestInterval === null
      ? null
      : expectDuration(
          persistedRestInterval,
          `session.sets[${index}].restIntervalMs`,
        )

  return {
    id: expectNonEmptyString(record.id, `session.sets[${index}].id`),
    setNumber,
    completedAtMs: expectDuration(
      record.completedAtMs,
      `session.sets[${index}].completedAtMs`,
    ),
    activeElapsedAtCompletionMs: expectDuration(
      record.activeElapsedAtCompletionMs,
      `session.sets[${index}].activeElapsedAtCompletionMs`,
    ),
    restTargetMs: expectDuration(
      record.restTargetMs,
      `session.sets[${index}].restTargetMs`,
    ),
    restIntervalMs,
  }
}

function getImpliedPauseAtSetMs(
  session: WorkoutSessionTiming,
  set: WorkoutSetTiming,
) {
  return (
    set.completedAtMs - session.startedAtMs - set.activeElapsedAtCompletionMs
  )
}

function validatePauseHistory(session: WorkoutSessionTiming) {
  let previousImpliedPauseMs = 0
  let intervalBoundaryMs = session.startedAtMs
  let minimumResumeFloorAtMs = session.startedAtMs

  for (const set of session.sets) {
    const impliedPauseMs = getImpliedPauseAtSetMs(session, set)
    if (impliedPauseMs < 0) {
      throw new PersistedDataError(
        'session set completion cannot imply negative accumulated pause',
      )
    }
    if (impliedPauseMs < previousImpliedPauseMs) {
      throw new PersistedDataError(
        'session implied accumulated pause must be monotonic across sets',
      )
    }
    if (impliedPauseMs > session.accumulatedPauseMs) {
      throw new PersistedDataError(
        'session set completion cannot imply more pause than the current session pause total',
      )
    }

    const intervalPauseMs = impliedPauseMs - previousImpliedPauseMs
    if (intervalPauseMs > 0) {
      minimumResumeFloorAtMs = Math.max(
        minimumResumeFloorAtMs,
        intervalBoundaryMs + intervalPauseMs,
      )
    }

    previousImpliedPauseMs = impliedPauseMs
    intervalBoundaryMs = set.completedAtMs
  }

  const postFinalSetPauseMs =
    session.accumulatedPauseMs - previousImpliedPauseMs
  if (postFinalSetPauseMs > 0) {
    minimumResumeFloorAtMs = Math.max(
      minimumResumeFloorAtMs,
      intervalBoundaryMs + postFinalSetPauseMs,
    )
  }

  if (session.liveEventFloorAtMs < minimumResumeFloorAtMs) {
    throw new PersistedDataError(
      'session.liveEventFloorAtMs cannot precede snapshot-proven Resume chronology',
    )
  }
}

function parseSession(value: unknown): WorkoutSessionTiming {
  const record = expectRecord(value, 'session')
  expectExactKeys(
    record,
    ['id', 'startedAtMs', 'accumulatedPauseMs', 'liveEventFloorAtMs', 'sets'],
    'session',
  )

  if (!Array.isArray(record.sets)) {
    throw new PersistedDataError('session.sets must be an array')
  }

  const session: WorkoutSessionTiming = {
    id: expectNonEmptyString(record.id, 'session.id'),
    startedAtMs: expectDuration(record.startedAtMs, 'session.startedAtMs'),
    accumulatedPauseMs: expectDuration(
      record.accumulatedPauseMs,
      'session.accumulatedPauseMs',
    ),
    liveEventFloorAtMs: expectDuration(
      record.liveEventFloorAtMs,
      'session.liveEventFloorAtMs',
    ),
    sets: record.sets.map(parseSet),
  }

  const setIds = new Set<string>()
  for (const set of session.sets) {
    if (setIds.has(set.id)) {
      throw new PersistedDataError('session set identifiers must be unique')
    }
    setIds.add(set.id)
  }

  if (session.liveEventFloorAtMs < session.startedAtMs) {
    throw new PersistedDataError(
      'session.liveEventFloorAtMs cannot precede session.startedAtMs',
    )
  }

  const acceptedChronologySpanMs =
    session.liveEventFloorAtMs - session.startedAtMs
  if (session.accumulatedPauseMs > acceptedChronologySpanMs) {
    throw new PersistedDataError(
      'session.accumulatedPauseMs cannot exceed accepted live chronology span',
    )
  }

  let previousCompletion = session.startedAtMs
  let previousActiveElapsed = 0
  for (const [index, set] of session.sets.entries()) {
    if (set.completedAtMs < previousCompletion) {
      throw new PersistedDataError(
        'session set completion timestamps must be monotonic',
      )
    }

    if (set.activeElapsedAtCompletionMs < previousActiveElapsed) {
      throw new PersistedDataError(
        'session active completion points must be monotonic',
      )
    }

    const wallClockSpanAtCompletionMs = set.completedAtMs - session.startedAtMs
    if (set.activeElapsedAtCompletionMs > wallClockSpanAtCompletionMs) {
      throw new PersistedDataError(
        'session active completion point cannot exceed wall-clock span at completion',
      )
    }
    const minimumActiveElapsedMs = Math.max(
      0,
      wallClockSpanAtCompletionMs - session.accumulatedPauseMs,
    )
    if (set.activeElapsedAtCompletionMs < minimumActiveElapsedMs) {
      throw new PersistedDataError(
        'session active completion point cannot be below the current pause-budget lower bound',
      )
    }

    const nextSet = session.sets[index + 1]
    if (nextSet) {
      if (set.restIntervalMs === null) {
        throw new PersistedDataError(
          'session rest before a later set must already be closed',
        )
      }

      const expectedRestIntervalMs =
        nextSet.activeElapsedAtCompletionMs - set.activeElapsedAtCompletionMs
      if (set.restIntervalMs !== expectedRestIntervalMs) {
        throw new PersistedDataError(
          'session intermediate rest must match active-time history',
        )
      }
    }

    previousCompletion = set.completedAtMs
    previousActiveElapsed = set.activeElapsedAtCompletionMs
  }

  validatePauseHistory(session)

  return session
}

function parseRest(value: unknown): RestPeriodTiming {
  const record = expectRecord(value, 'rest')
  expectExactKeys(record, ['startedAtMs', 'targetDurationMs'], 'rest')

  return {
    startedAtMs: expectDuration(record.startedAtMs, 'rest.startedAtMs'),
    targetDurationMs: expectDuration(
      record.targetDurationMs,
      'rest.targetDurationMs',
    ),
  }
}

function validateLiveRestState(
  session: WorkoutSessionTiming,
  rest: RestPeriodTiming,
) {
  const owningSet = session.sets[session.sets.length - 1]
  if (!owningSet) {
    throw new PersistedDataError(
      'live rest must be owned by a completed workout set',
    )
  }

  if (owningSet.restIntervalMs !== null) {
    throw new PersistedDataError(
      'live rest cannot reference a set whose rest is already closed',
    )
  }

  if (rest.targetDurationMs !== owningSet.restTargetMs) {
    throw new PersistedDataError(
      'live rest target must match its owning set rest target',
    )
  }

  const pauseAtOwningSetMs = getImpliedPauseAtSetMs(session, owningSet)
  const pauseAfterOwningSetMs = session.accumulatedPauseMs - pauseAtOwningSetMs
  const expectedRestStartedAtMs =
    owningSet.completedAtMs + pauseAfterOwningSetMs

  if (rest.startedAtMs !== expectedRestStartedAtMs) {
    throw new PersistedDataError(
      'live rest start must match the owning set plus post-set suspension',
    )
  }
}

function validateFinalRestIntervalClosed(
  session: WorkoutSessionTiming,
  description: string,
) {
  const finalSet = session.sets[session.sets.length - 1]
  if (finalSet && finalSet.restIntervalMs === null) {
    throw new PersistedDataError(`${description} must close its final rest`)
  }
}

function validateFinalRestIntervalAgainstFinish(
  session: WorkoutSessionTiming,
  finishedAtMs: number,
  description: string,
) {
  const finalSet = session.sets[session.sets.length - 1]
  if (!finalSet || finalSet.restIntervalMs === null) {
    return
  }

  const activeElapsedAtFinishMs = Math.max(
    0,
    finishedAtMs - session.startedAtMs - session.accumulatedPauseMs,
  )
  const expectedFinalRestIntervalMs =
    activeElapsedAtFinishMs - finalSet.activeElapsedAtCompletionMs

  if (
    expectedFinalRestIntervalMs < 0 ||
    finalSet.restIntervalMs !== expectedFinalRestIntervalMs
  ) {
    throw new PersistedDataError(
      `${description} final rest must match Finish active-time history`,
    )
  }
}

function validateSameSetExceptFinalRestInterval(
  previousSet: WorkoutSetTiming,
  finishedSet: WorkoutSetTiming,
  isFinalSet: boolean,
) {
  if (
    previousSet.id !== finishedSet.id ||
    previousSet.setNumber !== finishedSet.setNumber ||
    previousSet.completedAtMs !== finishedSet.completedAtMs ||
    previousSet.activeElapsedAtCompletionMs !==
      finishedSet.activeElapsedAtCompletionMs ||
    previousSet.restTargetMs !== finishedSet.restTargetMs ||
    (!isFinalSet && previousSet.restIntervalMs !== finishedSet.restIntervalMs)
  ) {
    throw new PersistedDataError(
      'finishing session must preserve its pre-finish session history',
    )
  }
}

function validateFinishingSession(
  previous: LiveWorkoutState,
  session: WorkoutSessionTiming,
  finishedAtMs: number,
) {
  const previousSession = previous.session
  if (
    session.id !== previousSession.id ||
    session.startedAtMs !== previousSession.startedAtMs ||
    session.accumulatedPauseMs !== previousSession.accumulatedPauseMs ||
    session.liveEventFloorAtMs !== previousSession.liveEventFloorAtMs ||
    session.sets.length !== previousSession.sets.length
  ) {
    throw new PersistedDataError(
      'finishing session must preserve its pre-finish session',
    )
  }

  for (const [index, previousSet] of previousSession.sets.entries()) {
    const finishedSet = session.sets[index]
    if (!finishedSet) {
      throw new PersistedDataError(
        'finishing session must preserve its pre-finish set history',
      )
    }
    validateSameSetExceptFinalRestInterval(
      previousSet,
      finishedSet,
      index === previousSession.sets.length - 1,
    )
  }

  const previousFinalSet = previousSession.sets[previousSession.sets.length - 1]
  const finishedFinalSet = session.sets[session.sets.length - 1]

  if (previous.status === 'active-set') {
    if (previousFinalSet || finishedFinalSet) {
      throw new PersistedDataError(
        'active-set finishing session cannot contain completed sets',
      )
    }
    return
  }

  if (
    !previousFinalSet ||
    !finishedFinalSet ||
    previousFinalSet.restIntervalMs !== null
  ) {
    throw new PersistedDataError(
      'finishing rest state must preserve one open final rest before Finish',
    )
  }

  const expectedFinalRestIntervalMs = finishedAtMs - previous.rest.startedAtMs
  if (
    expectedFinalRestIntervalMs < 0 ||
    finishedFinalSet.restIntervalMs !== expectedFinalRestIntervalMs
  ) {
    throw new PersistedDataError(
      'finishing session may only close the pre-finish final rest at Finish',
    )
  }
}

function getSessionChronologyFloor(session: WorkoutSessionTiming) {
  const lastSet = session.sets[session.sets.length - 1]
  return Math.max(
    session.startedAtMs,
    session.liveEventFloorAtMs,
    lastSet?.completedAtMs ?? session.startedAtMs,
  )
}

function getLiveChronologyFloor(state: LiveWorkoutState) {
  if (state.status === 'active-set') {
    return getSessionChronologyFloor(state.session)
  }

  return Math.max(
    getSessionChronologyFloor(state.session),
    state.rest.startedAtMs,
  )
}

function getLiveTimingFloor(state: LiveWorkoutState) {
  const lastSet = state.session.sets[state.session.sets.length - 1]
  const sessionTimingFloor = Math.max(
    state.session.startedAtMs,
    lastSet?.completedAtMs ?? state.session.startedAtMs,
  )

  return state.status === 'active-set'
    ? sessionTimingFloor
    : Math.max(sessionTimingFloor, state.rest.startedAtMs)
}

function parseLiveState(value: unknown): LiveWorkoutState {
  const record = expectRecord(value, 'live workout state')
  const status = record.status

  if (status === 'active-set') {
    expectExactKeys(record, ['status', 'session'], 'active-set state')
    const session = parseSession(record.session)
    if (session.sets.length !== 0) {
      throw new PersistedDataError(
        'active-set state cannot contain completed workout sets',
      )
    }
    return { status, session }
  }

  if (status === 'resting' || status === 'resting-overtime') {
    expectExactKeys(record, ['status', 'session', 'rest'], `${status} state`)
    const session = parseSession(record.session)
    const rest = parseRest(record.rest)
    validateLiveRestState(session, rest)
    if (
      status === 'resting-overtime' &&
      session.liveEventFloorAtMs < rest.startedAtMs + rest.targetDurationMs
    ) {
      throw new PersistedDataError(
        'resting-overtime must preserve an accepted target-reached chronology boundary',
      )
    }
    return {
      status,
      session,
      rest,
    }
  }

  throw new PersistedDataError('Expected a live workout state')
}

function parseWorkoutState(value: unknown): WorkoutState {
  const record = expectRecord(value, 'workout state')
  const status = record.status

  switch (status) {
    case 'idle':
      expectExactKeys(record, ['status'], 'idle state')
      return { status }
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
      return parseLiveState(record)
    case 'paused': {
      expectExactKeys(
        record,
        ['status', 'previous', 'pausedAtMs'],
        'paused state',
      )
      const previous = parseLiveState(record.previous)
      const pausedAtMs = expectDuration(record.pausedAtMs, 'paused.pausedAtMs')
      if (pausedAtMs < getLiveTimingFloor(previous)) {
        throw new PersistedDataError(
          'paused.pausedAtMs cannot precede live workout timing',
        )
      }
      return { status, previous, pausedAtMs }
    }
    case 'finishing': {
      expectExactKeys(
        record,
        ['status', 'previous', 'session', 'finishedAtMs'],
        'finishing state',
      )
      const previous = parseLiveState(record.previous)
      const session = parseSession(record.session)
      const finishedAtMs = expectDuration(
        record.finishedAtMs,
        'finishing.finishedAtMs',
      )
      if (finishedAtMs < getLiveChronologyFloor(previous)) {
        throw new PersistedDataError(
          'finishing.finishedAtMs cannot precede accepted live chronology',
        )
      }
      validateFinalRestIntervalClosed(session, 'finishing session')
      validateFinishingSession(previous, session, finishedAtMs)
      validateFinalRestIntervalAgainstFinish(
        session,
        finishedAtMs,
        'finishing session',
      )
      return { status, previous, session, finishedAtMs }
    }
    case 'completed': {
      expectExactKeys(
        record,
        ['status', 'session', 'finishedAtMs'],
        'completed state',
      )
      const session = parseSession(record.session)
      const finishedAtMs = expectDuration(
        record.finishedAtMs,
        'completed.finishedAtMs',
      )
      if (finishedAtMs < getSessionChronologyFloor(session)) {
        throw new PersistedDataError(
          'completed.finishedAtMs cannot precede accepted session chronology',
        )
      }
      validateFinalRestIntervalClosed(session, 'completed session')
      validateFinalRestIntervalAgainstFinish(
        session,
        finishedAtMs,
        'completed session',
      )
      return { status, session, finishedAtMs }
    }
    default:
      throw new PersistedDataError(
        'Persisted workout state has an unknown status',
      )
  }
}

function cloneSet(set: WorkoutSetTiming): WorkoutSetTiming {
  return {
    id: set.id,
    setNumber: set.setNumber,
    completedAtMs: set.completedAtMs,
    activeElapsedAtCompletionMs: set.activeElapsedAtCompletionMs,
    restTargetMs: set.restTargetMs,
    restIntervalMs: set.restIntervalMs,
  }
}

function cloneSession(session: WorkoutSessionTiming): WorkoutSessionTiming {
  return {
    id: session.id,
    startedAtMs: session.startedAtMs,
    accumulatedPauseMs: session.accumulatedPauseMs,
    liveEventFloorAtMs: session.liveEventFloorAtMs,
    sets: session.sets.map(cloneSet),
  }
}

function cloneRest(rest: RestPeriodTiming): RestPeriodTiming {
  return {
    startedAtMs: rest.startedAtMs,
    targetDurationMs: rest.targetDurationMs,
  }
}

function cloneLiveState(state: LiveWorkoutState): LiveWorkoutState {
  if (state.status === 'active-set') {
    return { status: state.status, session: cloneSession(state.session) }
  }

  return {
    status: state.status,
    session: cloneSession(state.session),
    rest: cloneRest(state.rest),
  }
}

function cloneWorkoutState(state: WorkoutState): WorkoutState {
  switch (state.status) {
    case 'idle':
      return { status: state.status }
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
      return cloneLiveState(state)
    case 'paused':
      return {
        status: state.status,
        previous: cloneLiveState(state.previous),
        pausedAtMs: state.pausedAtMs,
      }
    case 'finishing':
      return {
        status: state.status,
        previous: cloneLiveState(state.previous),
        session: cloneSession(state.session),
        finishedAtMs: state.finishedAtMs,
      }
    case 'completed':
      return {
        status: state.status,
        session: cloneSession(state.session),
        finishedAtMs: state.finishedAtMs,
      }
  }
}

export function serializeActiveWorkoutState(
  state: ActiveWorkoutState,
): Record<string, unknown> {
  return cloneWorkoutState(state) as unknown as Record<string, unknown>
}

export function deserializeActiveWorkoutState(
  value: unknown,
): ActiveWorkoutState {
  const state = parseWorkoutState(value)
  if (state.status === 'idle' || state.status === 'completed') {
    throw new PersistedDataError(
      'Active workout store contains a non-active state',
    )
  }

  return state
}

export function serializeCompletedSession(
  state: CompletedWorkoutState,
): Record<string, unknown> {
  return cloneWorkoutState(state) as unknown as Record<string, unknown>
}

export function deserializeCompletedSession(
  value: unknown,
): CompletedWorkoutState {
  const state = parseWorkoutState(value)
  if (state.status !== 'completed') {
    throw new PersistedDataError(
      'Completed session store contains a non-completed state',
    )
  }

  return state
}
