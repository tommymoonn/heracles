import { useCallback, useEffect, useReducer, useSyncExternalStore } from 'react'

import { formatClock, formatCountdown } from '../../../shared/lib/duration'
import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
import { initialWorkoutState } from '../model/workoutState'
import type { WorkoutRuntimeContract } from '../runtime/workoutRuntime'

export type WorkoutNavigationStatus = Readonly<{
  desktopText: string
  mobileText: string
  accessibleLabel: string
}>

export function useWorkoutNavigationStatus(
  runtime: WorkoutRuntimeContract | null,
  now: () => number,
  enabled: boolean,
): WorkoutNavigationStatus | null {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!enabled || !runtime) {
        return () => undefined
      }

      return runtime.subscribe(() => listener())
    },
    [enabled, runtime],
  )
  const getSnapshot = useCallback(
    () => runtime?.getState() ?? initialWorkoutState,
    [runtime],
  )
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [, refreshElapsed] = useReducer((tick: number) => tick + 1, 0)

  const clockIsRunning =
    enabled &&
    (state.status === 'active-set' ||
      state.status === 'resting' ||
      state.status === 'resting-overtime')

  useEffect(() => {
    if (!clockIsRunning) {
      return
    }

    const handle = globalThis.setInterval(refreshElapsed, 1_000)
    return () => globalThis.clearInterval(handle)
  }, [clockIsRunning, refreshElapsed])

  if (!enabled || !runtime) {
    return null
  }

  if (state.status === 'idle' || state.status === 'completed') {
    return null
  }

  const elapsed = formatClock(getActiveDurationMs(state, now()))
  const accessiblePhase = state.status === 'paused' ? 'paused' : 'active'
  const accessibleLabel = `Workout ${accessiblePhase} · ${elapsed}, return to Timer`

  switch (state.status) {
    case 'active-set':
      return {
        desktopText: `Active ${elapsed}`,
        mobileText: 'Working',
        accessibleLabel,
      }
    case 'resting': {
      const rest = getRestTiming(state, now())
      return {
        desktopText: `Rest ${formatCountdown(rest?.remainingMs ?? 0)}`,
        mobileText: 'Resting',
        accessibleLabel,
      }
    }
    case 'resting-overtime': {
      // The rest is over: the next set is on, not a target being missed.
      const nextSet = `set ${state.session.sets.length + 1}`
      return {
        desktopText: `Go, ${nextSet}`,
        mobileText: `Go, ${nextSet}`,
        accessibleLabel,
      }
    }
    case 'paused':
      return {
        desktopText: 'Paused',
        mobileText: 'Paused',
        accessibleLabel: `Workout paused · ${elapsed}, return to Timer`,
      }
    case 'finishing':
      return {
        desktopText: 'Finish review',
        mobileText: 'Finish review',
        accessibleLabel: `Workout finishing · ${elapsed}, return to Timer`,
      }
  }
}
