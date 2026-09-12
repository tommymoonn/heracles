import { getActiveDurationMs } from './workoutTiming'
import type { FinishingWorkoutState } from './workoutState'

export type FinishReviewSummary = Readonly<{
  workoutDurationMs: number
  setCount: number
}>

export function getFinishReviewSummary(
  state: FinishingWorkoutState,
): FinishReviewSummary {
  return {
    workoutDurationMs: getActiveDurationMs(state, state.finishedAtMs),
    setCount: state.session.sets.length,
  }
}
