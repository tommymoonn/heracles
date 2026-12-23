import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
  it('saves a zero-set session from the finishing review', async () => {
    const controller = createController(finishingState())
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)

    const save = screen.getByRole('button', { name: 'Save workout' })

    fireEvent.click(save)

    const successHeading = await screen.findByRole('heading', {
      name: 'Workout saved',
    })
    expect(screen.getByText('0:04, saved to Records')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Session saved to Records.',
    )
    // The Save button is gone; the outcome takes its focus.
    expect(successHeading).toHaveFocus()
    expect(controller.dispatch).toHaveBeenCalledWith({ type: 'sessionSaved' })
    const completed = runtime.getState()
    expect(completed.status).toBe('completed')
    if (completed.status !== 'completed') {
      throw new Error('Expected completed workout')
    }
    expect(completed.session.sets).toHaveLength(0)
  })

  it('renders the saved stage with a read-only set log and functional navigation', () => {
    const completed = transitionWorkout(
      finishingState(restingState(), 32_000),
      { type: 'sessionSaved' },
    )
    const runtime = new WorkoutRuntime(createController(completed))
    const onOpenSavedSession = vi.fn()

    render(
      <WorkoutTimer
        now={() => 32_000}
        onOpenSavedSession={onOpenSavedSession}
        runtime={runtime}
      />,
    )

    expect(
      screen.getByRole('heading', { name: '1 set done' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open set log' }))
    const mobileLog = screen.getByRole('dialog', { name: 'Set log' })
    expect(
      within(mobileLog).getByRole('listitem', { name: 'Set 1' }),
    ).toBeInTheDocument()
    expect(
      within(mobileLog).getByRole('button', { name: 'Undo last set' }),
    ).toBeDisabled()
    fireEvent.click(within(mobileLog).getByRole('button', { name: 'Close' }))

    fireEvent.click(screen.getByRole('button', { name: 'View workout' }))
    expect(onOpenSavedSession).toHaveBeenCalledExactlyOnceWith(
      'session-save-ui',
    )
  })

  it('preserves settled rest-interval data in the completed session', async () => {
    const controller = createController(finishingState(restingState(), 32_000))
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 32_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save workout' }))

    await screen.findByRole('heading', { name: '1 set done' })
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
    const save = screen.getByRole('button', { name: 'Save workout' })
    save.focus()
    fireEvent.click(save)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to save workout. Your workout is still available.',
    )
    expect(
      screen.getByRole('heading', { name: /Save this workout\?$/ }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Workout saved' })).toBeNull()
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
    const save = screen.getByRole('button', { name: 'Save workout' })

    fireEvent.click(save)
    fireEvent.click(save)

    expect(
      dispatch.mock.calls.filter(([event]) => event.type === 'sessionSaved'),
    ).toHaveLength(1)
    expect(screen.queryByRole('heading', { name: 'Workout saved' })).toBeNull()

    pendingSave.resolve(state)
    expect(
      await screen.findByRole('heading', { name: 'Workout saved' }),
    ).toBeInTheDocument()
  })

  it('stays on the saved screen until a new workout is asked for', async () => {
    vi.useFakeTimers()
    const controller = createController(finishingState())
    const runtime = new WorkoutRuntime(controller)

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save workout' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(
      screen.getByRole('heading', { name: 'Workout saved' }),
    ).toBeInTheDocument()
    expect(runtime.getState().status).toBe('completed')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'New workout' }))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(runtime.getState().status).toBe('idle')
    expect(
      screen.getByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '1:30' })).toHaveFocus()
  })

  it('is ready for the next workout after leaving the saved screen', async () => {
    const controller = createController(finishingState())
    const runtime = new WorkoutRuntime(controller)

    const { unmount } = render(
      <WorkoutTimer now={() => 5_000} runtime={runtime} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save workout' }))
    await screen.findByRole('heading', { name: 'Workout saved' })
    unmount()

    await vi.waitFor(() => expect(runtime.getState().status).toBe('idle'))
  })

  it('names the save only when it takes a while', async () => {
    vi.useFakeTimers()
    const pendingSave = deferred<WorkoutState>()
    const state = finishingState()
    const runtime = new WorkoutRuntime({
      getState: () => state,
      dispatch: vi.fn(() => pendingSave.promise),
      dispose: vi.fn(async () => undefined),
    })

    render(<WorkoutTimer now={() => 5_000} runtime={runtime} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save workout' }))
    act(() => vi.advanceTimersByTime(200))
    expect(screen.queryByRole('button', { name: 'Saving…' })).toBeNull()
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  })
})
