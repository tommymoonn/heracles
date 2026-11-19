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
    expect(
      within(region).getByText(/No completed sets yet/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
  })

  it('keeps factual set-log fields stable while the live Timer advances', () => {
    vi.useFakeTimers()
    let nowMs = 2_500
    const runtime = new WorkoutRuntime(createController(buildRestingState()), {
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)

    const region = screen.getByRole('complementary', {
      name: 'Current session',
    })
    expect(within(region).getByText('Rest target')).toBeInTheDocument()
    expect(within(region).getByText('00:10')).toBeInTheDocument()
    expect(within(region).queryByText(/interval/i)).toBeNull()

    nowMs = 3_500
    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(within(region).getByText('00:10')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Complete next set' }),
    ).toHaveAttribute('data-variant', 'primary')
  })
})
