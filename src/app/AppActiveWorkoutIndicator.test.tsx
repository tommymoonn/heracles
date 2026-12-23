import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import { WorkoutRuntime } from '../features/workout/runtime/workoutRuntime'
import { AppRouter as App } from './router'

/** Records keeps its list current for as long as the app is open. */
const RECORDS_LISTENERS = 1
const STARTED_AT_MS = new Date('2026-09-08T03:00:00Z').getTime()

function startedWorkout() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: STARTED_AT_MS,
    sessionId: 'indicator-session',
  })
}

async function renderApp(initialState = startedWorkout(), route = '/records') {
  window.history.replaceState(null, '', `#${route}`)
  let state: WorkoutState = initialState
  const controllerDispatch = vi.fn(async (event: WorkoutEvent) => {
    state = transitionWorkout(state, event)
    return state
  })
  const runtime = new WorkoutRuntime(
    {
      getState: () => state,
      dispatch: controllerDispatch,
      dispose: vi.fn(async () => undefined),
    },
    { restSoundEnabled: false },
  )
  const activeListeners = new Set<(state: WorkoutState) => void>()
  const subscribe = runtime.subscribe.bind(runtime)
  vi.spyOn(runtime, 'subscribe').mockImplementation((listener) => {
    activeListeners.add(listener)
    const unsubscribe = subscribe(listener)
    return () => {
      activeListeners.delete(listener)
      unsubscribe()
    }
  })
  const runtimeFactory = vi.fn(async () => runtime)
  let view!: ReturnType<typeof render>
  await act(async () => {
    view = render(
      <App
        recordsLoader={async () => []}
        restSoundEnabled={false}
        runtimeFactory={runtimeFactory}
      />,
    )
  })
  return {
    ...view,
    activeListeners,
    controllerDispatch,
    runtime,
    runtimeFactory,
  }
}

function indicator() {
  return screen.getByRole('button', { name: /Workout .+return to Timer/ })
}

