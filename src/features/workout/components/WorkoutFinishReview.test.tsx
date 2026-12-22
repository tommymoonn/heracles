import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
      await screen.findByRole('heading', { name: /Save this workout\?$/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '0:20' })).toBeInTheDocument()
    expect(screen.getByText(/^No sets\./)).toBeInTheDocument()
    expect(screen.queryByText(/rest interval/i)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Save workout' }),
    ).toBeInTheDocument()
    // Zero sets: there is nothing to log, so no log trigger.
    expect(screen.queryByRole('button', { name: 'Open set log' })).toBeNull()
  })

  it('keeps internal post-set timing out of review and Continue restores live rest exactly', async () => {
    let nowMs = 32_000
    const controller = createController(restingState())
    const runtime = new WorkoutRuntime(controller, { now: () => nowMs })

    render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)

    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(
      await screen.findByRole('heading', { name: /Save this workout\?$/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/rest interval/i)).toBeNull()
    expect(runtime.getState().status).toBe('finishing')

    nowMs = 42_000
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }))

    expect(await screen.findByText('then set 2')).toBeInTheDocument()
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
      name: /Save this workout\?$/,
    })
    expect(reviewHeading).toHaveFocus()
  })

  it.each([
    {
      phase: 'active',
      makeState: activeState,
      reviewAtMs: 21_000,
      continueAtMs: 22_000,
      figure: 'Set 1',
    },
    {
      phase: 'resting',
      makeState: restingState,
      reviewAtMs: 32_000,
      continueAtMs: 42_000,
      figure: /^\d:\d{2}$/,
    },
    {
      phase: 'overtime',
      makeState: overtimeState,
      reviewAtMs: 70_000,
      continueAtMs: 71_000,
      figure: 'Set 2',
    },
  ])(
    'restores focus to the live $phase timer after Continue',
    async ({ makeState, reviewAtMs, continueAtMs, figure }) => {
      let nowMs = reviewAtMs
      const runtime = new WorkoutRuntime(createController(makeState()), {
        now: () => nowMs,
      })

      render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
      fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

      const continueButton = await screen.findByRole('button', {
        name: 'Keep going',
      })
      continueButton.focus()
      nowMs = continueAtMs
      fireEvent.click(continueButton)

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: figure })).toHaveFocus()
      })
    },
  )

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
      name: 'Keep going',
    })
    continueButton.focus()
    fireEvent.click(continueButton)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to update workout. Try again.',
    )
    expect(
      screen.getByRole('heading', { name: /Save this workout\?$/ }),
    ).toBeInTheDocument()
    expect(continueButton).toHaveFocus()
    expect(screen.queryByRole('heading', { name: 'Ready' })).toBeNull()
  })

  it('keeps completion review free of destructive and editable controls', async () => {
    const runtime = new WorkoutRuntime(createController(restingState()), {
      now: () => 32_000,
    })

    render(<WorkoutTimer now={() => 32_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(
      await screen.findByRole('button', { name: 'Keep going' }),
    ).toBeEnabled()
    expect(screen.queryByText(/danger|discard/i)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
