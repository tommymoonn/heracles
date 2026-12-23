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

    expect(await screen.findByText('No sessions yet.')).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toEqual([
      screen.getByRole('radio', { name: 'Recent' }),
      screen.getByRole('radio', { name: 'Calendar' }),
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
    expect(rows[0]).toHaveAccessibleName(
      /^date-100000, .+, 2 sets, 1:30 workout$/,
    )
    expect(rows[1]).toHaveAccessibleName(
      /^date-1000, .+, 2 sets, 1:00 workout$/,
    )
  })

  it('groups sessions by month, with a total and the year once it is past', async () => {
    const at = (year: number, month: number, day: number) =>
      new Date(year, month, day, 12).getTime()
    const session = (id: string, startedAtMs: number, minutes: number) =>
      completedSession(id, startedAtMs, startedAtMs + minutes * 60_000)

    render(
      <RecordsDestination
        calendarReferenceTimestampMs={at(2026, 0, 15)}
        loadSessions={async () => [
          session('a', at(2026, 0, 14), 50),
          session('b', at(2026, 0, 12), 25),
          session('c', at(2025, 11, 30), 40),
        ]}
        onOpenSession={() => undefined}
      />,
    )

    expect(
      await screen.findByRole('heading', { name: 'January 2026' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2 sessions, 1h 15m')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'December 2025' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 session in 2025, 40m')).toBeInTheDocument()
  })

  it('shows an explicit empty history state in List', async () => {
    render(
      <RecordsDestination
        initialRepresentation="list"
        loadSessions={async () => []}
        onOpenSession={() => undefined}
      />,
    )

    expect(await screen.findByText('No sessions yet.')).toBeInTheDocument()
    expect(
      screen.getByText(/Saved workouts keep theirs here/),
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

  it('switches between Calendar and Recent while keeping navigation available', async () => {
    render(
      <RecordsDestination
        loadSessions={async () => []}
        onOpenSession={() => undefined}
      />,
    )

    await screen.findByRole('heading', { name: 'Records' })
    expect(
      screen.getByRole('group', { name: 'Records representation' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Recent'))
    expect(screen.getByText('No sessions yet.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Recent' })).toBeChecked()

    fireEvent.click(screen.getByLabelText('Calendar'))
    expect(screen.getByRole('heading', { name: 'Records' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Calendar' })).toBeChecked()
    expect(
      screen.getByRole('group', { name: 'Records representation' }),
    ).toBeInTheDocument()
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

    expect(await screen.findByText('No sessions yet.')).toBeInTheDocument()
    expect(screen.getByLabelText('Calendar')).toBeChecked()
    expect(loadSessions).toHaveBeenCalledTimes(2)
  })
})
