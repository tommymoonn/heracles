import { formatClock, formatCountdown } from '../../../shared/lib/duration'
import { isLiveWorkoutState, type WorkoutState } from './workoutState'
import { getRestTiming, sessionOf } from './workoutTiming'

const setCount = (state: WorkoutState) => sessionOf(state)?.sets.length ?? 0

const isResting = (state: WorkoutState) =>
  state.status === 'resting' || state.status === 'resting-overtime'

/** What a screen reader hears when the workout changes. */
export function announceWorkoutChange(
  previous: WorkoutState,
  next: WorkoutState,
  nowMs: number,
): string | null {
  const wasLive = isLiveWorkoutState(previous)
  const isLive = isLiveWorkoutState(next)

  if (previous.status === 'idle') {
    return next.status === 'active-set'
      ? 'Workout started. Working set in progress.'
      : null
  }
  if (previous.status === 'completed') return null

  if (next.status === 'completed') return 'Session saved to Records.'
  if (next.status === 'idle') return 'Workout discarded.'
  if (previous.status === 'finishing') {
    return isLive ? 'Workout continued.' : null
  }
  if (next.status === 'finishing') {
    return 'Finish workout review. Save workout or keep going.'
  }
  if (wasLive && next.status === 'paused') {
    return 'Workout paused. Timer stopped.'
  }
  if (previous.status === 'paused' && isLive) return 'Workout resumed.'

  if (setCount(next) > setCount(previous) && 'rest' in next) {
    return `Set ${setCount(next)} complete. Rest started for ${formatClock(next.rest.targetDurationMs)}.`
  }
  if (setCount(next) < setCount(previous)) {
    return 'Latest set removed. Working set in progress.'
  }

  if (!isResting(previous) || !isResting(next)) return null
  const rest = getRestTiming(next, nowMs)
  if (rest && rest.targetMs !== getRestTiming(previous, nowMs)?.targetMs) {
    return rest.remainingMs < 0
      ? 'Rest adjusted. Rest over.'
      : `Rest adjusted. ${formatCountdown(rest.remainingMs)} remaining.`
  }
  return previous.status === 'resting' && next.status === 'resting-overtime'
    ? `Rest over. Go, set ${setCount(next) + 1}.`
    : null
}
