import { calculateActiveDurationMs } from './workoutTiming'

export type WorkoutSetTiming = Readonly<{
  id: string
  setNumber: number
  completedAtMs: number
  activeElapsedAtCompletionMs: number
  restTargetMs: number
  /** Active elapsed time until the next set completion or workout Finish. */
  postSetIntervalMs: number | null
}>

export type WorkoutSessionTiming = Readonly<{
  id: string
  startedAtMs: number
  accumulatedPauseMs: number
  liveEventFloorAtMs: number
  sets: readonly WorkoutSetTiming[]
}>

export type RestPeriodTiming = Readonly<{
  startedAtMs: number
  targetDurationMs: number
}>

export type IdleWorkoutState = Readonly<{
  status: 'idle'
}>

export type ActiveSetWorkoutState = Readonly<{
  status: 'active-set'
  session: WorkoutSessionTiming
}>

export type RestingWorkoutState = Readonly<{
  status: 'resting'
  session: WorkoutSessionTiming
  rest: RestPeriodTiming
}>

export type RestingOvertimeWorkoutState = Readonly<{
  status: 'resting-overtime'
  session: WorkoutSessionTiming
  rest: RestPeriodTiming
}>

export type LiveWorkoutState =
  ActiveSetWorkoutState | RestingWorkoutState | RestingOvertimeWorkoutState

export type PausedWorkoutState = Readonly<{
  status: 'paused'
  previous: LiveWorkoutState
  pausedAtMs: number
}>

export type FinishingWorkoutState = Readonly<{
  status: 'finishing'
  previous: LiveWorkoutState
  session: WorkoutSessionTiming
  finishedAtMs: number
}>

export type CompletedWorkoutState = Readonly<{
  status: 'completed'
  session: WorkoutSessionTiming
  finishedAtMs: number
}>

/** A workout that is not over yet. */
export type ActiveWorkoutState =
  LiveWorkoutState | PausedWorkoutState | FinishingWorkoutState

export type WorkoutState =
  | IdleWorkoutState
  | LiveWorkoutState
  | PausedWorkoutState
  | FinishingWorkoutState
  | CompletedWorkoutState

export type WorkoutEvent =
  | Readonly<{ type: 'workoutStarted'; atMs: number; sessionId: string }>
  | Readonly<{
      type: 'setCompleted'
      atMs: number
      setId: string
      restTargetMs: number
    }>
  | Readonly<{ type: 'restTargetReached'; atMs: number }>
  | Readonly<{ type: 'setCompletionUndone'; setId: string; atMs: number }>
  | Readonly<{ type: 'restTargetAdjusted'; atMs: number; deltaMs: number }>
  | Readonly<{ type: 'workoutPaused'; atMs: number }>
  | Readonly<{ type: 'workoutResumed'; atMs: number }>
  | Readonly<{ type: 'finishRequested'; atMs: number }>
  | Readonly<{ type: 'finishCancelled'; atMs: number }>
  | Readonly<{ type: 'sessionSaved' }>
  | Readonly<{ type: 'completionAcknowledged' }>
  | Readonly<{ type: 'workoutDiscarded' }>

export const initialWorkoutState: IdleWorkoutState = { status: 'idle' }

export function isLiveWorkoutState(
  state: WorkoutState,
): state is LiveWorkoutState {
  return (
    state.status === 'active-set' ||
    state.status === 'resting' ||
    state.status === 'resting-overtime'
  )
}

function isTimestamp(value: number) {
  return Number.isFinite(value) && value >= 0
}

function isDuration(value: number) {
  return Number.isFinite(value) && value >= 0
}

