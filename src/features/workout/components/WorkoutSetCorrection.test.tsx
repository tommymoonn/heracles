import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'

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

function buildOneSetState(restTargetMs = 10_000): WorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-correction',
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-one',
    restTargetMs,
  })
  return state
}

function buildTwoSetState(firstRestTargetMs = 10_000): WorkoutState {
  return transitionWorkout(buildOneSetState(firstRestTargetMs), {
    type: 'setCompleted',
    atMs: 5_000,
    setId: 'set-two',
    restTargetMs: 10_000,
  })
}

function createController(
  initialState: WorkoutState,
  options: Readonly<{ failUndo?: boolean }> = {},
): WorkoutRuntimeController & { dispatch: ReturnType<typeof vi.fn> } {
  let state = initialState
  const dispatch = vi.fn(async (event: WorkoutEvent) => {
    if (options.failUndo && event.type === 'setCompletionUndone') {
      throw new Error('fixture undo persistence failure')
    }

    state = transitionWorkout(state, event)
    return state
  })

  return {
    getState: () => state,
    dispatch,
    dispose: vi.fn(async () => undefined),
  }
}

function requestLatestSetUndo(setNumber: number) {
  // Undo lives in the set log sheet; open it first when it is closed.
  const logTrigger = screen.queryByRole('button', { name: 'Open set log' })
  if (logTrigger && !screen.queryByRole('region', { name: 'Set log' })) {
    fireEvent.click(logTrigger)
  }
  const trigger = screen.getByRole('button', {
    name: `Undo Set ${setNumber} completion`,
  })
  fireEvent.click(trigger)
  return trigger
}

