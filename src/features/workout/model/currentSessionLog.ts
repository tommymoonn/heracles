import type { WorkoutSessionTiming, WorkoutState } from './workoutState'

export type CurrentSessionSetLogRow = Readonly<{
  setId: string
  setNumber: number
  completionElapsedMs: number
  restTargetMs: number
  undoCompletionAvailable: boolean
}>

function getCurrentSession(state: WorkoutState): WorkoutSessionTiming | null {
  switch (state.status) {
    case 'idle':
      return null
    case 'completed':
      return state.session
    case 'paused':
      return state.previous.session
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
    case 'finishing':
      return state.session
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
      restTargetMs: set.restTargetMs,
      undoCompletionAvailable: canUndoCompletion(
        state,
        set.id,
        mostRecentSetId,
      ),
    })
  }

  return rows
}