function isIdentifier(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function getLastSet(session: WorkoutSessionTiming) {
  return session.sets[session.sets.length - 1]
}

function getLiveTimestampFloor(state: LiveWorkoutState) {
  const lastSet = getLastSet(state.session)
  let floor = Math.max(
    state.session.liveEventFloorAtMs,
    lastSet?.completedAtMs ?? state.session.startedAtMs,
  )

  if (state.status === 'resting' || state.status === 'resting-overtime') {
    floor = Math.max(floor, state.rest.startedAtMs)
  }

  return floor
}

function advanceLiveEventFloor(
  session: WorkoutSessionTiming,
  atMs: number,
): WorkoutSessionTiming {
  return {
    ...session,
    liveEventFloorAtMs: Math.max(session.liveEventFloorAtMs, atMs),
  }
}

function closePostSetInterval(
  session: WorkoutSessionTiming,
  rest: RestPeriodTiming,
  atMs: number,
): WorkoutSessionTiming {
  const lastSet = getLastSet(session)
  if (!lastSet) {
    return session
  }

  const postSetIntervalMs = Math.max(0, atMs - rest.startedAtMs)
  const updatedLastSet: WorkoutSetTiming = { ...lastSet, postSetIntervalMs }

  return {
    ...session,
    sets: [...session.sets.slice(0, -1), updatedLastSet],
  }
}

function closeOpenRest(state: LiveWorkoutState, atMs: number) {
  if (state.status === 'active-set') {
    return state.session
  }

  return closePostSetInterval(state.session, state.rest, atMs)
}

function undoLatestSetCompletion(
  state: RestingWorkoutState | RestingOvertimeWorkoutState,
  setId: string,
  eventAtMs: number,
  timingAtMs: number,
): LiveWorkoutState | null {
  const latestSet = getLastSet(state.session)
  if (!latestSet || latestSet.id !== setId) {
    return null
  }

  const remainingSets = state.session.sets.slice(0, -1)
  let session = advanceLiveEventFloor(
    { ...state.session, sets: remainingSets },
    eventAtMs,
  )

  const previousSet = remainingSets[remainingSets.length - 1]
  if (!previousSet) {
    return { status: 'active-set', session }
  }
  if (previousSet.postSetIntervalMs === null) {
    return null
  }

  const activeElapsedSinceLatestCompletionMs = Math.max(
    0,
    calculateActiveDurationMs(state.session, timingAtMs) -
      latestSet.activeElapsedAtCompletionMs,
  )
  const restoredElapsedMs =
    previousSet.postSetIntervalMs + activeElapsedSinceLatestCompletionMs
  const restoredSet: WorkoutSetTiming = {
    ...previousSet,
    postSetIntervalMs: null,
  }
  session = {
    ...session,
    sets: [...remainingSets.slice(0, -1), restoredSet],
  }
  const rest: RestPeriodTiming = {
    startedAtMs: timingAtMs - restoredElapsedMs,
    targetDurationMs: restoredSet.restTargetMs,
  }

  return {
    status:
      restoredElapsedMs >= restoredSet.restTargetMs
        ? 'resting-overtime'
        : 'resting',
    session,
    rest,
  }
}

function shiftLiveAfterSuspension(
  state: LiveWorkoutState,
  suspensionMs: number,
  resumedAtMs: number,
): LiveWorkoutState {
  const session: WorkoutSessionTiming = {
    ...advanceLiveEventFloor(state.session, resumedAtMs),
    accumulatedPauseMs: state.session.accumulatedPauseMs + suspensionMs,
  }

  if (state.status === 'active-set') {
    return { ...state, session }
  }

  return {
    ...state,
    session,
    rest: {
      ...state.rest,
      startedAtMs: state.rest.startedAtMs + suspensionMs,
    },
  }
}

/** The same workout, as if it had all happened earlier. */
function moveBack(state: PausedWorkoutState, byMs: number): PausedWorkoutState {
  const { previous } = state
  const session: WorkoutSessionTiming = {
    ...previous.session,
    startedAtMs: previous.session.startedAtMs - byMs,
    liveEventFloorAtMs: previous.session.liveEventFloorAtMs - byMs,
    sets: previous.session.sets.map((set) => ({
      ...set,
      completedAtMs: set.completedAtMs - byMs,
    })),
  }
  return {
    ...state,
    pausedAtMs: state.pausedAtMs - byMs,
    previous:
      previous.status === 'active-set'
        ? { ...previous, session }
        : {
            ...previous,
            session,
            rest: {
              ...previous.rest,
              startedAtMs: previous.rest.startedAtMs - byMs,
            },
          },
  }
}

/**
 * An unfinished workout, paused for the user to go on. The device's clock may
 * have been set back since: the workout then moves with it, or every event
 * would come too early until the clock caught up.
 */
export function recoverWorkout(
  state: ActiveWorkoutState,
  nowMs: number,
): PausedWorkoutState {
  const live = isLiveWorkoutState(state) ? state : state.previous
  const atMs = Math.max(
    nowMs,
    getLiveTimestampFloor(live),
    state.status === 'paused' ? state.pausedAtMs : 0,
    state.status === 'finishing' ? state.finishedAtMs : 0,
  )
  const paused: PausedWorkoutState =
    state.status === 'paused'
      ? state
      : {
          status: 'paused',
          previous:
            state.status === 'finishing'
              ? shiftLiveAfterSuspension(live, atMs - state.finishedAtMs, atMs)
              : live,
          pausedAtMs: atMs,
        }
  return atMs > nowMs ? moveBack(paused, atMs - nowMs) : paused
}

export function transitionWorkout(
  state: WorkoutState,
  event: WorkoutEvent,
): WorkoutState {
  switch (event.type) {
    case 'workoutStarted':
      if (
        state.status !== 'idle' ||
        !isTimestamp(event.atMs) ||
        !isIdentifier(event.sessionId)
      ) {
        return state
      }

      return {
        status: 'active-set',
        session: {
          id: event.sessionId,
          startedAtMs: event.atMs,
          accumulatedPauseMs: 0,
          liveEventFloorAtMs: event.atMs,
          sets: [],
        },
      }

    case 'setCompleted': {
      if (
        !isLiveWorkoutState(state) ||
        !isTimestamp(event.atMs) ||
        !isIdentifier(event.setId) ||
        state.session.sets.some((set) => set.id === event.setId) ||
        !isDuration(event.restTargetMs) ||
        event.atMs < getLiveTimestampFloor(state)
      ) {
        return state
      }

      const sessionBeforeSet = closeOpenRest(state, event.atMs)
      const completedSet: WorkoutSetTiming = {
        id: event.setId,
        setNumber: sessionBeforeSet.sets.length + 1,
        completedAtMs: event.atMs,
        activeElapsedAtCompletionMs: calculateActiveDurationMs(
          sessionBeforeSet,
          event.atMs,
        ),
        restTargetMs: event.restTargetMs,
        postSetIntervalMs: null,
      }
      const session: WorkoutSessionTiming = {
        ...sessionBeforeSet,
        sets: [...sessionBeforeSet.sets, completedSet],
      }

      return {
        status: 'resting',
        session,
        rest: {
          startedAtMs: event.atMs,
          targetDurationMs: event.restTargetMs,
        },
      }
    }

    case 'setCompletionUndone': {
      if (!isTimestamp(event.atMs) || !isIdentifier(event.setId)) {
        return state
      }

      if (state.status === 'resting' || state.status === 'resting-overtime') {
        if (event.atMs < getLiveTimestampFloor(state)) {
          return state
        }
        return (
          undoLatestSetCompletion(state, event.setId, event.atMs, event.atMs) ??
          state
        )
      }

      if (
        state.status === 'paused' &&
        (state.previous.status === 'resting' ||
          state.previous.status === 'resting-overtime')
      ) {
        if (
          event.atMs <
          Math.max(state.pausedAtMs, getLiveTimestampFloor(state.previous))
        ) {
          return state
        }
        const previous = undoLatestSetCompletion(
          state.previous,
          event.setId,
          event.atMs,
          state.pausedAtMs,
        )
        return previous === null ? state : { ...state, previous }
      }

      return state
    }

    case 'restTargetReached':
      if (
        state.status !== 'resting' ||
        !isTimestamp(event.atMs) ||
        event.atMs < getLiveTimestampFloor(state) ||
        event.atMs < state.rest.startedAtMs + state.rest.targetDurationMs
      ) {
        return state
      }

      return {
        ...state,
        status: 'resting-overtime',
        session: advanceLiveEventFloor(state.session, event.atMs),
      }

    case 'restTargetAdjusted': {
      if (
        (state.status !== 'resting' && state.status !== 'resting-overtime') ||
        !isTimestamp(event.atMs) ||
        !Number.isFinite(event.deltaMs) ||
        event.deltaMs === 0 ||
        event.atMs < getLiveTimestampFloor(state)
      ) {
        return state
      }

      const targetDurationMs = Math.max(
        0,
        state.rest.targetDurationMs + event.deltaMs,
      )
      if (targetDurationMs === state.rest.targetDurationMs) {
        return state
      }

      const lastSet = getLastSet(state.session)
      if (!lastSet) {
        return state
      }

      const elapsedMs = Math.max(0, event.atMs - state.rest.startedAtMs)
      const updatedLastSet: WorkoutSetTiming = {
        ...lastSet,
        restTargetMs: targetDurationMs,
      }
      const session = advanceLiveEventFloor(
        {
          ...state.session,
          sets: [...state.session.sets.slice(0, -1), updatedLastSet],
        },
        event.atMs,
      )

      return {
        status: elapsedMs >= targetDurationMs ? 'resting-overtime' : 'resting',
        session,
        rest: { ...state.rest, targetDurationMs },
      }
    }

    case 'workoutPaused':
      if (
        !isLiveWorkoutState(state) ||
        !isTimestamp(event.atMs) ||
        event.atMs < getLiveTimestampFloor(state)
      ) {
        return state
      }

      return { status: 'paused', previous: state, pausedAtMs: event.atMs }

    case 'workoutResumed':
      if (
        state.status !== 'paused' ||
        !isTimestamp(event.atMs) ||
        event.atMs <
          Math.max(state.pausedAtMs, getLiveTimestampFloor(state.previous))
      ) {
        return state
      }

      return shiftLiveAfterSuspension(
        state.previous,
        event.atMs - state.pausedAtMs,
        event.atMs,
      )

    case 'finishRequested':
      // From a pause, the workout picks up where it stopped and ends there:
      // the paused time does not count, and keeping going resumes it.
      if (state.status === 'paused') {
        const resumed = transitionWorkout(state, {
          type: 'workoutResumed',
          atMs: event.atMs,
        })
        return resumed === state ? state : transitionWorkout(resumed, event)
      }

      if (
        !isLiveWorkoutState(state) ||
        !isTimestamp(event.atMs) ||
        event.atMs < getLiveTimestampFloor(state)
      ) {
        return state
      }

      return {
        status: 'finishing',
        previous: state,
        session: closeOpenRest(state, event.atMs),
        finishedAtMs: event.atMs,
      }

    case 'finishCancelled':
      if (
        state.status !== 'finishing' ||
        !isTimestamp(event.atMs) ||
        event.atMs < state.finishedAtMs
      ) {
        return state
      }

      return shiftLiveAfterSuspension(
        state.previous,
        event.atMs - state.finishedAtMs,
        event.atMs,
      )

    case 'sessionSaved':
      if (state.status !== 'finishing') {
        return state
      }

      return {
        status: 'completed',
        session: state.session,
        finishedAtMs: state.finishedAtMs,
      }

    case 'completionAcknowledged':
      if (state.status !== 'completed') {
        return state
      }

      return initialWorkoutState

    case 'workoutDiscarded':
      if (state.status === 'idle' || state.status === 'completed') {
        return state
      }

      return initialWorkoutState
  }
}
