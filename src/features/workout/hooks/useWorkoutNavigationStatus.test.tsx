import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../model/workoutState'
import type { WorkoutRuntimeContract } from '../runtime/workoutRuntime'
import { useWorkoutNavigationStatus } from './useWorkoutNavigationStatus'

function createRuntime(initialState: WorkoutState) {
  let state = initialState
  const listeners = new Set<(nextState: WorkoutState) => void>()
  const runtime: WorkoutRuntimeContract = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispatch: vi.fn(async () => state),
    primeRestAlert: vi.fn(),
    stopRestAlert: vi.fn(),
    isRestAlertActive: vi.fn(() => false),
    updateRestAlertSettings: vi.fn(),
    dispose: vi.fn(async () => undefined),
  }

  return {
    runtime,
    getState: () => state,
    update(nextState: WorkoutState) {
      state = nextState
      for (const listener of listeners) listener(nextState)
    },
    listenerCount: () => listeners.size,
  }
}

function startedWorkout(atMs = 1_000) {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs,
    sessionId: 'navigation-session',
  })
}

describe('useWorkoutNavigationStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('returns no status for idle, completed, or disabled runtimes', () => {
    const idleRuntime = createRuntime(initialWorkoutState)
    const idle = renderHook(() =>
      useWorkoutNavigationStatus(idleRuntime.runtime, Date.now, true),
    )
    expect(idle.result.current).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
    idle.unmount()

    const completedState = transitionWorkout(
      transitionWorkout(startedWorkout(), {
        type: 'finishRequested',
        atMs: 2_000,
      }),
      { type: 'sessionSaved' },
    )
    const completedRuntime = createRuntime(completedState)
    const completed = renderHook(() =>
      useWorkoutNavigationStatus(completedRuntime.runtime, Date.now, true),
    )
    expect(completed.result.current).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
    completed.unmount()

    const activeRuntime = createRuntime(startedWorkout())
    const disabled = renderHook(() =>
      useWorkoutNavigationStatus(activeRuntime.runtime, Date.now, false),
    )
    expect(disabled.result.current).toBeNull()
    expect(activeRuntime.listenerCount()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('formats active elapsed time without dispatching workout events', () => {
    const runtime = createRuntime(startedWorkout())
    const { result, unmount } = renderHook(() =>
      useWorkoutNavigationStatus(runtime.runtime, Date.now, true),
    )
    const initialState = runtime.getState()

    expect(result.current).toEqual({
      desktopText: 'Active 00:00',
      mobileText: 'Working',
      accessibleLabel: 'Workout active · 00:00, return to Timer',
    })
    expect(runtime.listenerCount()).toBe(1)

    act(() => {
      vi.advanceTimersByTime(2_000)
    })

    expect(result.current?.desktopText).toBe('Active 00:02')
    expect(result.current?.accessibleLabel).toBe(
      'Workout active · 00:02, return to Timer',
    )
    expect(runtime.getState()).toBe(initialState)
    expect(runtime.runtime.dispatch).not.toHaveBeenCalled()

    unmount()
    expect(runtime.listenerCount()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shows remaining rest time and switches to overtime from the runtime state', () => {
    const resting = transitionWorkout(startedWorkout(), {
      type: 'setCompleted',
      atMs: 2_000,
      setId: 'set-1',
      restTargetMs: 3_000,
    })
    vi.setSystemTime(2_500)
    const runtime = createRuntime(resting)
    const { result } = renderHook(() =>
      useWorkoutNavigationStatus(runtime.runtime, Date.now, true),
    )

    expect(result.current?.desktopText).toBe('Rest 00:02')
    expect(result.current?.mobileText).toBe('Resting')

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(result.current?.desktopText).toBe('Rest 00:01')

    const overtime = transitionWorkout(resting, {
      type: 'restTargetReached',
      atMs: 5_000,
    })
    act(() => {
      vi.setSystemTime(6_000)
      runtime.update(overtime)
    })

    expect(result.current?.desktopText).toBe('Over +00:01')
    expect(result.current?.mobileText).toBe('Over target')
  })

  it('freezes the navigation status while paused and does not run a display interval', () => {
    const paused = transitionWorkout(startedWorkout(), {
      type: 'workoutPaused',
      atMs: 3_000,
    })
    vi.setSystemTime(5_000)
    const runtime = createRuntime(paused)
    const { result } = renderHook(() =>
      useWorkoutNavigationStatus(runtime.runtime, Date.now, true),
    )

    expect(result.current).toEqual({
      desktopText: 'Paused',
      mobileText: 'Paused',
      accessibleLabel: 'Workout paused · 00:02, return to Timer',
    })
    expect(vi.getTimerCount()).toBe(0)

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(result.current?.accessibleLabel).toBe(
      'Workout paused · 00:02, return to Timer',
    )
  })

  it('presents finish review without continuing to tick', () => {
    const finishing = transitionWorkout(startedWorkout(), {
      type: 'finishRequested',
      atMs: 4_000,
    })
    vi.setSystemTime(9_000)
    const runtime = createRuntime(finishing)
    const { result } = renderHook(() =>
      useWorkoutNavigationStatus(runtime.runtime, Date.now, true),
    )

    expect(result.current).toEqual({
      desktopText: 'Finish review',
      mobileText: 'Finish review',
      accessibleLabel: 'Workout finishing · 00:03, return to Timer',
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('updates from runtime notifications and stops subscribing when disabled', () => {
    const runtime = createRuntime(startedWorkout())
    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useWorkoutNavigationStatus(runtime.runtime, Date.now, enabled),
      { initialProps: { enabled: true } },
    )

    expect(runtime.listenerCount()).toBe(1)
    const paused = transitionWorkout(runtime.getState(), {
      type: 'workoutPaused',
      atMs: 2_000,
    })

    act(() => runtime.update(paused))
    expect(result.current?.desktopText).toBe('Paused')

    rerender({ enabled: false })
    expect(result.current).toBeNull()
    expect(runtime.listenerCount()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})
