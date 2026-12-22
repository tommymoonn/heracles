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
      await screen.findByRole('button', { name: 'Set 1 done' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start workout' })).toBeNull()
    // Nothing to log yet, so the clock is the only surface.
    expect(screen.queryByRole('button', { name: 'Open set log' })).toBeNull()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'workoutStarted',
      atMs: 5_000,
      sessionId: 'session-new',
    })
  })

  it('announces meaningful workout transitions without announcing timer ticks', async () => {
    const controller = createController(initialWorkoutState)
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Start workout' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Workout started. Working set in progress.',
      ),
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Set 1 done' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Set 1 complete. Rest started for 1:30.',
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Pause workout' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Workout paused. Timer stopped.',
      ),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Resume workout' }),
    )
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Workout resumed.'),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Finish workout review. Save workout or keep going.',
      ),
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Keep going' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Workout continued.',
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save workout' }))
    await waitFor(() =>
      expect(
        screen.getByText('Session saved to Records.', {
          selector: '[role="status"]',
        }),
      ).toBeInTheDocument(),
    )
  })

  it('announces rest adjustments with the updated remaining duration', async () => {
    const controller = createController(
      transitionWorkout(activeAt(), {
        type: 'setCompleted',
        atMs: 2_000,
        setId: 'set-adjustment',
        restTargetMs: 90_000,
      }),
    )
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: '+10 sec' }))

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Rest adjusted. 1:37 remaining.',
      ),
    )
  })

  it('announces the next set when the runtime reaches the rest target', async () => {
    const controller = createController(
      transitionWorkout(activeAt(), {
        type: 'setCompleted',
        atMs: 2_000,
        setId: 'set-overtime',
        restTargetMs: 30_000,
      }),
    )
    const scheduled = { callback: null as (() => void) | null }
    const runtime = new WorkoutRuntime(controller, {
      now: () => 5_000,
      targetScheduler: {
        schedule: (callback) => {
          scheduled.callback = callback
          return 'rest-target'
        },
        cancel: () => {
          scheduled.callback = null
        },
      },
    })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    const reachTarget = scheduled.callback
    if (!reachTarget) throw new Error('Expected the runtime to schedule rest')
    reachTarget()

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Rest over. Go, set 2.',
      ),
    )
  })

  it('sets the rest length for coming sets on the start screen', () => {
    const runtime = new WorkoutRuntime(createController(initialWorkoutState))
    const onRestTargetChange = vi.fn()
    const { rerender } = render(
      <WorkoutTimer
        onRestTargetChange={onRestTargetChange}
        restTargetMs={20_000}
        runtime={runtime}
      />,
    )

    expect(screen.getByRole('heading', { name: '0:20' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '+10 sec' }))
    expect(onRestTargetChange).toHaveBeenLastCalledWith(30_000)
    fireEvent.click(screen.getByRole('button', { name: '−10 sec' }))
    expect(onRestTargetChange).toHaveBeenLastCalledWith(10_000)

    rerender(
      <WorkoutTimer
        onRestTargetChange={onRestTargetChange}
        restTargetMs={10_000}
        runtime={runtime}
      />,
    )
    expect(screen.getByRole('button', { name: '−10 sec' })).toBeDisabled()
  })

  it('says so when the rest length cannot be saved', () => {
    render(
      <WorkoutTimer
        onRestTargetChange={() => {
          throw new Error('storage is full')
        }}
        runtime={new WorkoutRuntime(createController(initialWorkoutState))}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: '+10 sec' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to save your rest length. Try again.',
    )
    expect(screen.getByRole('heading', { name: '1:30' })).toBeInTheDocument()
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
    expect(screen.queryByRole('button', { name: 'Set 1 done' })).toBeNull()
    expect(screen.getByText('0:30 total')).toBeInTheDocument()

    fireEvent.click(resume)

    expect(
      await screen.findByRole('button', { name: 'Set 1 done' }),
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

    expect(screen.getByRole('heading', { name: 'Set 1' })).toBeInTheDocument()
    expect(screen.getByText('1:00 total')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Set 1 done' }),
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
    expect(screen.queryByRole('button', { name: 'Set 1 done' })).toBeNull()
    expect(screen.getByText('0:30 total')).toBeInTheDocument()
  })

  it('wires the set button through the runtime with stable set identity', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Set 1 done' }))

    await waitFor(() => {
      expect(controller.dispatch).toHaveBeenCalledWith({
        type: 'setCompleted',
        atMs: 11_000,
        setId: 'set-1',
        restTargetMs: 90_000,
      })
    })
    expect(
      await screen.findByRole('img', { name: '1 set done' }),
    ).toBeInTheDocument()
  })

  it('wires secondary Finish through the supported finishing transition', async () => {
    const controller = createController(activeAt())
    const runtime = new WorkoutRuntime(controller, { now: () => 21_000 })

    render(<WorkoutTimer now={() => 21_000} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(
      await screen.findByRole('button', { name: 'Keep going' }),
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
