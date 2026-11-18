import { act, fireEvent, render, screen } from '@testing-library/react'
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

function activeState() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-save-ui',
  })
}

function finishingState(source: WorkoutState = activeState(), atMs = 5_000) {
  return transitionWorkout(source, { type: 'finishRequested', atMs })
}

function restingState() {
  return transitionWorkout(activeState(), {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-save-ui',
    restTargetMs: 60_000,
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

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, reject, resolve }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('WorkoutTimer save session', () => {
  it('makes Save the primary finishing action and saves a zero-set session', async () => {
    const controller = createController(finishingState())
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)

    const save = screen.getByRole('button', { name: 'Save session' })
    expect(save).toHaveAttribute('data-variant', 'primary')
    expect(
      screen.getByRole('button', { name: 'Continue workout' }),
    ).toHaveAttribute('data-variant', 'standard')

    fireEvent.click(save)

    const successStatus = await screen.findByRole('status')
    const successHeading = screen.getByRole('heading', {
      name: 'Session saved',
    })
    expect(successStatus).toHaveTextContent('Session saved')
    expect(successHeading).not.toHaveFocus()
    expect(successHeading).not.toHaveAttribute('tabindex')
    expect(controller.dispatch).toHaveBeenCalledWith({ type: 'sessionSaved' })
    const completed = runtime.getState()
    expect(completed.status).toBe('completed')
    if (completed.status !== 'completed') {
      throw new Error('Expected completed workout')
    }
    expect(completed.session.sets).toHaveLength(0)
    expect(screen.queryByText(/records/i)).toBeNull()
  })

  it('preserves settled rest-interval data in the completed session', async () => {
    const controller = createController(finishingState(restingState(), 32_000))
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 32_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save session' }))

    await screen.findByRole('heading', { name: 'Session saved' })
    const completed = runtime.getState()
    expect(completed.status).toBe('completed')
    if (completed.status !== 'completed') {
      throw new Error('Expected completed workout')
    }
    expect(completed.session.sets[0]?.postSetIntervalMs).toBe(30_000)
  })

  it('does not publish success when Save persistence fails', async () => {
    let state = finishingState()
    const controller: WorkoutRuntimeController = {
      getState: () => state,
      dispatch: vi.fn(async (event: WorkoutEvent) => {
        if (event.type === 'sessionSaved') {
          throw new Error('fixture save failure')
        }
        state = transitionWorkout(state, event)
        return state
      }),
      dispose: vi.fn(async () => undefined),
    }
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    const save = screen.getByRole('button', { name: 'Save session' })
    save.focus()
    fireEvent.click(save)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to save workout. Your workout is still available.',
    )
    expect(
      screen.getByRole('heading', { name: 'Finish workout' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Session saved' })).toBeNull()
    expect(runtime.getState().status).toBe('finishing')
    expect(save).toHaveFocus()
  })

  it('suppresses duplicate Save activation while the durable commit is pending', async () => {
    let state = finishingState()
    const pendingSave = deferred<WorkoutState>()
    const dispatch = vi.fn((event: WorkoutEvent) => {
      if (event.type === 'sessionSaved') {
        state = transitionWorkout(state, event)
        return pendingSave.promise
      }
      state = transitionWorkout(state, event)
      return Promise.resolve(state)
    })
    const controller: WorkoutRuntimeController = {
      getState: () => state,
      dispatch,
      dispose: vi.fn(async () => undefined),
    }
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    const save = screen.getByRole('button', { name: 'Save session' })

    fireEvent.click(save)
    fireEvent.click(save)

    expect(
      dispatch.mock.calls.filter(([event]) => event.type === 'sessionSaved'),
    ).toHaveLength(1)
    expect(screen.queryByRole('heading', { name: 'Session saved' })).toBeNull()

    pendingSave.resolve(state)
    expect(
      await screen.findByRole('heading', { name: 'Session saved' }),
    ).toBeInTheDocument()
  })

  it('shows success briefly and then returns the Timer model to idle', async () => {
    vi.useFakeTimers()
    const controller = createController(finishingState())
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save session' }))

    await act(async () => {
      await Promise.resolve()
    })
    expect(
      screen.getByRole('heading', { name: 'Session saved' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(runtime.getState().status).toBe('completed')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })

    expect(runtime.getState().status).toBe('idle')
    expect(
      screen.getByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ready' })).toHaveFocus()
    expect(controller.dispatch).toHaveBeenCalledWith({
      type: 'completionAcknowledged',
    })
    expect(
      controller.dispatch.mock.calls.filter(
        ([event]) => event.type === 'completionAcknowledged',
      ),
    ).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000)
    })
    expect(runtime.getState().status).toBe('idle')
    expect(
      controller.dispatch.mock.calls.filter(
        ([event]) => event.type === 'completionAcknowledged',
      ),
    ).toHaveLength(1)
  })
})
