import type { WorkoutSessionTiming, WorkoutState } from './workoutState'
import { getRestTiming } from './workoutTiming'

export type CurrentSessionPostSetInterval =
  | Readonly<{
      status: 'finalized'
      durationMs: number
    }>
  | Readonly<{
      status: 'live'
      elapsedMs: number
      paused: boolean
    }>
  | Readonly<{
      status: 'unavailable'
    }>

export type CurrentSessionSetLogRow = Readonly<{
  setId: string
  setNumber: number
  completionElapsedMs: number
  postSetInterval: CurrentSessionPostSetInterval
  undoCompletionAvailable: boolean
}>

function getCurrentSession(state: WorkoutState): WorkoutSessionTiming | null {
  switch (state.status) {
    case 'idle':
    case 'completed':
      return null
    case 'paused':
      return state.previous.session
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
    case 'finishing':
      return state.session
  }
}

function getLiveRestOwnerSetId(state: WorkoutState) {
  const liveState = state.status === 'paused' ? state.previous : state

  if (
    liveState.status !== 'resting' &&
    liveState.status !== 'resting-overtime'
  ) {
    return null
  }

  return liveState.session.sets[liveState.session.sets.length - 1]?.id ?? null
}

function getPostSetInterval(
  state: WorkoutState,
  nowMs: number,
  setId: string,
  finalizedDurationMs: number | null,
): CurrentSessionPostSetInterval {
  if (finalizedDurationMs !== null) {
    return { status: 'finalized', durationMs: finalizedDurationMs }
  }

  if (getLiveRestOwnerSetId(state) !== setId) {
    return { status: 'unavailable' }
  }

  const timing = getRestTiming(state, nowMs)
  if (!timing) {
    return { status: 'unavailable' }
  }

  return {
    status: 'live',
    elapsedMs: timing.elapsedMs,
    paused: state.status === 'paused',
  }
}

function canUndoCompletion(
  state: WorkoutState,
  setId: string,
  mostRecentSetId: string | null,
) {
  return (
    state.status !== 'finishing' &&
    state.status !== 'completed' &&
    setId === mostRecentSetId
  )
}

export function getCurrentSessionLogRows(
  state: WorkoutState,
  nowMs: number,
): readonly CurrentSessionSetLogRow[] {
  const session = getCurrentSession(state)
  if (!session) {
    return []
  }

  const mostRecentSetId = session.sets[session.sets.length - 1]?.id ?? null
  const rows: CurrentSessionSetLogRow[] = []

  for (let index = session.sets.length - 1; index >= 0; index -= 1) {
    const set = session.sets[index]
    if (!set) {
      continue
    }

    rows.push({
      setId: set.id,
      setNumber: set.setNumber,
      completionElapsedMs: set.activeElapsedAtCompletionMs,
      postSetInterval: getPostSetInterval(
        state,
        nowMs,
        set.id,
        set.postSetIntervalMs,
      ),
      undoCompletionAvailable: canUndoCompletion(
        state,
        set.id,
        mostRecentSetId,
      ),
    })
  }

  return rows
}
