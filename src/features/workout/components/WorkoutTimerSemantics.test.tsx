import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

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

function startedWorkout() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-semantics',
  })
}

function restingWorkout(targetMs = 30_000) {
  return transitionWorkout(startedWorkout(), {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: targetMs,
  })
}

function renderState(state: WorkoutState, nowMs: number) {
  const runtime = new WorkoutRuntime(createController(state), {
    now: () => nowMs,
  })
  render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
  return runtime
}

describe('WorkoutTimer settled semantics', () => {
  it('uses one canonical active-set context label', () => {
    renderState(startedWorkout(), 5_000)

    expect(screen.getByText(/^set 1$/i)).toBeInTheDocument()
    expect(screen.getAllByText(/set 1/i)).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Ready' })).toBeInTheDocument()
  })

  it('derives paused active-set context from the previous live state', () => {
    const paused = transitionWorkout(startedWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    })

    renderState(paused, 10_000)

    expect(screen.getByText(/^set 1$/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Paused' })).toBeInTheDocument()
  })

  it('keeps rest ownership when paused instead of advancing the set context', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 7_000,
    })

    renderState(paused, 12_000)

    expect(screen.getByText(/^rest · set 1$/i)).toBeInTheDocument()
    expect(screen.queryByText(/set 2/i)).toBeNull()
    expect(
      screen.getByText(/rest interval 00:05 · rest target 00:30/i),
    ).toBeInTheDocument()
  })

  it('uses explicit Rest target copy in the live rest state', () => {
    renderState(restingWorkout(), 7_000)

    expect(screen.getByText('Rest target 00:30')).toBeInTheDocument()
  })

  it.each([
    ['active', startedWorkout()],
    ['rest', restingWorkout()],
    [
      'paused active',
      transitionWorkout(startedWorkout(), {
        type: 'workoutPaused',
        atMs: 5_000,
      }),
    ],
  ])(
    'keeps Current Session semantics present during %s state',
    (_label, state) => {
      const runtime = new WorkoutRuntime(createController(state), {
        now: () => 7_000,
      })
      const { unmount } = render(
        <WorkoutTimer now={() => 7_000} runtime={runtime} />,
      )

      expect(
        screen.getByRole('heading', { name: 'Current session' }),
      ).toBeInTheDocument()

      unmount()
    },
  )

  it('communicates overtime through the negative timer without a duplicate state heading', () => {
    const overtime = transitionWorkout(restingWorkout(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })

    renderState(overtime, 37_000)

    expect(screen.getByText(/^rest · set 1$/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '-00:05' })).toBeInTheDocument()
    expect(screen.queryByText(/^overtime$/i)).toBeNull()
    expect(screen.queryByText(/^resting$/i)).toBeNull()
  })

  it('does not expose Discard before its safe owning flow exists', () => {
    renderState(startedWorkout(), 5_000)

    expect(screen.queryByRole('button', { name: 'Discard workout' })).toBeNull()
  })
})
