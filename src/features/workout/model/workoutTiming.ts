import type {
  LiveWorkoutState,
  RestPeriodTiming,
  WorkoutSessionTiming,
  WorkoutState,
} from './workoutState'

export type RestTimingSnapshot = Readonly<{
  targetMs: number
  elapsedMs: number
  remainingMs: number
  overtimeMs: number
}>

function elapsedFrom(startedAtMs: number, atMs: number) {
  if (!Number.isFinite(atMs)) {
    return 0
  }

  return Math.max(0, atMs - startedAtMs)
}

export function calculateActiveDurationMs(
  session: WorkoutSessionTiming,
  atMs: number,
) {
  return Math.max(
    0,
    elapsedFrom(session.startedAtMs, atMs) - session.accumulatedPauseMs,
  )
}

function getSession(state: WorkoutState): WorkoutSessionTiming | null {
  switch (state.status) {
    case 'idle':
      return null
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
      return state.session
    case 'paused':
      return state.previous.session
    case 'finishing':
    case 'completed':
      return state.session
  }
}

function getRestingLiveState(
  state: WorkoutState,
): Extract<
  LiveWorkoutState,
  { status: 'resting' | 'resting-overtime' }
> | null {
  if (state.status === 'resting' || state.status === 'resting-overtime') {
    return state
  }

  if (
    state.status === 'paused' &&
    (state.previous.status === 'resting' ||
      state.previous.status === 'resting-overtime')
  ) {
    return state.previous
  }

  return null
}

function getRestReferenceTimeMs(state: WorkoutState, nowMs: number) {
  if (state.status === 'paused') {
    return state.pausedAtMs
  }

  return nowMs
}

function calculateRestTiming(
  rest: RestPeriodTiming,
  atMs: number,
): RestTimingSnapshot {
  const elapsedMs = elapsedFrom(rest.startedAtMs, atMs)
  const remainingMs = rest.targetDurationMs - elapsedMs

  return {
    targetMs: rest.targetDurationMs,
    elapsedMs,
    remainingMs,
    overtimeMs: Math.max(0, -remainingMs),
  }
}

export function getActiveDurationMs(state: WorkoutState, nowMs: number) {
  const session = getSession(state)
  if (!session) {
    return 0
  }

  switch (state.status) {
    case 'idle':
      return 0
    case 'paused':
      return calculateActiveDurationMs(session, state.pausedAtMs)
    case 'finishing':
    case 'completed':
      return calculateActiveDurationMs(session, state.finishedAtMs)
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
      return calculateActiveDurationMs(session, nowMs)
  }
}

export function getWallClockSpanMs(state: WorkoutState, nowMs: number) {
  const session = getSession(state)
  if (!session) {
    return 0
  }

  switch (state.status) {
    case 'idle':
      return 0
    case 'finishing':
    case 'completed':
      return elapsedFrom(session.startedAtMs, state.finishedAtMs)
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
    case 'paused':
      return elapsedFrom(session.startedAtMs, nowMs)
  }
}

export function getRestTiming(
  state: WorkoutState,
  nowMs: number,
): RestTimingSnapshot | null {
  const restingState = getRestingLiveState(state)
  if (!restingState) {
    return null
  }

  return calculateRestTiming(
    restingState.rest,
    getRestReferenceTimeMs(state, nowMs),
  )
}
