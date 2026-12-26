import { isLiveWorkoutState, type WorkoutState } from './workoutState'
import { sessionOf } from './workoutTiming'

export type SessionLogRow = Readonly<{
  setId: string
  setNumber: number
  completionElapsedMs: number
  restTargetMs: number
}>

/** The workout's sets, latest first. */
export function getSessionLogRows(
  state: WorkoutState,
): readonly SessionLogRow[] {
  return (sessionOf(state)?.sets ?? [])
    .map((set) => ({
      setId: set.id,
      setNumber: set.setNumber,
      completionElapsedMs: set.activeElapsedAtCompletionMs,
      restTargetMs: set.restTargetMs,
    }))
    .reverse()
}

/** Only the latest set can be undone, and only until the workout is finished. */
export function canUndoLatestSet(state: WorkoutState) {
  return isLiveWorkoutState(state) || state.status === 'paused'
}
