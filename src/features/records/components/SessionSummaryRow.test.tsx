import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { SessionSummaryRow } from './SessionSummaryRow'

const sessionRow = {
  id: 'session-42',
  startedAtMs: 1_000,
  workoutDurationMs: 90_000,
  setCount: 1,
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
      name: 'Sep 4 · 12:00 01:30 workout · 1 set',
    })

    expect(row).toBeInTheDocument()
    fireEvent.click(row)
    expect(onOpen).toHaveBeenCalledOnce()
    expect(onOpen).toHaveBeenCalledWith('session-42')
    expect(screen.queryByText(/rest interval/i)).toBeNull()
  })

  it('pluralizes set metadata and forwards focus ownership to the consumer', () => {
    const ref = createRef<HTMLButtonElement>()

    render(
      <SessionSummaryRow
        formatDateTime={() => 'Sep 4 · 12:00'}
        onOpen={() => undefined}
        ref={ref}
        row={{ ...sessionRow, setCount: 2 }}
      />,
    )

    expect(screen.getByRole('button')).toHaveAccessibleName(
      'Sep 4 · 12:00 01:30 workout · 2 sets',
    )
    ref.current?.focus()
    expect(ref.current).toHaveFocus()
  })
})
