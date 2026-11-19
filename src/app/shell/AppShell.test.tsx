import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppShell, type AppShellDestination } from './AppShell'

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
    ).toEqual(['Timer', 'Records', 'Settings'])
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

  it('uses the official Lucide gear and centers the Settings control in the desktop header', () => {
    render(
      <AppShell
        activeDestination="timer"
        onNavigate={vi.fn()}
        onOpenSettings={vi.fn()}
      >
        <p>Timer</p>
      </AppShell>,
    )

    const settings = screen.getByRole('button', { name: 'Settings' })
    expect(settings).toHaveClass('self-center')
    const icon = settings.querySelector('svg[data-lucide="settings"]')
    expect(icon).not.toBeNull()
    expect(icon).toHaveAttribute('viewBox', '0 0 24 24')
    expect(icon).toHaveAttribute('width', '18')
    expect(icon).toHaveAttribute('height', '18')
  })

  it('locks all navigation entry points while application interaction is blocked', () => {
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

  it('keeps the live status visible on Timer without turning it into a return action', () => {
    render(
      <AppShell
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

    expect(screen.getByText('Active 00:05')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'Workout active · 00:05, return to Timer',
      }),
    ).toBeNull()
  })

  it('restores focus to the Settings navigation control after returning from Settings', () => {
    function NavigationHarness() {
      const [destination, setDestination] =
        useState<AppShellDestination>('records')

      return (
        <AppShell
          activeDestination={destination}
          onNavigate={setDestination}
          onOpenSettings={() => setDestination('settings')}
        >
          {destination === 'settings' ? (
            <button onClick={() => setDestination('records')} type="button">
              Back
            </button>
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
    fireEvent.click(settings)
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(settings).toHaveFocus()
  })

  it('keeps the skip link, primary navigation, and main content landmarks available', () => {
    render(
      <AppShell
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
