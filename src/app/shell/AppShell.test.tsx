import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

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
})
