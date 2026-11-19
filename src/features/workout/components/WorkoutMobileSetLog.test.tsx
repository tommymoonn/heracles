import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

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
import { WorkoutTimer } from './WorkoutTimer'

function createController(
  initialState: WorkoutState,
): WorkoutRuntimeController & { dispatch: ReturnType<typeof vi.fn> } {
  let state = initialState
  const dispatch = vi.fn(async (event: WorkoutEvent) => {
    state = transitionWorkout(state, event)
    return state
  })

  return {
    getState: () => state,
    dispatch,
    dispose: vi.fn(async () => undefined),
  }
}

function buildRestingState(): WorkoutState {
  const active = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-mobile-surface',
  })
  return transitionWorkout(active, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-one',
    restTargetMs: 10_000,
  })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('mobile Set Log Timer surface', () => {
  it('opens as a dialog and Close restores the exact runtime state without dispatching an event', () => {
    const resting = buildRestingState()
    const controller = createController(resting)
    const runtime = new WorkoutRuntime(controller, { now: () => 2_500 })

    render(<WorkoutTimer now={() => 2_500} runtime={runtime} />)

    const trigger = screen.getByRole('button', { name: 'Open set log' })
    trigger.focus()
    fireEvent.click(trigger)

    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Complete next set' }),
    ).toBeNull()
    expect(runtime.getState()).toBe(resting)
    expect(controller.dispatch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^Close$/ }))

    expect(
      screen.getByRole('button', { name: 'Complete next set' }),
    ).toBeInTheDocument()
    expect(runtime.getState()).toBe(resting)
    expect(controller.dispatch).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Open set log' })).toHaveFocus()
  })

  it('moves focus into the secondary surface and restores it to the Timer trigger when closed', () => {
    const runtime = new WorkoutRuntime(createController(buildRestingState()), {
      now: () => 2_500,
    })

    render(<WorkoutTimer now={() => 2_500} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Open set log' }))
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: /^Close$/ }))
    expect(screen.getByRole('button', { name: 'Open set log' })).toHaveFocus()
  })

  it('keeps factual Set Log fields stable while the live Timer advances', () => {
    vi.useFakeTimers()
    let nowMs = 3_000
    const runtime = new WorkoutRuntime(createController(buildRestingState()), {
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open set log' }))

    const surface = screen.getByRole('region', { name: 'Set log' })
    expect(within(surface).getByText('Rest target')).toBeInTheDocument()
    expect(within(surface).getByText('00:10')).toBeInTheDocument()
    expect(within(surface).queryByText(/interval/i)).toBeNull()

    nowMs = 4_000
    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(within(surface).getByText('00:10')).toBeInTheDocument()
  })

  it('exposes Set Log from workout start and opens a coherent zero-set state', () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-no-log-yet',
    })
    const runtime = new WorkoutRuntime(createController(active), {
      now: () => 2_000,
    })

    render(<WorkoutTimer now={() => 2_000} runtime={runtime} />)

    const trigger = screen.getByRole('button', { name: 'Open set log' })
    fireEvent.click(trigger)

    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog', { name: 'Set log' })).getByText(
        'No completed sets yet. Entries appear as you complete sets.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()
  })
})
