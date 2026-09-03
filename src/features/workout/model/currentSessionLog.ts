import type { WorkoutSessionTiming, WorkoutState } from './workoutState'
import { getRestTiming } from './workoutTiming'

export type CurrentSessionSetLogAction = 'delete-set'

export type CurrentSessionRestInterval =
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
  restInterval: CurrentSessionRestInterval
  overflowActions: readonly CurrentSessionSetLogAction[]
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

function getRestInterval(
  state: WorkoutState,
  nowMs: number,
  setId: string,
  finalizedDurationMs: number | null,
): CurrentSessionRestInterval {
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

function getOverflowActions(
  state: WorkoutState,
  setId: string,
  mostRecentSetId: string | null,
): readonly CurrentSessionSetLogAction[] {
  if (
    state.status === 'finishing' ||
    state.status === 'completed' ||
    setId !== mostRecentSetId
  ) {
    return []
  }

  return ['delete-set']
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
      restInterval: getRestInterval(state, nowMs, set.id, set.restIntervalMs),
      overflowActions: getOverflowActions(state, set.id, mostRecentSetId),
    })
  }

  return rows
}