describe('WorkoutTimer latest-set correction', () => {
  it('requires lower-risk confirmation by default, and Cancel preserves exact state and restores row-action focus', () => {
    const initial = buildTwoSetState()
    const controller = createController(initial)
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(<WorkoutTimer now={() => 8_000} runtime={runtime} />)
    requestLatestSetUndo(2)

    const dialog = screen.getByRole('dialog', {
      name: 'Undo last set?',
    })
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(runtime.getState()).toBe(initial)
    expect(controller.dispatch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(runtime.getState()).toBe(initial)
    expect(screen.getByRole('listitem', { name: 'Set 2' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Undo Set 2 completion' }),
    ).toHaveFocus()
  })

  it('confirms with the stable latest-set ID and restores the previous live rest owner', async () => {
    const controller = createController(buildTwoSetState())
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(<WorkoutTimer now={() => 8_000} runtime={runtime} />)
    requestLatestSetUndo(2)
    fireEvent.click(screen.getByRole('button', { name: 'Undo set' }))

    await waitFor(() =>
      expect(controller.dispatch).toHaveBeenCalledWith({
        type: 'setCompletionUndone',
        setId: 'set-two',
        atMs: 8_000,
      }),
    )

    const region = await screen.findByRole('region', { name: 'Set log' })
    expect(within(region).queryByRole('listitem', { name: 'Set 2' })).toBeNull()
    expect(
      within(region).getByRole('listitem', { name: 'Set 1' }),
    ).toBeInTheDocument()
    expect(within(region).getByText('Rest target')).toBeInTheDocument()
    expect(within(region).getByText('00:10')).toBeInTheDocument()
    expect(runtime.getState().status).toBe('resting')
  })

  it('skips the intermediate confirmation when lower-risk confirmations are disabled', async () => {
    const controller = createController(buildTwoSetState())
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(
      <WorkoutTimer
        lowRiskConfirmationRequired={false}
        now={() => 8_000}
        runtime={runtime}
      />,
    )
    requestLatestSetUndo(2)

    expect(screen.queryByRole('heading', { name: 'Undo last set?' })).toBeNull()
    await waitFor(() =>
      expect(controller.dispatch).toHaveBeenCalledWith({
        type: 'setCompletionUndone',
        setId: 'set-two',
        atMs: 8_000,
      }),
    )
    expect(runtime.getState().status).toBe('resting')
  })

  it('undoing Set 1 returns to active Set 1 with a zero-set set log', async () => {
    const controller = createController(buildOneSetState())
    const runtime = new WorkoutRuntime(controller, { now: () => 4_000 })

    render(
      <WorkoutTimer
        lowRiskConfirmationRequired={false}
        now={() => 4_000}
        runtime={runtime}
      />,
    )
    requestLatestSetUndo(1)

    // The sheet stays open over the stage, which is aria-hidden meanwhile.
    await screen.findByRole('button', { name: 'Complete set', hidden: true })
    expect(runtime.getState().status).toBe('active-set')
    const region = screen.getByRole('region', { name: 'Set log' })
    expect(within(region).getByText(/No sets yet/)).toBeInTheDocument()
    expect(within(region).queryByRole('listitem', { name: 'Set 1' })).toBeNull()
  })

  it('restores overtime presentation when the previous set is already beyond its target', async () => {
    const controller = createController(buildTwoSetState(5_000))
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(
      <WorkoutTimer
        lowRiskConfirmationRequired={false}
        now={() => 8_000}
        runtime={runtime}
      />,
    )
    requestLatestSetUndo(2)

    await screen.findByRole('heading', { name: '+00:01', hidden: true })
    expect(runtime.getState().status).toBe('resting-overtime')
    const region = screen.getByRole('region', { name: 'Set log' })
    expect(within(region).getByText('Rest target')).toBeInTheDocument()
    expect(within(region).getByText('00:05')).toBeInTheDocument()
  })

  it('keeps a paused workout paused while restoring the previous live rest state', async () => {
    const paused = transitionWorkout(buildTwoSetState(), {
      type: 'workoutPaused',
      atMs: 6_000,
    })
    const controller = createController(paused)
    const runtime = new WorkoutRuntime(controller, { now: () => 12_000 })

    render(
      <WorkoutTimer
        lowRiskConfirmationRequired={false}
        now={() => 12_000}
        runtime={runtime}
      />,
    )
    requestLatestSetUndo(2)

    await waitFor(() => expect(runtime.getState().status).toBe('paused'))
    expect(screen.getByText('Resume when ready')).toBeInTheDocument()
    const region = screen.getByRole('region', { name: 'Set log' })
    expect(within(region).queryByRole('listitem', { name: 'Set 2' })).toBeNull()
    expect(
      within(region).getByRole('listitem', { name: 'Set 1' }),
    ).toBeInTheDocument()
    expect(within(region).getByText('Rest target')).toBeInTheDocument()
    expect(within(region).getByText('00:10')).toBeInTheDocument()
  })

  it('keeps failed undo visible and exposes an actionable error while confirmation remains retryable', async () => {
    const initial = buildTwoSetState()
    const controller = createController(initial, { failUndo: true })
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(<WorkoutTimer now={() => 8_000} runtime={runtime} />)
    requestLatestSetUndo(2)
    const confirm = screen.getByRole('button', { name: 'Undo set' })
    fireEvent.click(confirm)

    expect(
      await within(
        screen.getByRole('dialog', { name: 'Undo last set?' }),
      ).findByRole('alert'),
    ).toHaveTextContent(
      'Unable to undo set completion. Your set is still in the log. Try again.',
    )
    expect(runtime.getState()).toBe(initial)
    expect(
      screen.getByRole('heading', { name: 'Undo last set?' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(confirm).not.toBeDisabled())
  })

  it('keeps mobile Set Log open after correction and shows direct-failure errors in that surface', async () => {
    const controller = createController(buildTwoSetState(), { failUndo: true })
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(
      <WorkoutTimer
        lowRiskConfirmationRequired={false}
        now={() => 8_000}
        runtime={runtime}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open set log' }))
    requestLatestSetUndo(2)

    const setLog = screen.getByRole('region', { name: 'Set log' })
    expect(
      within(setLog).getByRole('listitem', { name: 'Set 2' }),
    ).toBeInTheDocument()
    expect(await within(setLog).findByRole('alert')).toHaveTextContent(
      'Unable to undo set completion. Your set is still in the log. Try again.',
    )
  })

  it('returns to mobile Set Log after confirmation, reflects successful correction, and restores Cancel focus to the row action', async () => {
    const controller = createController(buildTwoSetState())
    const runtime = new WorkoutRuntime(controller, { now: () => 8_000 })

    render(
      <StrictMode>
        <WorkoutTimer now={() => 8_000} runtime={runtime} />
      </StrictMode>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open set log' }))
    requestLatestSetUndo(2)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('region', { name: 'Set log' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Undo Set 2 completion' }),
    ).toHaveFocus()

    requestLatestSetUndo(2)
    fireEvent.click(screen.getByRole('button', { name: 'Undo set' }))

    const setLog = await screen.findByRole('region', { name: 'Set log' })
    expect(within(setLog).queryByRole('listitem', { name: 'Set 2' })).toBeNull()
    expect(
      within(setLog).getByRole('listitem', { name: 'Set 1' }),
    ).toBeInTheDocument()
    expect(within(setLog).getByText('Rest target')).toBeInTheDocument()
    expect(within(setLog).getByText('00:10')).toBeInTheDocument()
  })
})
