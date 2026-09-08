import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

function activeState() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-discard-ui',
  })
}

function restingState() {
  return transitionWorkout(activeState(), {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-discard-ui',
    restTargetMs: 60_000,
  })
}

function finishingState() {
  return transitionWorkout(restingState(), {
    type: 'finishRequested',
    atMs: 5_000,
  })
}

function createController(
  initialState: WorkoutState,
): WorkoutRuntimeController & {
  dispatch: ReturnType<typeof vi.fn>
} {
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

describe('WorkoutTimer safe discard', () => {
  it('presents concise confirm-then-cancel destructive content', () => {
    const runtime = new WorkoutRuntime(createController(activeState()), {
      now: () => 5_000,
    })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(
      screen.getByRole('button', { name: 'More workout actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))

    const confirmationHeading = screen.getByRole('heading', {
      name: 'Discard workout?',
    })
    expect(confirmationHeading).toBeInTheDocument()
    expect(
      confirmationHeading.closest('[data-app-blocking-surface]'),
    ).not.toBeNull()
    expect(
      screen.getByText('This permanently removes the active unsaved workout.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Saved sessions are not affected/i)).toBeNull()
    expect(screen.queryByText('Destructive action')).toBeNull()
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['Discard workout', 'Cancel'])
  })

  it('keeps Discard behind a secondary overflow and Cancel preserves the exact workout', async () => {
    const initial = activeState()
    const controller = createController(initial)
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)

    expect(screen.queryByRole('button', { name: 'Discard workout' })).toBeNull()
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull()
    const overflow = screen.getByRole('button', {
      name: 'More workout actions',
    })
    fireEvent.click(overflow)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))

    const confirmationHeading = screen.getByRole('heading', {
      name: 'Discard workout?',
    })
    expect(confirmationHeading).toBeInTheDocument()
    expect(confirmationHeading).toHaveFocus()
    expect(screen.queryByRole('menu', { name: 'Workout actions' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Ready' })).toBeNull()
    expect(runtime.getState()).toBe(initial)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(
      await screen.findByRole('heading', { name: 'Ready' }),
    ).toBeInTheDocument()
    expect(runtime.getState()).toBe(initial)
    expect(controller.dispatch).not.toHaveBeenCalledWith({
      type: 'workoutDiscarded',
    })
    expect(
      screen.getByRole('button', { name: 'More workout actions' }),
    ).toHaveFocus()
  })

  it('closes the overflow with Escape and restores focus to its trigger', () => {
    const runtime = new WorkoutRuntime(createController(activeState()), {
      now: () => 5_000,
    })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    const overflow = screen.getByRole('button', {
      name: 'More workout actions',
    })
    expect(overflow).toHaveAttribute('aria-haspopup', 'menu')
    expect(overflow).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(overflow)
    expect(overflow).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu', { name: 'Workout actions' })
    expect(
      screen.getByRole('menuitem', { name: 'Discard workout' }),
    ).toHaveFocus()

    fireEvent.keyDown(menu, { key: 'Escape' })

    expect(screen.queryByRole('menu', { name: 'Workout actions' })).toBeNull()
    expect(overflow).toHaveFocus()
  })

  it('Confirm clears the active workout only after explicit confirmation', async () => {
    const controller = createController(restingState())
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(
      screen.getByRole('button', { name: 'More workout actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discard workout' }))

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(runtime.getState()).toBe(initialWorkoutState)
    expect(controller.dispatch).toHaveBeenCalledTimes(1)
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutDiscarded',
    })
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ready' })).toHaveFocus()
    })
  })

  it('replaces Finish review with confirmation instead of stacking blocking surfaces', () => {
    const runtime = new WorkoutRuntime(createController(finishingState()), {
      now: () => 5_000,
    })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    expect(
      screen.getByRole('heading', { name: 'Finish workout' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'More workout actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))

    expect(
      screen.getByRole('heading', { name: 'Discard workout?' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Finish workout' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save session' })).toBeNull()
  })

  it('allows the future lower-risk preference to suppress only this confirmation', async () => {
    const controller = createController(activeState())
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(
      <WorkoutTimer
        lowRiskConfirmationRequired={false}
        now={() => 5_000}
        runtime={runtime}
      />,
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'More workout actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))

    expect(
      screen.queryByRole('heading', { name: 'Discard workout?' }),
    ).toBeNull()
    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutDiscarded',
    })
  })

  it('keeps confirmation present and the workout recoverable when durable discard fails', async () => {
    let state = activeState()
    const controller: WorkoutRuntimeController = {
      getState: () => state,
      dispatch: vi.fn(async (event: WorkoutEvent) => {
        if (event.type === 'workoutDiscarded') {
          throw new Error('fixture clear failure')
        }
        state = transitionWorkout(state, event)
        return state
      }),
      dispose: vi.fn(async () => undefined),
    }
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(
      screen.getByRole('button', { name: 'More workout actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))
    const confirm = screen.getByRole('button', { name: 'Discard workout' })
    fireEvent.click(confirm)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to discard workout. Your workout is still available.',
    )
    expect(
      screen.getByRole('heading', { name: 'Discard workout?' }),
    ).toBeInTheDocument()
    expect(runtime.getState()).toBe(state)
    await waitFor(() => expect(confirm).not.toBeDisabled())
  })
})
