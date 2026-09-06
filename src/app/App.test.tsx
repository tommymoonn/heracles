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
  type WorkoutState,
} from '../features/workout/model/workoutState'
import { WorkoutRuntime } from '../features/workout/runtime/workoutRuntime'
import { App } from './App'

function runtimeWithState(state: WorkoutState = initialWorkoutState) {
  return new WorkoutRuntime({
    getState: () => state,
    dispatch: vi.fn(async () => state),
    dispose: vi.fn(async () => undefined),
  })
}

function completedSession(
  id = 'saved-session',
  startedAtMs = 1_000,
  finishedAtMs = 61_000,
) {
  return {
    status: 'completed' as const,
    finishedAtMs,
    session: {
      id,
      startedAtMs,
      accumulatedPauseMs: 0,
      liveEventFloorAtMs: finishedAtMs,
      sets: [],
    },
  }
}

describe('App', () => {
  it('renders the Heracles shell with the Timer destination', async () => {
    const runtime = runtimeWithState()
    render(<App runtimeFactory={async () => runtime} />)

    expect(screen.getByText('Heracles')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
  })

  it('owns runtime disposal at the app boundary rather than the Timer presentation', async () => {
    const runtime = runtimeWithState()
    const dispose = vi.spyOn(runtime, 'dispose')
    const view = render(<App runtimeFactory={async () => runtime} />)

    await screen.findByRole('button', { name: 'Start workout' })
    view.unmount()

    expect(dispose).toHaveBeenCalledTimes(1)
  })

  it('keeps an unfinished active workout out of Records history', async () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-session',
    })
    const runtime = runtimeWithState(active)
    const dispose = vi.spyOn(runtime, 'dispose')
    const recordsLoader = vi.fn(async () => [])

    render(
      <App
        recordsLoader={recordsLoader}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Complete set' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))

    expect(
      await screen.findByText('No completed sessions yet.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('active-session')).toBeNull()
    expect(recordsLoader).toHaveBeenCalledTimes(1)
    expect(dispose).not.toHaveBeenCalled()
  })

  it('moves focus into the saved-session surface and restores it to the originating Records row', async () => {
    const runtime = runtimeWithState()

    render(
      <App
        recordsLoader={async () => [completedSession('session-42')]}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    const originRow = await screen.findByRole('button', { name: /workout/ })
    originRow.focus()
    fireEvent.click(originRow)

    const savedSessionHeading = screen.getByRole('heading', {
      name: 'Saved session',
    })
    expect(savedSessionHeading).toHaveFocus()
    expect(
      screen.getByRole('region', { name: 'Saved session' }),
    ).toHaveAttribute('data-session-id', 'session-42')

    fireEvent.click(screen.getByRole('button', { name: 'Back to Records' }))
    expect(await screen.findByRole('button', { name: /workout/ })).toHaveFocus()
  })

  it('restores Records focus by stable session id rather than newest-first row index', async () => {
    const runtime = runtimeWithState()
    const older = completedSession('older-session', 1_000, 61_000)
    const newer = completedSession('newer-session', 100_000, 160_000)

    render(
      <App
        recordsLoader={async () => [older, newer]}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    const rows = await screen.findAllByRole('button', { name: /workout/ })
    expect(rows).toHaveLength(2)

    const olderRow = rows[1]
    if (!olderRow) {
      throw new Error('Expected the older Records row to render.')
    }
    olderRow.focus()
    fireEvent.click(olderRow)
    expect(screen.getByRole('heading', { name: 'Saved session' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Records' }))
    const restoredRows = await screen.findAllByRole('button', {
      name: /workout/,
    })

    expect(restoredRows[1]).toHaveFocus()
    expect(restoredRows[0]).not.toHaveFocus()
  })

  it('falls back to the Records heading when the originating session is missing on return', async () => {
    const runtime = runtimeWithState()
    const recordsLoader = vi
      .fn()
      .mockResolvedValueOnce([completedSession('removed-session')])
      .mockResolvedValueOnce([])

    render(
      <App
        recordsLoader={recordsLoader}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(await screen.findByRole('button', { name: /workout/ }))

    expect(screen.getByRole('heading', { name: 'Saved session' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Records' }))
    await screen.findByText('No completed sessions yet.')
    expect(screen.getByRole('heading', { name: 'Records' })).toHaveFocus()
    expect(recordsLoader).toHaveBeenCalledTimes(2)
  })

  it('deletes the targeted saved session and returns to refreshed Records without removing another session', async () => {
    const runtime = runtimeWithState()
    const target = completedSession('target-session', 1_000, 61_000)
    const survivor = completedSession('survivor-session', 100_000, 160_000)
    let sessions = [target, survivor]
    const savedSessionDeleter = vi.fn(async (sessionId: string) => {
      sessions = sessions.filter((session) => session.session.id !== sessionId)
    })

    render(
      <App
        recordsLoader={async () => sessions}
        runtimeFactory={async () => runtime}
        savedSessionDeleter={savedSessionDeleter}
        savedSessionLoader={async (sessionId) =>
          sessions.find((session) => session.session.id === sessionId) ?? null
        }
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    const rows = await screen.findAllByRole('button', { name: /workout/ })
    const targetRow = rows[1]
    if (!targetRow) throw new Error('Expected target Records row to render.')
    fireEvent.click(targetRow)
    await screen.findByText('Sets')

    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))

    await screen.findByRole('heading', { name: 'Records' })
    const remainingRows = await screen.findAllByRole('button', {
      name: /workout/,
    })
    expect(savedSessionDeleter).toHaveBeenCalledWith('target-session')
    expect(remainingRows).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Records' })).toHaveFocus()
  })
  it('returns from Calendar session detail to the selected day and originating session', async () => {
    const runtime = runtimeWithState()
    const referenceAtMs = new Date(2026, 8, 4, 12).getTime()
    const session = completedSession(
      'calendar-session',
      new Date(2026, 8, 3, 18).getTime(),
      new Date(2026, 8, 3, 18, 30).getTime(),
    )

    render(
      <App
        now={() => referenceAtMs}
        recordsLoader={async () => [session]}
        runtimeFactory={async () => runtime}
        savedSessionLoader={async () => session}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    await screen.findByRole('button', { name: /workout/ })
    fireEvent.click(screen.getByLabelText('Calendar'))

    fireEvent.click(
      screen.getByRole('button', { name: /activity level 1 of 4/i }),
    )
    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    const originRow = within(selectedDay).getByRole('button', {
      name: /workout/i,
    })
    originRow.focus()
    fireEvent.click(originRow)

    expect(screen.getByRole('heading', { name: 'Saved session' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Records' }))

    expect(await screen.findByLabelText('Calendar')).toBeChecked()
    const restoredDay = screen.getByRole('region', { name: 'Selected day' })
    const restoredRow = within(restoredDay).getByRole('button', {
      name: /workout/i,
    })
    await waitFor(() => expect(restoredRow).toHaveFocus())
  })
})

describe('App theme Settings', () => {
  it('opens Settings as secondary access without disposing the Timer runtime and restores focus on Back', async () => {
    const runtime = runtimeWithState()
    const dispose = vi.spyOn(runtime, 'dispose')
    let preference: 'system' | 'light' | 'dark' = 'system'
    const themePreferenceController = {
      applyInitialTheme: vi.fn(),
      dispose: vi.fn(),
      getPreference: () => preference,
      setPreference: vi.fn((next: 'system' | 'light' | 'dark') => {
        preference = next
      }),
      start: vi.fn(),
    }

    render(
      <App
        runtimeFactory={async () => runtime}
        themePreferenceController={themePreferenceController}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    const primaryNavigation = screen.getByRole('navigation', {
      name: 'Primary',
    })
    expect(
      within(primaryNavigation).queryByRole('button', { name: 'Settings' }),
    ).toBeNull()

    const settingsButton = screen.getByRole('button', { name: 'Settings' })
    fireEvent.click(settingsButton)

    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    expect(screen.getByLabelText('System')).toBeChecked()
    expect(dispose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(settingsButton).toHaveFocus()
    expect(dispose).not.toHaveBeenCalled()
  })
})
