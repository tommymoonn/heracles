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
import { getRestTiming } from '../model/workoutTiming'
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

function activeState() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-finish-review',
  })
}

function restingState() {
  return transitionWorkout(activeState(), {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: 60_000,
  })
}

function overtimeState() {
  return transitionWorkout(restingState(), {
    type: 'restTargetReached',
    atMs: 62_000,
  })
}

describe('WorkoutTimer finish review', () => {
  it('renders a read-only zero-set review with Save and no editable metadata', async () => {
    const controller = createController(activeState())
    const runtime = new WorkoutRuntime(controller, { now: () => 21_000 })

    render(<WorkoutTimer now={() => 21_000} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(
      await screen.findByRole('heading', { name: 'Save this workout?' }),
    ).toBeInTheDocument()
    expect(screen.getByText('SESSION DURATION')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '00:20' })).toBeInTheDocument()
    expect(screen.getByText('Completed')).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '0',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/rest interval/i)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Save session' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('complementary', { name: 'Current session' }),
    ).toBeInTheDocument()
  })

  it('keeps internal post-set timing out of review and Continue restores live rest exactly', async () => {
    let nowMs = 32_000
    const controller = createController(restingState())
    const runtime = new WorkoutRuntime(controller, { now: () => nowMs })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(
      await screen.findByRole('heading', { name: 'Save this workout?' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/rest interval/i)).toBeNull()
    expect(runtime.getState().status).toBe('finishing')

    nowMs = 42_000
    fireEvent.click(screen.getByRole('button', { name: 'Continue workout' }))

    expect(await screen.findByText(/rest · set 1/i)).toBeInTheDocument()
    expect(runtime.getState().status).toBe('resting')
    expect(getRestTiming(runtime.getState(), nowMs)?.elapsedMs).toBe(30_000)
    expect(screen.queryByRole('button', { name: 'Resume workout' })).toBeNull()
  })

  it('moves focus into Finish review when Finish opens', async () => {
    const runtime = new WorkoutRuntime(createController(activeState()), {
      now: () => 21_000,
    })

    render(<WorkoutTimer now={() => 21_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const reviewHeading = await screen.findByRole('heading', {
      name: 'Save this workout?',
    })
    expect(reviewHeading).toHaveFocus()
  })

  it('restores focus to the active Timer heading after Continue succeeds', async () => {
    let nowMs = 21_000
    const runtime = new WorkoutRuntime(createController(activeState()), {
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const continueButton = await screen.findByRole('button', {
      name: 'Continue workout',
    })
    continueButton.focus()
    nowMs = 22_000
    fireEvent.click(continueButton)

    await waitFor(() => {
      expect(document.querySelector('[data-timer-clock]')).toHaveFocus()
    })
  })

  it('restores focus to the resting Timer heading after Continue succeeds', async () => {
    let nowMs = 32_000
    const runtime = new WorkoutRuntime(createController(restingState()), {
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const continueButton = await screen.findByRole('button', {
      name: 'Continue workout',
    })
    continueButton.focus()
    nowMs = 42_000
    fireEvent.click(continueButton)

    await waitFor(() => {
      expect(document.querySelector('[data-timer-clock]')).toHaveFocus()
    })
  })

  it('restores focus to the overtime Timer heading after Continue succeeds', async () => {
    let nowMs = 70_000
    const runtime = new WorkoutRuntime(createController(overtimeState()), {
      now: () => nowMs,
    })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const continueButton = await screen.findByRole('button', {
      name: 'Continue workout',
    })
    continueButton.focus()
    nowMs = 71_000
    fireEvent.click(continueButton)

    await waitFor(() => {
      expect(document.querySelector('[data-timer-clock]')).toHaveFocus()
    })
  })

  it('keeps focus in Finish review when Continue persistence fails', async () => {
    let state = activeState()
    const controller: WorkoutRuntimeController = {
      getState: () => state,
      dispatch: vi.fn(async (event: WorkoutEvent) => {
        if (event.type === 'finishCancelled') {
          throw new Error('persist failed')
        }
        state = transitionWorkout(state, event)
        return state
      }),
      dispose: vi.fn(async () => undefined),
    }
    const runtime = new WorkoutRuntime(controller, { now: () => 21_000 })

    render(<WorkoutTimer now={() => 21_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const continueButton = await screen.findByRole('button', {
      name: 'Continue workout',
    })
    continueButton.focus()
    fireEvent.click(continueButton)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to update workout. Try again.',
    )
    expect(
      screen.getByRole('heading', { name: 'Save this workout?' }),
    ).toBeInTheDocument()
    expect(continueButton).toHaveFocus()
    expect(screen.queryByRole('heading', { name: 'Ready' })).toBeNull()
  })

  it('keeps Finish as normal completion styling and summary controls read-only', async () => {
    const runtime = new WorkoutRuntime(createController(restingState()), {
      now: () => 32_000,
    })

    render(<WorkoutTimer now={() => 32_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const continueButton = await screen.findByRole('button', {
      name: 'Continue workout',
    })
    expect(continueButton).toHaveAttribute('data-variant', 'quiet')
    expect(screen.queryByText(/danger|discard/i)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
