import { isLiveWorkoutState, type WorkoutState } from './model/workoutState'

/**
 * Now, for whatever shows a running workout: exact whenever the workout
 * changes, and moving once a second from there while its time runs.
 * Call it while a component initializes; it stops with the component.
 */
export function createWorkoutClock(state: () => WorkoutState | undefined) {
  let ticks = $state(0)
  const now = $derived.by(() => {
    void ticks
    void state()
    return Date.now()
  })

  $effect(() => {
    const current = state()
    if (!current || !isLiveWorkoutState(current)) return
    const timer = setInterval(() => ticks++, 1_000)
    return () => clearInterval(timer)
  })

  return {
    get now() {
      return now
    },
  }
}
