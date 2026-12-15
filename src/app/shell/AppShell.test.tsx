import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppShell, type AppShellDestination } from './AppShell'

const themeController = {
  getPreference: () => 'light' as const,
  setPreference: vi.fn(),
}

describe('AppShell', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('resets document scrolling before changing the destination', () => {
    const scrollTo = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => undefined)
    const onNavigate = vi.fn()
    const onOpenSettings = vi.fn()

    render(
      <AppShell
        themeController={themeController}
        activeDestination="timer"
        onNavigate={onNavigate}
        onOpenSettings={onOpenSettings}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    fireEvent.click(screen.getByRole('button', { name: /^Records$/ }))

    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(onNavigate).toHaveBeenCalledWith('records')

    fireEvent.click(screen.getByRole('button', { name: /^Settings$/ }))

    expect(scrollTo).toHaveBeenCalledTimes(2)
    expect(onOpenSettings).toHaveBeenCalledTimes(1)
  })

  it('uses one navigation model for Timer, Records, and Settings', () => {
    const view = render(
      <AppShell
        themeController={themeController}
        activeDestination="timer"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    const navigation = screen.getByRole('navigation', {
      name: 'Primary navigation',
    })

    expect(
      within(navigation)
        .getAllByRole('button')
        .map(
          (button) =>
            button.getAttribute('aria-label') ?? button.textContent?.trim(),
        ),
    ).toEqual(['Timer', 'Records', 'Switch to dark theme', 'Settings'])
    expect(screen.getByRole('button', { name: /^Timer$/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(
      screen.getByRole('button', { name: /^Records$/ }),
    ).not.toHaveAttribute('aria-current')
    expect(
      screen.getByRole('button', { name: /^Settings$/ }),
    ).not.toHaveAttribute('aria-current')

    view.rerender(
      <AppShell
        themeController={themeController}
        activeDestination="records"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    expect(screen.getByRole('button', { name: /^Records$/ })).toHaveAttribute(
      'aria-current',
      'page',
    )

    view.rerender(
      <AppShell
        themeController={themeController}
        activeDestination="settings"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    expect(screen.getByRole('button', { name: /^Settings$/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('button', { name: /^Timer$/ })).not.toHaveAttribute(
      'aria-current',
    )
    expect(
      screen.getByRole('button', { name: /^Records$/ }),
    ).not.toHaveAttribute('aria-current')
  })

  it('locks all navigation entry points while application interaction is blocked', () => {
    render(
      <AppShell
        themeController={themeController}
        activeDestination="timer"
        interactionDisabled
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Current destination</div>
      </AppShell>,
    )

    expect(
      screen.getByRole('button', { name: 'Heracles, Timer' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Timer$/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Records$/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Settings$/ })).toBeDisabled()
  })

  it('renders a presentation-only active-workout status and returns to Timer when selected', () => {
    const onNavigate = vi.fn()
    render(
      <AppShell
        themeController={themeController}
        activeDestination="records"
        activeWorkoutStatus={{
          desktopText: 'Paused',
          mobileText: 'Paused',
          accessibleLabel: 'Workout paused · 01:00, return to Timer',
        }}
        onNavigate={onNavigate}
        onOpenSettings={vi.fn()}
      >
        <div>Records destination</div>
      </AppShell>,
    )

    const navigation = screen.getByRole('navigation', {
      name: 'Primary navigation',
    })
    const status = within(navigation).getByRole('button', {
      name: 'Workout paused · 01:00, return to Timer',
    })

    expect(status).toHaveTextContent('Paused')
    fireEvent.click(status)
    expect(onNavigate).toHaveBeenCalledWith('timer')
  })

  it('moves focus to Timer after using the active-workout return action', () => {
    function NavigationHarness() {
      const [destination, setDestination] =
        useState<AppShellDestination>('records')

      return (
        <AppShell
          themeController={themeController}
          activeDestination={destination}
          activeWorkoutStatus={{
            desktopText: 'Active 00:05',
            mobileText: 'Working',
            accessibleLabel: 'Workout active · 00:05, return to Timer',
          }}
          onNavigate={setDestination}
          onOpenSettings={() => setDestination('settings')}
        >
          <p>{destination}</p>
        </AppShell>
      )
    }

    render(<NavigationHarness />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Workout active · 00:05, return to Timer',
      }),
    )

    const timer = screen.getByRole('button', { name: /^Timer$/ })
    expect(timer).toHaveAttribute('aria-current', 'page')
    expect(timer).toHaveFocus()
  })

  it('leaves the live status to the Timer stage instead of repeating it in the header', () => {
    render(
      <AppShell
        themeController={themeController}
        activeDestination="timer"
        activeWorkoutStatus={{
          desktopText: 'Active 00:05',
          mobileText: 'Working',
          accessibleLabel: 'Workout active · 00:05, return to Timer',
        }}
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <div>Timer destination</div>
      </AppShell>,
    )

    expect(screen.queryByText('Active 00:05')).toBeNull()
    expect(
      screen.queryByRole('button', {
        name: 'Workout active · 00:05, return to Timer',
      }),
    ).toBeNull()
    expect(document.title).toBe('Active 00:05 · Heracles')
  })

  it('keeps focus on the primary navigation control when leaving Settings', () => {
    function NavigationHarness() {
      const [destination, setDestination] =
        useState<AppShellDestination>('records')

      return (
        <AppShell
          themeController={themeController}
          activeDestination={destination}
          onNavigate={setDestination}
          onOpenSettings={() => setDestination('settings')}
        >
          {destination === 'settings' ? (
            <p>Settings destination</p>
          ) : (
            <p>Records destination</p>
          )}
        </AppShell>
      )
    }

    render(<NavigationHarness />)

    const settings = screen.getByRole('button', {
      name: /^Settings$/,
    })
    const records = screen.getByRole('button', { name: 'Records' })
    fireEvent.click(settings)
    expect(screen.getByText('Settings destination')).toBeInTheDocument()

    records.focus()
    fireEvent.click(records)
    expect(records).toHaveFocus()
  })

  it('keeps the skip link, primary navigation, and main content landmarks available', () => {
    render(
      <AppShell
        themeController={themeController}
        activeDestination="timer"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <h1>Timer</h1>
      </AppShell>,
    )

    expect(
      screen.getByRole('link', { name: 'Skip to content' }),
    ).toHaveAttribute('href', '#main')
    expect(
      screen.getByRole('navigation', { name: 'Primary navigation' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })
})
