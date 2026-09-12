import { getActiveDurationMs } from './workoutTiming'
import type { FinishingWorkoutState } from './workoutState'

export type FinishReviewSummary = Readonly<{
  workoutDurationMs: number
  setCount: number
  totalPostSetIntervalMs: number
}>

export function getFinishReviewSummary(
  state: FinishingWorkoutState,
): FinishReviewSummary {
  return {
    workoutDurationMs: getActiveDurationMs(state, state.finishedAtMs),
    setCount: state.session.sets.length,
    totalPostSetIntervalMs: state.session.sets.reduce(
      (total, set) => total + (set.postSetIntervalMs ?? 0),
      0,
    ),
  }
}
