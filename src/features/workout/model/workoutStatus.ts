import { formatClock, formatCountdown } from '../../../shared/lib/duration'
import type { WorkoutState } from './workoutState'
import { getActiveDurationMs, getRestTiming } from './workoutTiming'

export type WorkoutStatus = Readonly<{
  text: string
  /** For where there is no room for a clock. */
  shortText: string
  /** The status as a way back to the Timer. */
  returnLabel: string
}>

/** A workout under way, in the few words that fit outside the Timer. */
export function describeWorkoutStatus(
  state: WorkoutState,
  nowMs: number,
): WorkoutStatus | null {
  const elapsed = formatClock(getActiveDurationMs(state, nowMs))
  const returnLabel = (phase: string) =>
    `Workout ${phase} · ${elapsed}, return to Timer`

  switch (state.status) {
    case 'idle':
    case 'completed':
      return null
    case 'active-set':
      return {
        text: `Active ${elapsed}`,
        shortText: 'Working',
        returnLabel: returnLabel('active'),
      }
    case 'resting':
      return {
        text: `Rest ${formatCountdown(getRestTiming(state, nowMs)?.remainingMs ?? 0)}`,
        shortText: 'Resting',
        returnLabel: returnLabel('active'),
      }
    case 'resting-overtime': {
      // The rest is over: the next set is on, not a target being missed.
      const text = `Go, set ${state.session.sets.length + 1}`
      return { text, shortText: text, returnLabel: returnLabel('active') }
    }
    case 'paused':
      return {
        text: 'Paused',
        shortText: 'Paused',
        returnLabel: returnLabel('paused'),
      }
    case 'finishing':
      return {
        text: 'Finish review',
        shortText: 'Finish review',
        returnLabel: returnLabel('finishing'),
      }
  }
}
