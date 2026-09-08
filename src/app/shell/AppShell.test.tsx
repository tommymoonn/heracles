import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
} from '../../features/workout/model/workoutState'
import { WorkoutRuntime } from '../../features/workout/runtime/workoutRuntime'
import { AppShell } from './AppShell'

describe('AppShell', () => {
  it('returns ordinary content scrolling to the start before persistent chrome changes the destination', () => {
    const onNavigate = vi.fn()
    const onOpenSettings = vi.fn()

    render(
      <AppShell
        activeDestination="timer"
        onNavigate={onNavigate}
        onOpenSettings={onOpenSettings}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    const content = screen.getByRole('main')
    content.scrollTop = 320

    fireEvent.click(screen.getByRole('button', { name: 'Records' }))

    expect(content.scrollTop).toBe(0)
    expect(onNavigate).toHaveBeenCalledWith('records')

    content.scrollTop = 240
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))

    expect(content.scrollTop).toBe(0)
    expect(onOpenSettings).toHaveBeenCalledTimes(1)
  })

  it('keeps primary navigation limited to Timer and Records and exposes the current destination', () => {
    const view = render(
      <AppShell
        activeDestination="timer"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    const primaryNavigation = screen.getByRole('navigation', {
      name: 'Primary',
    })
    const primaryButtons = screen
      .getAllByRole('button')
      .filter((button) => primaryNavigation.contains(button))

    expect(primaryButtons.map((button) => button.textContent)).toEqual([
      'Timer',
      'Records',
    ])
    expect(screen.getByRole('button', { name: 'Timer' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('button', { name: 'Records' })).not.toHaveAttribute(
      'aria-current',
    )
    expect(
      primaryNavigation.contains(
        screen.getByRole('button', { name: 'Settings' }),
      ),
    ).toBe(false)

    view.rerender(
      <AppShell
        activeDestination="records"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    expect(screen.getByRole('button', { name: 'Records' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('locks primary and secondary shell navigation together while interaction is blocked', () => {
    render(
      <AppShell
        activeDestination="timer"
        interactionDisabled
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    expect(screen.getByRole('button', { name: 'Timer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Records' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeDisabled()
  })

  it('exposes the desktop navigation hierarchy and an informational active-workout return action', () => {
    const onNavigate = vi.fn()
    const paused = transitionWorkout(
      transitionWorkout(initialWorkoutState, {
        type: 'workoutStarted',
        sessionId: 'shell-session',
        atMs: 1_000,
      }),
      { type: 'workoutPaused', atMs: 61_000 },
    )
    const runtime = new WorkoutRuntime({
      getState: () => paused,
      dispatch: vi.fn(async () => paused),
      dispose: vi.fn(async () => undefined),
    })

    render(
      <AppShell
        activeDestination="records"
        activeWorkout={{ runtime, now: () => 120_000 }}
        onNavigate={onNavigate}
        onOpenSettings={vi.fn()}
      >
        <div>Records destination</div>
      </AppShell>,
    )

    const applicationNavigation = screen.getByRole('complementary', {
      name: 'Application',
    })
    const primaryNavigation = within(applicationNavigation).getByRole(
      'navigation',
      { name: 'Primary' },
    )

    expect(
      within(primaryNavigation)
        .getAllByRole('button')
        .map((button) => button.textContent?.trim()),
    ).toEqual(['Timer', 'Records'])
    expect(
      within(primaryNavigation).queryByRole('button', { name: 'Settings' }),
    ).toBeNull()
    expect(
      within(applicationNavigation).getByRole('button', { name: 'Settings' }),
    ).toBeInTheDocument()

    const activeWorkout = within(applicationNavigation).getByRole('button', {
      name: 'Workout paused · 01:00, return to Timer',
    })
    expect(activeWorkout).toHaveTextContent('Workout paused · 01:00')
    expect(
      within(activeWorkout).queryByRole('button', { name: /pause|resume/i }),
    ).toBeNull()

    fireEvent.click(activeWorkout)
    expect(onNavigate).toHaveBeenCalledWith('timer')
  })
})
