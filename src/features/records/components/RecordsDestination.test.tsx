import { fireEvent, render, screen } from '@testing-library/react'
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
          restIntervalMs: 20_000,
        },
        {
          id: `${id}-set-2`,
          setNumber: 2,
          completedAtMs: startedAtMs + 40_000,
          activeElapsedAtCompletionMs: 40_000,
          restTargetMs: 30_000,
          restIntervalMs: 10_000,
        },
      ],
    },
  }
}

describe('RecordsDestination', () => {
  it('renders completed sessions newest-first with the required summary fields', async () => {
    const older = completedSession('older', 1_000, 61_000)
    const newest = completedSession('newest', 100_000, 190_000)

    render(
      <RecordsDestination
        formatDateTime={(timestamp) => `date-${timestamp}`}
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
      'date-100000 01:30 workout · 2 sets 00:30 rest interval',
    )
    expect(rows[1]).toHaveAccessibleName(
      'date-1000 01:00 workout · 2 sets 00:30 rest interval',
    )
  })

  it('shows an explicit empty history state', async () => {
    render(
      <RecordsDestination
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

  it('switches the Records representation to the rolling Calendar surface', async () => {
    render(
      <RecordsDestination
        loadSessions={async () => []}
        onOpenSession={() => undefined}
      />,
    )

    await screen.findByText('No completed sessions yet.')
    fireEvent.click(screen.getByLabelText('Calendar'))

    expect(
      screen.getByRole('heading', { name: 'Activity' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('grid', { name: 'Workout activity, rolling 12 months' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('No completed sessions yet.')).toBeNull()

    fireEvent.click(screen.getByLabelText('List'))
    expect(screen.getByText('No completed sessions yet.')).toBeInTheDocument()
  })

  it('opens the saved-session surface contract with the stable session id', async () => {
    const onOpenSession = vi.fn()
    const session = completedSession('session-detail', 1_000, 61_000)

    render(
      <RecordsDestination
        formatDateTime={() => 'Sep 4 · 12:00'}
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

  it('exposes load failure and retries the same Records read path', async () => {
    const loadSessions = vi
      .fn()
      .mockRejectedValueOnce(new Error('fixture failure'))
      .mockResolvedValueOnce([])

    render(
      <RecordsDestination
        loadSessions={loadSessions}
        onOpenSession={() => undefined}
      />,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load completed sessions.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByText('No completed sessions yet.'),
    ).toBeInTheDocument()
    expect(loadSessions).toHaveBeenCalledTimes(2)
  })
})
