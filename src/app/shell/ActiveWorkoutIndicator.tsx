import { useCallback, useEffect, useReducer, useSyncExternalStore } from 'react'

import {
  getActiveDurationMs,
  type WorkoutRuntimeContract,
} from '../../features/workout'
import { formatDuration } from '../../shared/lib/duration'

export type ActiveWorkoutIndicatorSource = Readonly<{
  runtime: WorkoutRuntimeContract
  now: () => number
}>

type ActiveWorkoutIndicatorProps = ActiveWorkoutIndicatorSource &
  Readonly<{
    disabled: boolean
    onReturnToTimer: () => void
  }>

export function ActiveWorkoutIndicator({
  runtime,
  now,
  disabled,
  onReturnToTimer,
}: ActiveWorkoutIndicatorProps) {
  const subscribe = useCallback(
    (listener: () => void) => runtime.subscribe(() => listener()),
    [runtime],
  )
  const getSnapshot = useCallback(() => runtime.getState(), [runtime])
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [, refreshElapsed] = useReducer((tick: number) => tick + 1, 0)
  const running =
    state.status === 'active-set' ||
    state.status === 'resting' ||
    state.status === 'resting-overtime'

  useEffect(() => {
    if (!running) {
      return
    }

    const handle = globalThis.setInterval(refreshElapsed, 1_000)
    return () => globalThis.clearInterval(handle)
  }, [running])

  if (state.status === 'idle' || state.status === 'completed') {
    return null
  }

  const status = state.status === 'paused' ? 'paused' : 'active'
  const elapsed = formatDuration(getActiveDurationMs(state, now()))

  return (
    <button
      aria-label={`Workout ${status} · ${elapsed}, return to Timer`}
      className="app-shell__active-workout"
      disabled={disabled}
      onClick={onReturnToTimer}
      type="button"
    >
      <span aria-hidden="true" className="app-shell__active-workout-dot">
        ●
      </span>
      <span>
        Workout {status} ·{' '}
        <span className="app-shell__active-workout-elapsed">{elapsed}</span>
      </span>
    </button>
  )
}
