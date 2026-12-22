import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import {
  WorkoutRuntime,
  type WorkoutRuntimeController,
} from '../runtime/workoutRuntime'
import {
  RestAlertService,
  type RestAlertServiceContract,
} from '../services/restAlertService'
import { WorkoutTimer } from './WorkoutTimer'

function restingState(targetMs = 90_000) {
  const active = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-rest',
  })
  return transitionWorkout(active, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: targetMs,
  })
}

function createController(
  initialState: WorkoutState,
): WorkoutRuntimeController {
  let state = initialState
  return {
    getState: () => state,
    dispatch: vi.fn(async (event: WorkoutEvent) => {
      state = transitionWorkout(state, event)
      return state
    }),
    dispose: vi.fn(async () => undefined),
  }
}

function createAlertService(): RestAlertServiceContract {
  return {
    prime: vi.fn(),
    activate: vi.fn(),
    stop: vi.fn(),
    stopManually: vi.fn(),
    isRepeating: vi.fn(() => true),
    dispose: vi.fn(),
  }
}

async function flushAsyncWork() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('WorkoutTimer rest loop', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('presents rest as the live surface with target adjustments and the next set', async () => {
    let nowMs = 32_000
    const controller = createController(restingState())
    const alertService = createAlertService()
    const runtime = new WorkoutRuntime(controller, {
      alertService,
      now: () => nowMs,
    })

    render(
      <WorkoutTimer
        createId={() => 'set-2'}
        now={() => nowMs}
        runtime={runtime}
      />,
    )

    expect(screen.getByRole('img', { name: '1 set done' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '1:00' })).toBeInTheDocument()
    expect(screen.getByText('then set 2')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Set 2 done' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '−10 sec' }))
    await flushAsyncWork()
    expect(screen.getByRole('heading', { name: '0:50' })).toBeInTheDocument()

    nowMs = 42_000
    fireEvent.click(screen.getByRole('button', { name: 'Set 2 done' }))
    await flushAsyncWork()
    expect(screen.getByRole('img', { name: '2 sets done' })).toBeInTheDocument()

    const state = controller.getState()
    expect(state.status).toBe('resting')
    if (state.status !== 'resting') {
      throw new Error('Expected the next set to start another rest')
    }
    expect(state.session.sets[0]?.postSetIntervalMs).toBe(40_000)
    expect(state.session.sets[0]?.restTargetMs).toBe(80_000)
  })

  it('moves on to the next set from the timestamp deadline even when callback delivery is delayed', async () => {
    let nowMs = 2_000
    const alertService = createAlertService()
    const runtime = new WorkoutRuntime(createController(restingState(30_000)), {
      alertService,
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
    expect(screen.getByText('then set 2')).toBeInTheDocument()

    nowMs = 47_000
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000)
    })
    await flushAsyncWork()

    expect(screen.getByRole('heading', { name: 'Set 2' })).toBeInTheDocument()
    expect(screen.getByText('Go. Rest ended 0:15 ago')).toBeInTheDocument()
    // More rest is no longer on offer; the next set is.
    expect(screen.queryByRole('button', { name: '+10 sec' })).toBeNull()
    expect(alertService.activate).toHaveBeenCalledWith(
      'set-1',
      expect.objectContaining({ soundEnabled: true, repeatEnabled: false }),
    )
  })

  it('stops the active alert when Pause is used and resumes frozen rest timing', async () => {
    let nowMs = 37_000
    const overtime = transitionWorkout(restingState(30_000), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const alertService = createAlertService()
    const runtime = new WorkoutRuntime(createController(overtime), {
      alertService,
      now: () => nowMs,
      repeatRestAlertEnabled: true,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)

    expect(screen.getByText('Go. Rest ended 0:05 ago')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pause workout' }))
    await flushAsyncWork()

    expect(screen.getByText('Paused')).toBeInTheDocument()
    expect(alertService.stop).toHaveBeenCalled()
    expect(screen.getByText('0:36 total')).toBeInTheDocument()

    nowMs = 97_000
    fireEvent.click(screen.getByRole('button', { name: 'Resume workout' }))
    await flushAsyncWork()
    expect(screen.getByText('Go. Rest ended 0:05 ago')).toBeInTheDocument()
  })

  it('completing the next set stops the overtime alert and records the post-set interval immediately', async () => {
    let nowMs = 37_000
    const overtime = transitionWorkout(restingState(30_000), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const alertService = createAlertService()
    const controller = createController(overtime)
    const runtime = new WorkoutRuntime(controller, {
      alertService,
      now: () => nowMs,
      repeatRestAlertEnabled: true,
    })

    render(
      <WorkoutTimer
        createId={() => 'set-2'}
        now={() => nowMs}
        runtime={runtime}
      />,
    )

    nowMs = 40_000
    fireEvent.click(screen.getByRole('button', { name: 'Set 2 done' }))
    await flushAsyncWork()

    expect(alertService.stop).toHaveBeenCalled()
    const state = controller.getState()
    expect(state.status).toBe('resting')
    if (state.status !== 'resting') {
      throw new Error('Expected the next set to start a new rest')
    }
    expect(state.session.sets[0]?.postSetIntervalMs).toBe(38_000)
  })

  it('Stop alert immediately disappears without changing overtime and stays stopped on settings sync', () => {
    const overtime = transitionWorkout(restingState(30_000), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const audio = {
      prime: vi.fn(),
      play: vi.fn(),
      stop: vi.fn(),
      dispose: vi.fn(),
    }
    const alertService = new RestAlertService(audio)
    const runtime = new WorkoutRuntime(createController(overtime), {
      alertService,
      now: () => 37_000,
      repeatRestAlertEnabled: true,
    })

    render(<WorkoutTimer now={() => 37_000} runtime={runtime} />)

    const before = runtime.getState()
    fireEvent.click(screen.getByRole('button', { name: 'Stop alert' }))

    expect(audio.stop).toHaveBeenCalled()
    expect(runtime.getState()).toBe(before)
    expect(screen.queryByRole('button', { name: 'Stop alert' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Set 2 done' })).toHaveFocus()
    act(() => {
      runtime.updateRestAlertSettings({
        soundEnabled: false,
        repeatEnabled: false,
      })
      runtime.updateRestAlertSettings({
        soundEnabled: true,
        repeatEnabled: true,
      })
    })
    expect(screen.queryByRole('button', { name: 'Stop alert' })).toBeNull()
    expect(audio.play).toHaveBeenCalledOnce()
  })
})
