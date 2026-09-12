import {
  calculateActiveDurationMs,
  type CompletedWorkoutState,
} from '../../workout'

export type RecordsListItem = Readonly<{
  id: string
  startedAtMs: number
  workoutDurationMs: number
  setCount: number
  totalPostSetIntervalMs: number
}>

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
      workoutDurationMs: calculateActiveDurationMs(
        completed.session,
        completed.finishedAtMs,
      ),
      setCount: completed.session.sets.length,
      totalPostSetIntervalMs: completed.session.sets.reduce(
        (total, set) => total + (set.postSetIntervalMs ?? 0),
        0,
      ),
    }))
}
