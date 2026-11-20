import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { RecordsDestination } from './RecordsDestination'

function completedSession(
  id: string,
  startedAtMs: number,
  finishedAtMs: number,
) {
  return {
    status: 'completed' as const,
    finishedAtMs,
    session: {
      id,
      startedAtMs,
      accumulatedPauseMs: 0,
      liveEventFloorAtMs: finishedAtMs,
      sets: [
        {
          id: `${id}-set-1`,
          setNumber: 1,
          completedAtMs: startedAtMs + 10_000,
          activeElapsedAtCompletionMs: 10_000,
          restTargetMs: 30_000,
          postSetIntervalMs: 20_000,
        },
        {
          id: `${id}-set-2`,
          setNumber: 2,
          completedAtMs: startedAtMs + 40_000,
          activeElapsedAtCompletionMs: 40_000,
          restTargetMs: 30_000,
          postSetIntervalMs: 10_000,
        },
      ],
    },
  }
}

describe('RecordsDestination', () => {
  it('defaults fresh Records to approved Recent view with Calendar second', async () => {
    render(
      <RecordsDestination
        loadSessions={async () => []}
        onOpenSession={() => undefined}
      />,
    )

    expect(
      await screen.findByText('No completed sessions yet.'),
    ).toBeInTheDocument()
    const options = screen.getAllByRole('radio')
    expect(options.map((option) => option.getAttribute('value'))).toEqual([
      'list',
      'calendar',
    ])
    expect(screen.getByLabelText('Recent')).toBeChecked()
    expect(screen.getByLabelText('Calendar')).not.toBeChecked()
  })

  it('keeps List chronological and newest-first when selected', async () => {
    const older = completedSession('older', 1_000, 61_000)
    const newest = completedSession('newest', 100_000, 190_000)

    render(
      <RecordsDestination
        formatDateTime={(timestamp) => `date-${timestamp}`}
        initialRepresentation="list"
        loadSessions={async () => [older, newest]}
        onOpenSession={() => undefined}
      />,
    )

    expect(
      await screen.findByRole('heading', { name: 'Records' }),
    ).toBeInTheDocument()
    const rows = await screen.findAllByRole('button', { name: /date-/ })

    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName('date-100000 01:30 workout · 2 sets')
    expect(rows[1]).toHaveAccessibleName('date-1000 01:00 workout · 2 sets')
  })

  it('shows an explicit empty history state in List', async () => {
    render(
      <RecordsDestination
        initialRepresentation="list"
        loadSessions={async () => []}
        onOpenSession={() => undefined}
      />,
    )

    expect(
      await screen.findByText('No completed sessions yet.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Saved workouts will appear here/),
    ).toBeInTheDocument()
  })

  it('routes the approved empty-history action back to Timer', async () => {
    const onStartWorkout = vi.fn()
    render(
      <RecordsDestination
        loadSessions={async () => []}
        onOpenSession={() => undefined}
        onStartWorkout={onStartWorkout}
      />,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: /Start a workout/ }),
    )
    expect(onStartWorkout).toHaveBeenCalledOnce()
  })

  it('switches Calendar to List and back without replacing the Records header', async () => {
    render(
      <RecordsDestination
        loadSessions={async () => []}
        onOpenSession={() => undefined}
      />,
    )

    const heading = await screen.findByRole('heading', { name: 'Records' })
    const switcher = screen.getByRole('group', {
      name: 'Records representation',
    })
    expect(screen.getByRole('heading', { name: 'Records' })).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Recent'))
    expect(screen.getByText('No completed sessions yet.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Records' })).toBe(heading)
    expect(screen.getByRole('group', { name: 'Records representation' })).toBe(
      switcher,
    )

    fireEvent.click(screen.getByLabelText('Calendar'))
    expect(screen.getByRole('heading', { name: 'Records' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Records' })).toBe(heading)
    expect(screen.getByRole('group', { name: 'Records representation' })).toBe(
      switcher,
    )
  })

  it('restores List focus to the stable originating session row', async () => {
    const older = completedSession('older-focus', 1_000, 61_000)
    const newer = completedSession('newer-focus', 100_000, 190_000)

    render(
      <RecordsDestination
        formatDateTime={(timestamp) => `date-${timestamp}`}
        initialRepresentation="list"
        loadSessions={async () => [older, newer]}
        onOpenSession={() => undefined}
        restoreFocusSessionId="older-focus"
      />,
    )

    const rows = await screen.findAllByRole('button', { name: /date-/ })
    await waitFor(() => expect(rows[1]).toHaveFocus())
    expect(rows[0]).not.toHaveFocus()
  })

  it('opens List session detail with List context', async () => {
    const onOpenSession = vi.fn()
    const session = completedSession('session-detail', 1_000, 61_000)

    render(
      <RecordsDestination
        formatDateTime={() => 'Sep 4 · 12:00'}
        initialRepresentation="list"
        loadSessions={async () => [session]}
        onOpenSession={onOpenSession}
      />,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: /Sep 4 · 12:00/ }),
    )

    expect(onOpenSession).toHaveBeenCalledWith('session-detail', {
      representation: 'list',
    })
  })

  it('keeps Calendar selected through a load failure and retry', async () => {
    const loadSessions = vi
      .fn()
      .mockRejectedValueOnce(new Error('fixture failure'))
      .mockResolvedValueOnce([])

    render(
      <RecordsDestination
        initialRepresentation="calendar"
        loadSessions={loadSessions}
        onOpenSession={() => undefined}
      />,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load completed sessions.',
    )
    expect(screen.getByLabelText('Calendar')).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading' }))

    expect(
      await screen.findByText('No completed sessions yet.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Calendar')).toBeChecked()
    expect(loadSessions).toHaveBeenCalledTimes(2)
  })
})
