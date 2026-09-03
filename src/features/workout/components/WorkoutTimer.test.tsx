import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import { WorkoutTimer, type WorkoutTimerController } from './WorkoutTimer'

function createController(initialState: WorkoutState): WorkoutTimerController {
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

function activeAt(startedAtMs = 1_000) {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: startedAtMs,
    sessionId: 'session-existing',
  })
}

describe('WorkoutTimer', () => {
  it('starts one workout from idle and exposes the active-set action', async () => {
    const controller = createController(initialWorkoutState)

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        createId={() => 'session-new'}
        now={() => 5_000}
      />,
    )

    const start = await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(start)

    expect(
      await screen.findByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutStarted',
      atMs: 5_000,
      sessionId: 'session-new',
    })
  })

  it('shows Resume instead of Start for an existing paused workout', async () => {
    const active = activeAt()
    const paused = transitionWorkout(active, {
      type: 'workoutPaused',
      atMs: 31_000,
    })
    const controller = createController(paused)

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        now={() => 61_000}
      />,
    )

    const resume = await screen.findByRole('button', { name: 'Resume workout' })
    expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Complete set' })).toBeNull()
    expect(screen.getByText('Workout 00:30')).toBeInTheDocument()

    fireEvent.click(resume)

    expect(
      await screen.findByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutResumed',
      atMs: 61_000,
    })
  })

  it('renders active-set hierarchy and derives workout elapsed from timing state', async () => {
    const controller = createController(activeAt())

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        now={() => 61_000}
      />,
    )

    expect(await screen.findByText(/set 1/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ready' })).toBeInTheDocument()
    expect(screen.getByText('Workout 01:00')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
  })

  it('pauses the whole workout and prevents set completion while paused', async () => {
    const controller = createController(activeAt())

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        now={() => 31_000}
      />,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Pause workout' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Resume workout' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete set' })).toBeNull()
    expect(screen.getByText('Workout 00:30')).toBeInTheDocument()
  })

  it('wires Complete set through the controller with stable set identity', async () => {
    const controller = createController(activeAt())

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        createId={() => 'set-1'}
        now={() => 11_000}
        restTargetMs={90_000}
      />,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Complete set' }))

    await waitFor(() => {
      expect(controller.dispatch).toHaveBeenCalledWith({
        type: 'setCompleted',
        atMs: 11_000,
        setId: 'set-1',
        restTargetMs: 90_000,
      })
    })
    expect(await screen.findByText(/resting/i)).toBeInTheDocument()
  })

  it('wires secondary Finish through the supported finishing transition', async () => {
    const controller = createController(activeAt())

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        now={() => 21_000}
      />,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Finish workout' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Continue workout' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'finishRequested',
      atMs: 21_000,
    })
  })

  it('exposes secondary discard through the workout overflow', async () => {
    const controller = createController(activeAt())

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        now={() => 21_000}
      />,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'More workout actions' }),
    )

    const discard = screen.getByRole('button', { name: 'Discard workout' })
    expect(discard).toBeInTheDocument()
    fireEvent.click(discard)

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutDiscarded',
    })
  })

  it('keeps controller failures visible without applying false UI state', async () => {
    const controller = createController(initialWorkoutState)
    vi.mocked(controller.dispatch).mockRejectedValueOnce(
      new Error('write failed'),
    )

    render(
      <WorkoutTimer
        controllerFactory={async () => controller}
        now={() => 5_000}
      />,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Start workout' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to update workout. Try again.',
    )
    expect(
      screen.getByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
  })
})
