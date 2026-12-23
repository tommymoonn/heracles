import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type AppTheme,
} from '../storage/settingsStorage'
import type { WorkoutPreferences } from '../features/settings/themePreference'
import type { BackupRestoreMutationLifecycle } from '../features/data/backupRestore'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../features/workout/model/workoutState'
import { WorkoutRuntime } from '../features/workout/runtime/workoutRuntime'
import { AppRouter as App } from './router'

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((next) => {
    resolve = next
  })
  return { promise, resolve }
}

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

afterEach(() => {
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}`,
  )
})

describe('App', () => {
  it('renders the Heracles shell with the Timer destination', async () => {
    const runtime = runtimeWithState()
    render(<App runtimeFactory={async () => runtime} />)

    expect(
      screen.getByRole('button', { name: 'Heracles, Timer' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
  })

  it('cold-loads supported hash routes without depending on a server pathname', async () => {
    window.history.replaceState(null, '', '#/timer')
    const timerRuntime = runtimeWithState()
    const timerView = render(<App runtimeFactory={async () => timerRuntime} />)

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Timer' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    timerView.unmount()

    window.history.replaceState(null, '', '#/records')
    const recordsRuntime = runtimeWithState()
    const recordsView = render(
      <App
        recordsLoader={async () => []}
        runtimeFactory={async () => recordsRuntime}
      />,
    )

    expect(
      await screen.findByRole('heading', { name: 'Records' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Records' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByLabelText('Recent')).toBeChecked()
    recordsView.unmount()

    window.history.replaceState(null, '', '#/settings')
    const settingsRuntime = runtimeWithState()
    const settingsView = render(
      <App runtimeFactory={async () => settingsRuntime} />,
    )

    expect(
      await screen.findByRole('heading', { name: 'Settings' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Timer' }))
    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(window.location.hash).toBe('#/timer')
    expect(screen.getByRole('button', { name: 'Timer' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    settingsView.unmount()
  })

  it('owns runtime disposal at the app boundary rather than the Timer presentation', async () => {
    const runtime = runtimeWithState()
    const dispose = vi.spyOn(runtime, 'dispose')
    const view = render(<App runtimeFactory={async () => runtime} />)

    await screen.findByRole('button', { name: 'Start workout' })
    view.unmount()

    expect(dispose).toHaveBeenCalledTimes(1)
  })

  it('keeps a live rest alert and workout state intact across primary navigation', async () => {
    let overtime = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-navigation-session',
    })
    overtime = transitionWorkout(overtime, {
      type: 'setCompleted',
      atMs: 2_000,
      setId: 'set-1',
      restTargetMs: 1_000,
    })
    overtime = transitionWorkout(overtime, {
      type: 'restTargetReached',
      atMs: 3_000,
    })

    const controllerDispatch = vi.fn(async () => overtime)
    const controllerDispose = vi.fn(async () => undefined)
    const alertService = {
      prime: vi.fn(),
      activate: vi.fn(),
      stop: vi.fn(),
      stopManually: vi.fn(),
      isRepeating: vi.fn(() => true),
      dispose: vi.fn(),
    }
    const runtime = new WorkoutRuntime(
      {
        getState: () => overtime,
        dispatch: controllerDispatch,
        dispose: controllerDispose,
      },
      {
        alertService,
        now: () => 3_500,
        restSoundEnabled: true,
        repeatRestAlertEnabled: true,
      },
    )

    render(
      <App
        now={() => 3_500}
        recordsLoader={async () => []}
        repeatRestAlertEnabled
        restSoundEnabled
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Stop alert' })
    const stateBeforeNavigation = runtime.getState()

    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    expect(
      await screen.findByRole('heading', { name: 'Records' }),
    ).toBeInTheDocument()

    const primaryNavigation = screen.getByRole('navigation', {
      name: 'Primary navigation',
    })
    expect(
      within(primaryNavigation).queryByRole('button', { name: 'Set log' }),
    ).toBeNull()
    expect(within(primaryNavigation).queryByLabelText('Calendar')).toBeNull()
    expect(within(primaryNavigation).queryByLabelText('List')).toBeNull()

    const activeWorkoutReturn = screen.getByRole('button', {
      name: 'Workout active · 0:02, return to Timer',
    })
    expect(activeWorkoutReturn).toHaveTextContent('Go, set 2')
    expect(activeWorkoutReturn).not.toHaveTextContent(/pause|resume/i)

    fireEvent.click(activeWorkoutReturn)
    expect(
      await screen.findByRole('button', { name: 'Stop alert' }),
    ).toBeInTheDocument()

    expect(runtime.getState()).toBe(stateBeforeNavigation)
    expect(controllerDispatch).not.toHaveBeenCalled()
    expect(controllerDispose).not.toHaveBeenCalled()
    expect(alertService.stop).not.toHaveBeenCalled()
    expect(alertService.dispose).not.toHaveBeenCalled()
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

    await screen.findByRole('button', { name: 'Set 1 done' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(screen.getByLabelText('Recent'))

    expect(await screen.findByText('No sessions yet.')).toBeInTheDocument()
    expect(screen.queryByText('active-session')).toBeNull()
    // Once ahead of time, once on opening Records.
    expect(recordsLoader).toHaveBeenCalledTimes(2)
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
    fireEvent.click(screen.getByLabelText('Recent'))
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
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /workout/ })).toHaveFocus(),
    )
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
    fireEvent.click(screen.getByLabelText('Recent'))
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

  it('shows imported sessions in Records that was already open behind Settings', async () => {
    const runtime = runtimeWithState()
    let stored = [completedSession('existing', 1_000, 61_000)]
    const importBackup = vi.fn(async () => {
      stored = [...stored, completedSession('imported', 100_000, 160_000)]
      return {
        sessionsAdded: 1,
        duplicatesSkipped: 0,
        conflictsLeftUnchanged: 0,
        conflictSessionIds: [],
      }
    })

    render(
      <App
        importBackup={importBackup}
        recordsLoader={async () => stored}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    expect(
      await screen.findAllByRole('button', { name: /workout/ }),
    ).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await screen.findByText(/1 sessions added/)
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /workout/ })).toHaveLength(
        2,
      ),
    )
  })

  it('falls back to the Records heading when the originating session is missing on return', async () => {
    const runtime = runtimeWithState()
    let stored = [completedSession('removed-session')]
    const recordsLoader = vi.fn(async () => stored)

    render(
      <App
        recordsLoader={recordsLoader}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(screen.getByLabelText('Recent'))
    fireEvent.click(await screen.findByRole('button', { name: /workout/ }))

    expect(screen.getByRole('heading', { name: 'Saved session' })).toHaveFocus()

    stored = []
    fireEvent.click(screen.getByRole('button', { name: 'Back to Records' }))
    await screen.findByText('No sessions yet.')
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Records' })).toHaveFocus(),
    )
    expect(recordsLoader).toHaveBeenCalledTimes(3)
  })

  it('shows known sessions at once, before storage answers again', async () => {
    const recordsLoader = vi
      .fn()
      .mockResolvedValueOnce([completedSession('known')])
      .mockReturnValue(new Promise(() => undefined))

    render(
      <App
        recordsLoader={recordsLoader}
        runtimeFactory={async () => runtimeWithState()}
        savedSessionLoader={() => new Promise(() => undefined)}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(screen.getByRole('button', { name: /workout/ }))
    expect(screen.getByText('No sets')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Records' }))
    expect(screen.getByRole('button', { name: /workout/ })).toHaveFocus()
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
    fireEvent.click(screen.getByLabelText('Recent'))
    const rows = await screen.findAllByRole('button', { name: /workout/ })
    const targetRow = rows[1]
    if (!targetRow) throw new Error('Expected target Records row to render.')
    fireEvent.click(targetRow)
    await screen.findByText('No sets')

    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))
    fireEvent.click(
      within(
        screen.getByRole('dialog', { name: 'Delete saved session?' }),
      ).getByRole('button', { name: 'Delete session' }),
    )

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
    fireEvent.click(await screen.findByLabelText('Calendar'))
    expect(screen.getByLabelText('Calendar')).toBeChecked()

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
    fireEvent.click(screen.getByRole('button', { name: 'Back to Calendar' }))

    expect(await screen.findByLabelText('Calendar')).toBeChecked()
    const restoredDay = screen.getByRole('region', { name: 'Selected day' })
    const restoredRow = within(restoredDay).getByRole('button', {
      name: /workout/i,
    })
    await waitFor(() => expect(restoredRow).toHaveFocus())
  })

  it('preserves Calendar selected-date context through secondary Settings', async () => {
    const runtime = runtimeWithState()
    const referenceAtMs = new Date(2026, 8, 7, 12).getTime()
    const session = completedSession(
      'calendar-settings-session',
      new Date(2026, 8, 3, 18).getTime(),
      new Date(2026, 8, 3, 18, 30).getTime(),
    )

    render(
      <App
        now={() => referenceAtMs}
        recordsLoader={async () => [session]}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(await screen.findByLabelText('Calendar'))
    fireEvent.click(screen.getByRole('button', { name: /September 3, 2026/ }))
    expect(
      screen.getByRole('button', { name: /September 3, 2026/ }),
    ).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))

    expect(await screen.findByLabelText('Calendar')).toBeChecked()
    expect(
      screen.getByRole('button', { name: /September 3, 2026/ }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('preserves the List representation through secondary Settings', async () => {
    const runtime = runtimeWithState()

    render(
      <App
        recordsLoader={async () => []}
        runtimeFactory={async () => runtime}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(await screen.findByLabelText('Recent'))
    expect(screen.getByLabelText('Recent')).toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))

    expect(await screen.findByLabelText('Recent')).toBeChecked()
  })

  it('returns from secondary Settings to the originating saved-session row', async () => {
    const runtime = runtimeWithState()
    const session = completedSession('settings-saved-session')

    render(
      <App
        recordsLoader={async () => [session]}
        runtimeFactory={async () => runtime}
        savedSessionLoader={async () => session}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(await screen.findByLabelText('Recent'))
    fireEvent.click(await screen.findByRole('button', { name: /workout/i }))
    expect(screen.getByRole('heading', { name: 'Saved session' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))

    expect(await screen.findByLabelText('Recent')).toBeChecked()
    const originRow = await screen.findByRole('button', { name: /workout/i })
    await waitFor(() => expect(originRow).toHaveFocus())
    fireEvent.click(originRow)
    expect(screen.getByRole('heading', { name: 'Saved session' })).toBeVisible()
  })
})

describe('App theme Settings', () => {
  it('opens Settings as secondary access without disposing the Timer runtime and returns through primary navigation', async () => {
    const runtime = runtimeWithState()
    const dispose = vi.spyOn(runtime, 'dispose')
    let settings: AppSettings = { ...DEFAULT_APP_SETTINGS }
    const themePreferenceController = {
      applyInitialTheme: vi.fn(),
      getPreference: () => 'light' as const,
      getSettings: () => settings,
      setPreference: vi.fn((next: 'system' | 'light' | 'dark') => {
        settings = { ...settings, theme: next }
      }),
      setConfirmationPreference: vi.fn((required: boolean) => {
        settings = { ...settings, confirmLowRiskDestructiveActions: required }
        return settings
      }),
      setWorkoutPreferences: vi.fn((next: WorkoutPreferences) => {
        settings = { ...settings, ...next }
        return settings
      }),
    }

    render(
      <App
        runtimeFactory={async () => runtime}
        themePreferenceController={themePreferenceController}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    const primaryNavigation = screen.getByRole('navigation', {
      name: 'Primary navigation',
    })
    expect(
      within(primaryNavigation).getByRole('button', { name: 'Settings' }),
    ).toBeInTheDocument()

    const settingsButton = screen.getByRole('button', { name: 'Settings' })
    fireEvent.click(settingsButton)

    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    expect(screen.queryByText('Appearance')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Switch to dark theme' }),
    )
    expect(settings.theme).toBe('dark')
    themePreferenceController.setPreference.mockImplementationOnce(() => {
      throw new Error('storage unavailable')
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Switch to light theme' }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to save theme preference',
    )
    expect(settings.theme).toBe('dark')
    const timerSurface = screen.getByRole('button', {
      name: 'Start workout',
      hidden: true,
    })
    expect(timerSurface.closest('.hidden')).not.toBeNull()
    expect(dispose).not.toHaveBeenCalled()

    const timerNavigation = screen.getByRole('button', { name: 'Timer' })
    timerNavigation.focus()
    fireEvent.click(timerNavigation)

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(timerNavigation).toHaveFocus()
    expect(dispose).not.toHaveBeenCalled()
  })
})

describe('App Timer and Sound Settings', () => {
  function settingsController(overrides: Partial<AppSettings> = {}) {
    let settings: AppSettings = { ...DEFAULT_APP_SETTINGS, ...overrides }
    return {
      applyInitialTheme: vi.fn(),
      getPreference: (): 'light' | 'dark' =>
        settings.theme === 'dark' ? 'dark' : 'light',
      getSettings: () => settings,
      setPreference: vi.fn((theme: AppTheme) => {
        settings = { ...settings, theme }
      }),
      setConfirmationPreference: vi.fn((required: boolean) => {
        settings = { ...settings, confirmLowRiskDestructiveActions: required }
        return settings
      }),
      setWorkoutPreferences: vi.fn((next: WorkoutPreferences) => {
        settings = { ...settings, ...next }
        return settings
      }),
    }
  }

  it('uses a changed default rest duration for the next rest without mutating the current rest', async () => {
    const currentRest = transitionWorkout(
      transitionWorkout(initialWorkoutState, {
        type: 'workoutStarted',
        atMs: 1_000,
        sessionId: 'active-session',
      }),
      {
        type: 'setCompleted',
        atMs: 2_000,
        setId: 'set-1',
        restTargetMs: 30_000,
      },
    )
    const runtime = runtimeWithState(currentRest)
    const dispatch = vi.spyOn(runtime, 'dispatch')
    const themePreferenceController = settingsController({
      defaultRestDurationMs: 30_000,
    })

    render(
      <App
        createId={() => 'set-2'}
        now={() => 12_000}
        runtimeFactory={async () => runtime}
        themePreferenceController={themePreferenceController}
      />,
    )

    expect(
      await screen.findByRole('heading', { name: '0:20' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.change(screen.getByLabelText('Minutes'), {
      target: { value: '0' },
    })
    fireEvent.change(screen.getByLabelText('Seconds'), {
      target: { value: '45' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }))
    fireEvent.click(screen.getByRole('button', { name: 'Timer' }))

    expect(
      await screen.findByRole('heading', { name: '0:20' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Set 2 done' }))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'setCompleted',
      atMs: 12_000,
      setId: 'set-2',
      restTargetMs: 45_000,
    })
  })

  it('keeps a rest length chosen on the start screen in Settings', async () => {
    const themePreferenceController = settingsController({
      defaultRestDurationMs: 90_000,
    })
    render(
      <App
        runtimeFactory={async () => runtimeWithState()}
        themePreferenceController={themePreferenceController}
      />,
    )

    fireEvent.click(await screen.findByRole('button', { name: '+10 sec' }))
    expect(screen.getByRole('heading', { name: '1:40' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByLabelText('Minutes')).toHaveValue(1)
    expect(screen.getByLabelText('Seconds')).toHaveValue(40)
  })

  it('updates current rest-alert options without recreating or resetting the workout runtime', async () => {
    const runtime = runtimeWithState()
    const updateRestAlertSettings = vi.spyOn(runtime, 'updateRestAlertSettings')
    const dispose = vi.spyOn(runtime, 'dispose')
    const runtimeFactory = vi.fn(async () => runtime)
    const themePreferenceController = settingsController({
      restSoundEnabled: true,
      repeatRestAlertEnabled: true,
    })

    render(
      <App
        runtimeFactory={runtimeFactory}
        themePreferenceController={themePreferenceController}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    updateRestAlertSettings.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Rest-end alert' }))

    await waitFor(() =>
      expect(updateRestAlertSettings).toHaveBeenLastCalledWith({
        soundEnabled: false,
        repeatEnabled: true,
      }),
    )
    expect(runtimeFactory).toHaveBeenCalledTimes(1)
    expect(dispose).not.toHaveBeenCalled()
    expect(runtime.getState().status).toBe('idle')
  })
})

describe('App Confirmation and Data Settings', () => {
  function settingsController(overrides: Partial<AppSettings> = {}) {
    let settings: AppSettings = { ...DEFAULT_APP_SETTINGS, ...overrides }
    return {
      applyInitialTheme: vi.fn(),
      getPreference: (): 'light' | 'dark' =>
        settings.theme === 'dark' ? 'dark' : 'light',
      getSettings: () => settings,
      setPreference: vi.fn((theme: AppTheme) => {
        settings = { ...settings, theme }
      }),
      setConfirmationPreference: vi.fn((required: boolean) => {
        settings = { ...settings, confirmLowRiskDestructiveActions: required }
        return settings
      }),
      setWorkoutPreferences: vi.fn((next: WorkoutPreferences) => {
        settings = { ...settings, ...next }
        return settings
      }),
    }
  }

  it('changes the lower-risk confirmation policy without recreating or resetting an active workout', async () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-session',
    })
    const runtime = runtimeWithState(active)
    const dispatch = vi.spyOn(runtime, 'dispatch')
    const dispose = vi.spyOn(runtime, 'dispose')
    const runtimeFactory = vi.fn(async () => runtime)
    const themePreferenceController = settingsController()

    render(
      <App
        runtimeFactory={runtimeFactory}
        themePreferenceController={themePreferenceController}
      />,
    )

    await screen.findByRole('button', { name: 'Set 1 done' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(
      screen.getByRole('switch', { name: 'Confirm destructive actions' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Timer' }))

    expect(runtimeFactory).toHaveBeenCalledTimes(1)
    expect(dispose).not.toHaveBeenCalled()
    expect(runtime.getState()).toBe(active)

    fireEvent.click(
      screen.getByRole('button', { name: 'More workout actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Discard workout' }))

    expect(
      screen.queryByRole('heading', { name: 'Discard workout?' }),
    ).toBeNull()
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({ type: 'workoutDiscarded' }),
    )
  })

  it('applies the lower-risk policy to whole saved-session deletion', async () => {
    const runtime = runtimeWithState()
    const session = completedSession('saved-session')
    const savedSessionDeleter = vi.fn(async () => undefined)

    render(
      <App
        recordsLoader={async () => [session]}
        runtimeFactory={async () => runtime}
        savedSessionDeleter={savedSessionDeleter}
        savedSessionLoader={async () => session}
        themePreferenceController={settingsController({
          confirmLowRiskDestructiveActions: false,
        })}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(screen.getByLabelText('Recent'))
    fireEvent.click(await screen.findByRole('button', { name: /workout/ }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete session' }),
    )

    expect(
      screen.queryByRole('heading', { name: 'Delete saved session?' }),
    ).toBeNull()
    await waitFor(() =>
      expect(savedSessionDeleter).toHaveBeenCalledWith('saved-session'),
    )
  })

  it('routes Backup and Import without mutating the live workout, then quiesces it before successful Restore', async () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-session',
    })
    const runtime = runtimeWithState(active)
    const runtimeFactory = vi.fn(async () => runtime)
    const backup = vi.fn(async () => ({
      filename: 'backup.json',
      sessionCount: 1,
    }))
    const importBackup = vi.fn(async () => ({
      sessionsAdded: 1,
      duplicatesSkipped: 0,
      conflictsLeftUnchanged: 0,
      conflictSessionIds: [],
    }))
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await lifecycle?.beforeMutation?.()
        return { sessionCount: 1 } as const
      },
    )
    const reloadApplication = vi.fn()
    const dispose = vi.spyOn(runtime, 'dispose')

    render(
      <App
        backup={backup}
        importBackup={importBackup}
        reloadApplication={reloadApplication}
        restore={restore}
        runtimeFactory={runtimeFactory}
        themePreferenceController={settingsController({
          confirmLowRiskDestructiveActions: false,
        })}
      />,
    )

    await screen.findByRole('button', { name: 'Set 1 done' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))

    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    await waitFor(() => expect(backup).toHaveBeenCalledTimes(1))
    expect(runtimeFactory).toHaveBeenCalledTimes(1)
    expect(runtime.getState()).toBe(active)

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(importBackup).toHaveBeenCalledTimes(1))
    expect(runtimeFactory).toHaveBeenCalledTimes(1)
    expect(runtime.getState()).toBe(active)

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(reloadApplication).toHaveBeenCalledTimes(1)
  })

  it('drains an Import started by an earlier Settings surface before Restore replacement', async () => {
    const runtime = runtimeWithState()
    const importRelease = deferred()
    let installedSessionIds = new Set(['local-session'])
    const importBackup = vi.fn(async () => {
      await importRelease.promise
      installedSessionIds.add('imported-session')
      return {
        sessionsAdded: 1,
        duplicatesSkipped: 0,
        conflictsLeftUnchanged: 0,
        conflictSessionIds: [],
      }
    })
    let replacementStarted = false
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await lifecycle?.beforeMutation?.()
        replacementStarted = true
        installedSessionIds = new Set(['restored-session'])
        return { sessionCount: 1 } as const
      },
    )
    const reloadApplication = vi.fn()

    render(
      <App
        importBackup={importBackup}
        reloadApplication={reloadApplication}
        restore={restore}
        runtimeFactory={async () => runtime}
        themePreferenceController={settingsController()}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(importBackup).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Timer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))
    expect(replacementStarted).toBe(false)
    expect(reloadApplication).not.toHaveBeenCalled()

    importRelease.resolve()

    await waitFor(() => expect(replacementStarted).toBe(true))
    await waitFor(() => expect(reloadApplication).toHaveBeenCalledTimes(1))
    expect([...installedSessionIds]).toEqual(['restored-session'])
  })

  it('drains a saved-session delete started before Restore so it cannot delete restored history afterward', async () => {
    const runtime = runtimeWithState()
    const session = completedSession('restored-session')
    const deleteRelease = deferred()
    let installedSessionIds = new Set(['restored-session'])
    const savedSessionDeleter = vi.fn(async (sessionId: string) => {
      await deleteRelease.promise
      installedSessionIds.delete(sessionId)
    })
    let replacementStarted = false
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await lifecycle?.beforeMutation?.()
        replacementStarted = true
        installedSessionIds = new Set(['restored-session'])
        return { sessionCount: 1 } as const
      },
    )
    const reloadApplication = vi.fn()

    render(
      <App
        recordsLoader={async () => [session]}
        reloadApplication={reloadApplication}
        restore={restore}
        runtimeFactory={async () => runtime}
        savedSessionDeleter={savedSessionDeleter}
        savedSessionLoader={async () => session}
        themePreferenceController={settingsController({
          confirmLowRiskDestructiveActions: false,
        })}
      />,
    )

    await screen.findByRole('button', { name: 'Start workout' })
    fireEvent.click(screen.getByRole('button', { name: 'Records' }))
    fireEvent.click(screen.getByLabelText('Recent'))
    fireEvent.click(await screen.findByRole('button', { name: /workout/ }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete session' }),
    )
    await waitFor(() => expect(savedSessionDeleter).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))
    expect(replacementStarted).toBe(false)
    expect(reloadApplication).not.toHaveBeenCalled()

    deleteRelease.resolve()

    await waitFor(() => expect(replacementStarted).toBe(true))
    await waitFor(() => expect(reloadApplication).toHaveBeenCalledTimes(1))
    expect([...installedSessionIds]).toEqual(['restored-session'])
  })

  it('keeps Restore replacement behind runtime quiescence and locks Settings controls and primary navigation until reload', async () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-restore-race',
    })
    const runtime = runtimeWithState(active)
    const runtimeRelease = deferred()
    const replacementRelease = deferred()
    let replacementStarted = false
    const dispose = vi
      .spyOn(runtime, 'dispose')
      .mockImplementation(async () => runtimeRelease.promise)
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await lifecycle?.beforeMutation?.()
        replacementStarted = true
        await replacementRelease.promise
        return { sessionCount: 1 } as const
      },
    )
    const reloadApplication = vi.fn()

    render(
      <App
        reloadApplication={reloadApplication}
        restore={restore}
        runtimeFactory={async () => runtime}
        themePreferenceController={settingsController()}
      />,
    )

    await screen.findByRole('button', { name: 'Set 1 done' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    await waitFor(() => expect(dispose).toHaveBeenCalledTimes(1))
    expect(replacementStarted).toBe(false)
    expect(reloadApplication).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Minutes')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Timer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Records' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeDisabled()

    runtimeRelease.resolve()
    await waitFor(() => expect(replacementStarted).toBe(true))
    expect(reloadApplication).not.toHaveBeenCalled()

    replacementRelease.resolve()
    await waitFor(() => expect(reloadApplication).toHaveBeenCalledTimes(1))
  })

  it('does not quiesce or reset the active workout when Restore is cancelled before mutation', async () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-cancelled-restore',
    })
    const runtime = runtimeWithState(active)
    const dispose = vi.spyOn(runtime, 'dispose')
    const restore = vi.fn(async () => null)
    const reloadApplication = vi.fn()

    render(
      <App
        reloadApplication={reloadApplication}
        restore={restore}
        runtimeFactory={async () => runtime}
        themePreferenceController={settingsController()}
      />,
    )

    await screen.findByRole('button', { name: 'Set 1 done' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))

    expect(dispose).not.toHaveBeenCalled()
    expect(reloadApplication).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Restore' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Timer' }))
    expect(
      screen.getByRole('button', { name: 'Set 1 done' }),
    ).toBeInTheDocument()
    expect(runtime.getState()).toBe(active)
  })

  it('reloads into authoritative storage after a Restore failure that occurs after runtime quiescence', async () => {
    const active = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'active-failed-restore',
    })
    const runtime = runtimeWithState(active)
    const dispose = vi.spyOn(runtime, 'dispose')
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await lifecycle?.beforeMutation?.()
        throw new Error('restore failed after rollback')
      },
    )
    const reloadApplication = vi.fn()

    render(
      <App
        reloadApplication={reloadApplication}
        restore={restore}
        runtimeFactory={async () => runtime}
        themePreferenceController={settingsController()}
      />,
    )

    await screen.findByRole('button', { name: 'Set 1 done' })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    await waitFor(() => expect(reloadApplication).toHaveBeenCalledTimes(1))
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Minutes')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Timer' })).toBeDisabled()
  })
})
