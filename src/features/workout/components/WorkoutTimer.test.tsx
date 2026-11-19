import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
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
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(
      <WorkoutTimer
        createId={() => 'session-new'}
        now={() => 5_000}
        runtime={runtime}
      />,
    )

    const start = screen.getByRole('button', { name: 'Start workout' })
    fireEvent.click(start)

    expect(
      await screen.findByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(screen.getByText(/No completed sets yet/)).toBeInTheDocument()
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
    const runtime = new WorkoutRuntime(controller, { now: () => 61_000 })

    render(<WorkoutTimer now={() => 61_000} runtime={runtime} />)

    const resume = screen.getByRole('button', { name: 'Resume workout' })
    expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Complete set' })).toBeNull()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:30',
      ),
    ).toBeInTheDocument()

    fireEvent.click(resume)

    expect(
      await screen.findByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutResumed',
      atMs: 61_000,
    })
  })

  it('renders active-set hierarchy and derives workout elapsed from timing state', () => {
    const runtime = new WorkoutRuntime(createController(activeAt()), {
      now: () => 61_000,
    })

    render(<WorkoutTimer now={() => 61_000} runtime={runtime} />)

    expect(screen.getByText(/set 1/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '01:00' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '01:00',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Complete set' }),
    ).toBeInTheDocument()
  })

  it('pauses the whole workout and prevents set completion while paused', async () => {
    const runtime = new WorkoutRuntime(createController(activeAt()), {
      now: () => 31_000,
    })

    render(<WorkoutTimer now={() => 31_000} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Pause workout' }))

    expect(
      await screen.findByRole('button', { name: 'Resume workout' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete set' })).toBeNull()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:30',
      ),
    ).toBeInTheDocument()
  })

  it('wires Complete set through the runtime with stable set identity', async () => {
    const controller = createController(activeAt())
    const runtime = new WorkoutRuntime(controller, { now: () => 11_000 })

    render(
      <WorkoutTimer
        createId={() => 'set-1'}
        now={() => 11_000}
        restTargetMs={90_000}
        runtime={runtime}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Complete set' }))

    await waitFor(() => {
      expect(controller.dispatch).toHaveBeenCalledWith({
        type: 'setCompleted',
        atMs: 11_000,
        setId: 'set-1',
        restTargetMs: 90_000,
      })
    })
    expect(await screen.findByText(/^rest · set 1$/i)).toBeInTheDocument()
  })

  it('wires secondary Finish through the supported finishing transition', async () => {
    const controller = createController(activeAt())
    const runtime = new WorkoutRuntime(controller, { now: () => 21_000 })

    render(<WorkoutTimer now={() => 21_000} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(
      await screen.findByRole('button', { name: 'Continue workout' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'finishRequested',
      atMs: 21_000,
    })
  })

  it('keeps Discard out of the primary action surface', () => {
    const controller = createController(activeAt())
    const runtime = new WorkoutRuntime(controller, { now: () => 21_000 })

    render(<WorkoutTimer now={() => 21_000} runtime={runtime} />)

    expect(
      screen.queryByRole('menuitem', { name: 'Discard workout' }),
    ).toBeNull()
    expect(
      screen.getByRole('button', { name: 'More workout actions' }),
    ).toBeInTheDocument()
    expect(controller.dispatch).not.toHaveBeenCalledWith({
      type: 'workoutDiscarded',
    })
  })

  it('keeps runtime failures visible without applying false UI state', async () => {
    const controller = createController(initialWorkoutState)
    vi.mocked(controller.dispatch).mockRejectedValueOnce(
      new Error('write failed'),
    )
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Start workout' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to update workout. Try again.',
    )
    expect(
      screen.getByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
  })
})
