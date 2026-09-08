import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
} from '../model/workoutState'
import { WorkoutRuntime } from '../runtime/workoutRuntime'
import { RestAlertService } from '../services/restAlertService'
import { WorkoutTimer } from './WorkoutTimer'

function setup(repeatEnabled = true) {
  let state = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 0,
    sessionId: 'session',
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 1_000,
    setId: 'set-1',
    restTargetMs: 1_000,
  })
  state = transitionWorkout(state, { type: 'restTargetReached', atMs: 2_000 })
  const audio = {
    prime: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
    dispose: vi.fn(),
  }
  const runtime = new WorkoutRuntime(
    {
      getState: () => state,
      dispatch: async (event: WorkoutEvent) => {
        state = transitionWorkout(state, event)
        return state
      },
      dispose: async () => undefined,
    },
    {
      now: Date.now,
      alertService: new RestAlertService(audio),
      repeatRestAlertEnabled: repeatEnabled,
    },
  )
  const view = render(
    <WorkoutTimer
      runtime={runtime}
      createId={() => 'set-2'}
      restTargetMs={1_000}
    />,
  )
  return { runtime, audio, view }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(3_000)
})
afterEach(() => vi.useRealTimers())

describe('rest alert control with the real service', () => {
  it('has no persistent Stop for a one-shot, but reacts immediately to repeat settings', () => {
    const { runtime, audio } = setup(false)
    expect(audio.play).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Stop alert' })).toBeNull()
    act(() =>
      runtime.updateRestAlertSettings({
        soundEnabled: true,
        repeatEnabled: true,
      }),
    )
    expect(screen.getByRole('button', { name: 'Stop alert' })).toBeEnabled()
    act(() =>
      runtime.updateRestAlertSettings({
        soundEnabled: false,
        repeatEnabled: true,
      }),
    )
    expect(screen.queryByRole('button', { name: 'Stop alert' })).toBeNull()
  })

  it('stays manually stopped across remount, settings, and pause/resume, then alerts for a later set', async () => {
    const { runtime, audio, view } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Stop alert' }))
    view.unmount()
    for (const soundEnabled of [false, true]) {
      for (const repeatEnabled of [false, true])
        runtime.updateRestAlertSettings({ soundEnabled, repeatEnabled })
    }
    await runtime.dispatch({ type: 'workoutPaused', atMs: 3_000 })
    await runtime.dispatch({ type: 'workoutResumed', atMs: 4_000 })
    vi.setSystemTime(4_000)
    render(
      <WorkoutTimer
        runtime={runtime}
        createId={() => 'set-2'}
        restTargetMs={1_000}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Stop alert' })).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7_000)
    })
    expect(audio.play).toHaveBeenCalledOnce()
    await act(async () =>
      fireEvent.click(
        screen.getByRole('button', { name: 'Complete next set' }),
      ),
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000)
    })
    expect(screen.getByRole('button', { name: 'Stop alert' })).toBeEnabled()
    expect(audio.play).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7_000)
    })
    expect(audio.play).toHaveBeenCalledTimes(4)
  })

  it.each(['Pause workout', 'Complete next set', 'Finish workout'])(
    '%s cancels a current repeat',
    async (name) => {
      const { runtime, audio } = setup()
      audio.stop.mockClear()
      await act(async () =>
        fireEvent.click(screen.getByRole('button', { name })),
      )
      expect(audio.stop).toHaveBeenCalled()
      expect(runtime.isRestAlertActive()).toBe(false)
      expect(screen.queryByRole('button', { name: 'Stop alert' })).toBeNull()
      if (name !== 'Complete next set') {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(7_000)
        })
        expect(audio.play).toHaveBeenCalledOnce()
      }
    },
  )
})