async function advanceTime(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('App active-workout indicator', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(STARTED_AT_MS)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}`,
    )
  })

  it.each([
    [1_938_000, '32:18'],
    [3_723_000, '1:02:03'],
  ])(
    'shows active duration after %i ms outside Timer',
    async (elapsedMs, formatted) => {
      vi.setSystemTime(STARTED_AT_MS + elapsedMs)
      await renderApp()

      expect(indicator()).toHaveTextContent(`Active ${formatted}`)
      expect(indicator()).toHaveAccessibleName(
        `Workout active · ${formatted}, return to Timer`,
      )
      expect(
        screen.queryByRole('button', { name: /Pause workout|Resume workout/ }),
      ).toBeNull()
    },
  )

  it('advances elapsed without dispatching transitions or reopening the runtime', async () => {
    vi.setSystemTime(STARTED_AT_MS + 58_000)
    const { activeListeners, controllerDispatch, runtime, runtimeFactory } =
      await renderApp()
    const initialState = runtime.getState()
    expect(indicator()).toHaveTextContent('Active 0:58')

    await advanceTime(3_000)

    expect(indicator()).toHaveTextContent('Active 1:01')
    expect(runtime.getState()).toBe(initialState)
    expect(controllerDispatch).not.toHaveBeenCalled()
    expect(runtimeFactory).toHaveBeenCalledTimes(1)
    expect(activeListeners.size).toBe(1 + RECORDS_LISTENERS)
  })

  it('freezes paused duration and resumes without counting the pause', async () => {
    vi.setSystemTime(STARTED_AT_MS + 65_000)
    const { runtime } = await renderApp()

    await act(async () => {
      await runtime.dispatch({ type: 'workoutPaused', atMs: Date.now() })
    })
    expect(indicator()).toHaveTextContent('Paused')
    expect(indicator()).toHaveAccessibleName(
      /Workout paused · (1:05|0:42), return to Timer/,
    )
    expect(vi.getTimerCount()).toBe(0)

    await advanceTime(30_000)
    expect(indicator()).toHaveTextContent('Paused')
    expect(indicator()).toHaveAccessibleName(
      /Workout paused · (1:05|0:42), return to Timer/,
    )

    await act(async () => {
      await runtime.dispatch({ type: 'workoutResumed', atMs: Date.now() })
    })
    expect(indicator()).toHaveTextContent('Active 1:05')
    await advanceTime(2_000)
    expect(indicator()).toHaveTextContent('Active 1:07')
  })

  it('includes rest and overtime in active duration while away from Timer', async () => {
    const resting = transitionWorkout(startedWorkout(), {
      type: 'setCompleted',
      atMs: STARTED_AT_MS + 10_000,
      setId: 'set-1',
      restTargetMs: 2_000,
    })
    vi.setSystemTime(STARTED_AT_MS + 10_000)
    const { runtime } = await renderApp(resting)
    expect(indicator()).toHaveTextContent('Rest 0:02')

    await advanceTime(3_000)

    expect(runtime.getState().status).toBe('resting-overtime')
    expect(indicator()).toHaveTextContent('Go, set 2')
  })

  it('returns to Timer and releases the indicator subscription and tick', async () => {
    vi.setSystemTime(STARTED_AT_MS + 12_000)
    const { activeListeners, runtimeFactory, unmount } = await renderApp()
    expect(activeListeners.size).toBe(1 + RECORDS_LISTENERS)
    expect(vi.getTimerCount()).toBe(1)
    const resetScroll = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => undefined)

    await act(async () => {
      fireEvent.click(indicator())
    })

    expect(
      screen.getByRole('button', { name: 'Set 1 done' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /return to Timer/ })).toBeNull()
    expect(resetScroll).toHaveBeenCalledWith(0, 0)
    // Timer observers coexist with the shell status observer.
    expect(activeListeners.size).toBe(3 + RECORDS_LISTENERS)
    expect(vi.getTimerCount()).toBe(2)

    await advanceTime(3_000)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    })
    expect(indicator()).toHaveTextContent('Active 0:15')
    expect(activeListeners.size).toBe(1 + RECORDS_LISTENERS)
    expect(vi.getTimerCount()).toBe(1)
    expect(runtimeFactory).toHaveBeenCalledTimes(1)

    unmount()
    expect(activeListeners.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shows frozen duration in Settings when opened from a paused Timer', async () => {
    const paused = transitionWorkout(startedWorkout(), {
      type: 'workoutPaused',
      atMs: STARTED_AT_MS + 42_000,
    })
    vi.setSystemTime(STARTED_AT_MS + 90_000)
    await renderApp(paused, '/timer')
    expect(screen.queryByRole('button', { name: /return to Timer/ })).toBeNull()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    })
    expect(
      screen.getByRole('heading', { name: 'Settings' }),
    ).toBeInTheDocument()
    expect(indicator()).toHaveTextContent('Paused')
    expect(indicator()).toHaveAccessibleName(
      /Workout paused · (1:05|0:42), return to Timer/,
    )
    await advanceTime(5_000)
    expect(indicator()).toHaveTextContent('Paused')
    expect(indicator()).toHaveAccessibleName(
      /Workout paused · (1:05|0:42), return to Timer/,
    )

    await act(async () => {
      fireEvent.click(indicator())
    })
    expect(
      screen.getByRole('button', { name: 'Resume workout' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /return to Timer/ })).toBeNull()
  })

  it('stops ticking when the workout finishes and removes the indicator when saved', async () => {
    vi.setSystemTime(STARTED_AT_MS + 17_000)
    const { runtime } = await renderApp()
    await act(async () => {
      await runtime.dispatch({ type: 'finishRequested', atMs: Date.now() })
    })
    expect(indicator()).toHaveTextContent('Finish review')
    expect(indicator()).toHaveAccessibleName(
      'Workout finishing · 0:17, return to Timer',
    )
    expect(vi.getTimerCount()).toBe(0)
    await advanceTime(3_000)
    expect(indicator()).toHaveTextContent('Finish review')
    expect(indicator()).toHaveAccessibleName(
      'Workout finishing · 0:17, return to Timer',
    )

    await act(async () => {
      await runtime.dispatch({ type: 'sessionSaved' })
    })
    expect(screen.queryByRole('button', { name: /return to Timer/ })).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps idle Records free of display ticks and starts the indicator on a runtime transition', async () => {
    const { runtime } = await renderApp(initialWorkoutState)
    expect(screen.queryByRole('button', { name: /return to Timer/ })).toBeNull()
    expect(vi.getTimerCount()).toBe(0)

    await act(async () => {
      await runtime.dispatch({
        type: 'workoutStarted',
        atMs: Date.now(),
        sessionId: 'new-indicator-session',
      })
    })
    expect(indicator()).toHaveTextContent('Active 0:00')
    await advanceTime(1_000)
    expect(indicator()).toHaveTextContent('Active 0:01')

    await act(async () => {
      await runtime.dispatch({ type: 'workoutDiscarded' })
    })
    expect(screen.queryByRole('button', { name: /return to Timer/ })).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })
})
