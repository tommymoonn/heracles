import { act, render, screen, within } from '@testing-library/react'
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

function buildRestingState(): WorkoutState {
  const state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-desktop-live',
  })
  return transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-one',
    restTargetMs: 10_000,
  })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('desktop current-session Timer workspace', () => {
  it('renders the stable Current Session region before the first set', () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-empty',
    })
    const runtime = new WorkoutRuntime(createController(active), {
      now: () => 2_000,
    })

    render(<WorkoutTimer now={() => 2_000} runtime={runtime} />)

    const region = screen.getByRole('complementary', {
      name: 'Current session',
    })
    expect(within(region).getByText('No sets yet')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
  })

  it('updates the current live interval in place from the same display clock as the Timer', () => {
    vi.useFakeTimers()
    let nowMs = 2_500
    const runtime = new WorkoutRuntime(createController(buildRestingState()), {
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)

    const region = screen.getByRole('complementary', {
      name: 'Current session',
    })
    expect(within(region).getByText('Live interval')).toBeInTheDocument()
    expect(within(region).getByText('00:00')).toBeInTheDocument()

    nowMs = 3_500
    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(within(region).getByText('00:01')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Complete next set' }),
    ).toHaveClass('ui-button--primary')
  })
})
