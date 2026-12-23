import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { SessionSummaryRow } from './SessionSummaryRow'

const sessionRow = {
  id: 'session-42',
  startedAtMs: 1_000,
  workoutDurationMs: 90_000,
  completedAtMs: [40_000],
} as const

describe('SessionSummaryRow', () => {
  it('renders the shared session summary and opens the stable session id', () => {
    const onOpen = vi.fn()

    render(
      <SessionSummaryRow
        formatDateTime={() => 'Sep 4 · 12:00'}
        onOpen={onOpen}
        row={sessionRow}
      />,
    )

    const row = screen.getByRole('button', {
      name: /^Sep 4 · 12:00, .+, 1 set, 1:30 workout$/,
    })

    expect(row).toBeInTheDocument()
    fireEvent.click(row)
    expect(onOpen).toHaveBeenCalledOnce()
    expect(onOpen).toHaveBeenCalledWith('session-42')
    expect(screen.queryByText(/rest interval/i)).toBeNull()
  })

  it('draws one stroke per set, and none for an empty session', () => {
    const props = {
      formatDateTime: () => 'Sep 4',
      onOpen: () => undefined,
    }
    const { container, rerender } = render(
      <SessionSummaryRow
        {...props}
        row={{ ...sessionRow, completedAtMs: [20_000, 50_000, 80_000] }}
      />,
    )
    expect(container.querySelectorAll('[data-stroke]')).toHaveLength(3)

    rerender(
      <SessionSummaryRow
        {...props}
        row={{ ...sessionRow, completedAtMs: [] }}
      />,
    )
    expect(container.querySelector('[data-set-tally]')).toBeNull()
    expect(screen.getByRole('button')).toHaveTextContent('No sets, 1:30')
  })

  it('pluralizes set metadata and forwards focus ownership to the consumer', () => {
    const ref = createRef<HTMLButtonElement>()

    render(
      <SessionSummaryRow
        formatDateTime={() => 'Sep 4 · 12:00'}
        onOpen={() => undefined}
        ref={ref}
        row={{ ...sessionRow, completedAtMs: [20_000, 80_000] }}
      />,
    )

    expect(screen.getByRole('button')).toHaveAccessibleName(
      /, 2 sets, 1:30 workout$/,
    )
    ref.current?.focus()
    expect(ref.current).toHaveFocus()
  })
})
