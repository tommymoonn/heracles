import type { CompletedWorkoutState } from '../../workout/model/workoutState'
import { getActiveDurationMs } from '../../workout/model/workoutTiming'

export type RecordsListItem = Readonly<{
  id: string
  startedAtMs: number
  workoutDurationMs: number
  /** Active time at which each set was completed, oldest first. */
  completedAtMs: readonly number[]
}>

/** Newest first. */
export function buildRecordsListItems(
  sessions: readonly CompletedWorkoutState[],
): RecordsListItem[] {
  return [...sessions]
    .sort(
      (left, right) =>
        right.finishedAtMs - left.finishedAtMs ||
        right.session.startedAtMs - left.session.startedAtMs ||
        right.session.id.localeCompare(left.session.id),
    )
    .map((completed) => ({
      id: completed.session.id,
      startedAtMs: completed.session.startedAtMs,
      workoutDurationMs: getActiveDurationMs(completed, completed.finishedAtMs),
      completedAtMs: completed.session.sets.map(
        (set) => set.activeElapsedAtCompletionMs,
      ),
    }))
}
