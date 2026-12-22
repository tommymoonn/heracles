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
  it('names the set to do, once, while a set is under way', () => {
    renderState(startedWorkout(), 5_000)

    expect(screen.getByRole('heading', { name: 'Set 1' })).toBeInTheDocument()
    expect(screen.getByText('0:04 total')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'No sets done yet' }),
    ).toBeInTheDocument()
    for (const name of ['Set 1 done', 'Pause workout', 'Finish workout']) {
      expect(screen.getByRole('button', { name })).toBeEnabled()
    }
  })

  it('keeps the set on screen while paused during it', () => {
    const paused = transitionWorkout(startedWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    })

    renderState(paused, 10_000)

    expect(screen.getByRole('heading', { name: 'Set 1' })).toBeInTheDocument()
    expect(screen.getByText('Paused')).toBeInTheDocument()
    expect(screen.getByText('0:04 total')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume workout' })).toBeEnabled()
  })

  it('holds the rest that is left while paused during it', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 7_000,
    })

    renderState(paused, 12_000)

    expect(screen.getByRole('heading', { name: '0:25' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '1 set done' })).toBeInTheDocument()
    expect(screen.getByText('Paused')).toBeInTheDocument()
    expect(screen.getByText('0:06 total')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume workout' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Undo set 1' })).toBeNull()
  })

  it('counts rest down and says which set follows', () => {
    renderState(restingWorkout(), 7_000)

    expect(screen.getByRole('heading', { name: '0:25' })).toBeInTheDocument()
    expect(screen.getByText('then set 2')).toBeInTheDocument()
    expect(screen.getByText('0:06 total')).toBeInTheDocument()
    for (const name of [
      'Set 2 done',
      'Undo set 1',
      'Pause workout',
      'Finish workout',
      '−10 sec',
      '+10 sec',
    ]) {
      expect(screen.getByRole('button', { name })).toBeEnabled()
    }
  })

  it.each([
    [0, '0:00 total'],
    [999, '0:00 total'],
    [59_999, '0:59 total'],
    [60_000, '1:00 total'],
    [3_599_999, '59:59 total'],
    [3_600_000, '1:00:00 total'],
    [3_661_999, '1:01:01 total'],
  ])('shows the session total at %i ms', (elapsedMs, expected) => {
    renderState(startedWorkout(), 1_000 + elapsedMs)

    expect(screen.getByText(expected)).toBeInTheDocument()
  })

  it.each([
    ['active', startedWorkout(), false],
    ['rest', restingWorkout(), true],
    [
      'paused active',
      transitionWorkout(startedWorkout(), {
        type: 'workoutPaused',
        atMs: 5_000,
      }),
      false,
    ],
  ])(
    'offers the set log only once a set exists during %s state',
    (_label, state, hasSets) => {
      const runtime = new WorkoutRuntime(createController(state), {
        now: () => 7_000,
      })
      const { unmount } = render(
        <WorkoutTimer now={() => 7_000} runtime={runtime} />,
      )

      expect(screen.queryByRole('complementary')).toBeNull()
      expect(
        screen.queryByRole('button', { name: 'Open set log' }) !== null,
      ).toBe(hasSets)

      unmount()
    },
  )

  it('moves on to the next set once rest is over', () => {
    const overtime = transitionWorkout(restingWorkout(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })

    renderState(overtime, 37_000)

    expect(screen.getByRole('heading', { name: 'Set 2' })).toBeInTheDocument()
    expect(screen.getByText('Go. Rest ended 0:05 ago')).toBeInTheDocument()
    expect(screen.getByText('0:36 total')).toBeInTheDocument()
    for (const name of ['Set 2 done', 'Pause workout', 'Finish workout']) {
      expect(screen.getByRole('button', { name })).toBeEnabled()
    }
    expect(screen.queryByRole('button', { name: '+10 sec' })).toBeNull()
    expect(screen.queryByText(/overtime|over target/i)).toBeNull()
  })

  it('completes the set on Space, except where Space already means something', async () => {
    const runtime = renderState(startedWorkout(), 5_000)
    const dispatch = vi.spyOn(runtime, 'dispatch')

    fireEvent.keyDown(screen.getByRole('button', { name: 'Pause workout' }), {
      key: ' ',
    })
    fireEvent.keyDown(document.body, { key: ' ', repeat: true })
    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.keyDown(document.body, { key: ' ' })
    expect(
      await screen.findByRole('button', { name: 'Set 2 done' }),
    ).toBeEnabled()
    expect(dispatch).toHaveBeenCalledOnce()
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setCompleted' }),
    )
  })

  it('undoes the latest set from the stage after confirmation', async () => {
    const runtime = renderState(restingWorkout(), 7_000)

    fireEvent.click(screen.getByRole('button', { name: 'Undo set 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(runtime.getState().status).toBe('resting')
    expect(screen.getByRole('button', { name: 'Undo set 1' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Undo set 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo set' }))
    const figure = await screen.findByRole('heading', { name: 'Set 1' })
    expect(runtime.getState().status).toBe('active-set')
    await waitFor(() => expect(figure).toHaveFocus())
  })
})
