import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { CompletedWorkoutState } from '../../workout'
import { CalendarHeatmapSurface } from './CalendarHeatmapSurface'

const MINUTE_MS = 60_000

function localTimestamp(
  year: number,
  monthIndex: number,
  day: number,
  hour = 12,
  minute = 0,
) {
  return new Date(year, monthIndex, day, hour, minute).getTime()
}

function completedSession({
  id,
  startedAtMs,
  workoutDurationMs,
}: {
  id: string
  startedAtMs: number
  workoutDurationMs: number
}): CompletedWorkoutState {
  const finishedAtMs = startedAtMs + workoutDurationMs

  return {
    status: 'completed',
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

function renderCalendar(
  sessions: readonly CompletedWorkoutState[] = [],
  onOpenSession = vi.fn(),
) {
  return render(
    <CalendarHeatmapSurface
      formatDate={(dateKey) => dateKey}
      formatDateTime={(timestamp) => `time-${timestamp}`}
      onOpenSession={onOpenSession}
      referenceTimestampMs={localTimestamp(2026, 8, 4)}
      sessions={sessions}
    />,
  )
}

describe('CalendarHeatmapSurface', () => {
  it('maps rolling dates to the correct Sunday-first week cells', () => {
    renderCalendar()

    const firstDay = screen.getByRole('button', {
      name: /2025-09-05.*activity level 0 of 4/i,
    })
    const firstCell = firstDay.closest('[role="gridcell"]')
    const firstSunday = screen.getByRole('button', {
      name: /2025-09-07.*activity level 0 of 4/i,
    })
    const sundayCell = firstSunday.closest('[role="gridcell"]')
    const lastDay = screen.getByRole('button', {
      name: /2026-09-04.*activity level 0 of 4/i,
    })
    const lastCell = lastDay.closest('[role="gridcell"]')

    expect(firstCell).toHaveAttribute('aria-colindex', '1')
    expect(firstDay.closest('[role="row"]')).toHaveAttribute(
      'aria-rowindex',
      '6',
    )
    expect(sundayCell).toHaveAttribute('aria-colindex', '2')
    expect(firstSunday.closest('[role="row"]')).toHaveAttribute(
      'aria-rowindex',
      '1',
    )
    expect(lastCell).toHaveAttribute('aria-colindex', '53')
    expect(lastDay.closest('[role="row"]')).toHaveAttribute(
      'aria-rowindex',
      '6',
    )
    expect(screen.getAllByRole('row')).toHaveLength(7)
  })

  it('selects a day and exposes only that day completed sessions newest-first', () => {
    const onOpenSession = vi.fn()
    const morning = completedSession({
      id: 'morning',
      startedAtMs: localTimestamp(2026, 8, 3, 7),
      workoutDurationMs: 25 * MINUTE_MS,
    })
    const evening = completedSession({
      id: 'evening',
      startedAtMs: localTimestamp(2026, 8, 3, 18),
      workoutDurationMs: 35 * MINUTE_MS,
    })
    const otherDay = completedSession({
      id: 'other-day',
      startedAtMs: localTimestamp(2026, 8, 2, 12),
      workoutDurationMs: 20 * MINUTE_MS,
    })

    renderCalendar([morning, otherDay, evening], onOpenSession)
    fireEvent.click(
      screen.getByRole('button', {
        name: /2026-09-03.*01:00:00 workout.*activity level 3 of 4/i,
      }),
    )

    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    expect(within(selectedDay).getByRole('heading')).toHaveTextContent(
      '2026-09-03',
    )
    const rows = within(selectedDay).getAllByRole('button', {
      name: /workout/i,
    })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName(
      `time-${evening.session.startedAtMs} 35:00 workout · 0 sets 00:00 rest interval`,
    )
    expect(rows[1]).toHaveAccessibleName(
      `time-${morning.session.startedAtMs} 25:00 workout · 0 sets 00:00 rest interval`,
    )

    const newestRow = rows[0]
    if (newestRow === undefined) {
      throw new Error('Expected the selected day to render its newest session.')
    }
    fireEvent.click(newestRow)
    expect(onOpenSession).toHaveBeenCalledWith('evening', '2026-09-03')
    expect(within(selectedDay).queryByText(/other-day/i)).toBeNull()
  })

  it('restores focus to the originating selected-day session without losing date context', async () => {
    const onOpenSession = vi.fn()
    const session = completedSession({
      id: 'calendar-focus',
      startedAtMs: localTimestamp(2026, 8, 3, 18),
      workoutDurationMs: 35 * MINUTE_MS,
    })

    render(
      <CalendarHeatmapSurface
        formatDate={(dateKey) => dateKey}
        formatDateTime={(timestamp) => `time-${timestamp}`}
        initialSelectedDateKey="2026-09-03"
        onOpenSession={onOpenSession}
        referenceTimestampMs={localTimestamp(2026, 8, 4)}
        restoreFocusSessionId="calendar-focus"
        sessions={[session]}
      />,
    )

    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    expect(within(selectedDay).getByRole('heading')).toHaveTextContent(
      '2026-09-03',
    )
    const row = within(selectedDay).getByRole('button', { name: /workout/i })
    await waitFor(() => expect(row).toHaveFocus())

    fireEvent.click(row)
    expect(onOpenSession).toHaveBeenCalledWith('calendar-focus', '2026-09-03')
  })

  it('gives mobile users an explicit large-target date path backed by the same activity day data', () => {
    const session = completedSession({
      id: 'mobile-date',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 45 * MINUTE_MS,
    })
    const originalInnerWidth = window.innerWidth

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 390,
    })

    try {
      renderCalendar([session])

      const dateSelector = screen.getByLabelText('Select calendar date')
      expect(dateSelector).toHaveAttribute('min', '2025-09-05')
      expect(dateSelector).toHaveAttribute('max', '2026-09-04')
      expect(dateSelector).toHaveValue('2026-09-04')

      fireEvent.change(dateSelector, { target: { value: '2026-09-03' } })

      const selectedDay = screen.getByRole('region', { name: 'Selected day' })
      expect(within(selectedDay).getByRole('heading')).toHaveTextContent(
        '2026-09-03',
      )
      expect(
        within(selectedDay).getByRole('button', {
          name: /45:00 workout · 0 sets 00:00 rest interval/i,
        }),
      ).toBeInTheDocument()
      expect(
        within(selectedDay).queryByText('Activity level 2 of 4'),
      ).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Today' }))

      expect(dateSelector).toHaveValue('2026-09-04')
      expect(dateSelector).toHaveFocus()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
      })
    }
  })

  it('supports roving arrow-key focus and keyboard day selection', () => {
    renderCalendar()

    const today = screen.getByRole('button', { name: /2026-09-04/i })
    const previousDay = screen.getByRole('button', { name: /2026-09-03/i })

    today.focus()
    expect(today).toHaveFocus()
    expect(today).toHaveAttribute('aria-pressed', 'true')

    fireEvent.keyDown(today, { key: 'ArrowLeft' })
    expect(previousDay).toHaveFocus()
    expect(previousDay).toHaveAttribute('tabindex', '0')
    expect(today).toHaveAttribute('aria-pressed', 'true')

    fireEvent.keyDown(previousDay, { key: 'Enter' })
    expect(previousDay).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('heading', { name: '2026-09-03' }),
    ).toBeInTheDocument()
  })

  it('exposes date, duration, level, fixed-scale text, and selected-day value without relying on cell color alone', () => {
    const session = completedSession({
      id: 'activity',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 45 * MINUTE_MS,
    })

    renderCalendar([session])

    expect(
      screen.getByRole('button', {
        name: /2026-09-03.*45:00 workout.*activity level 2 of 4/i,
      }),
    ).toBeInTheDocument()

    const legend = screen.getByRole('list', { name: 'Activity levels' })
    expect(within(legend).getByText('No activity')).toBeInTheDocument()
    expect(within(legend).getByText('Under 40 min')).toBeInTheDocument()
    expect(within(legend).getByText('40–59 min')).toBeInTheDocument()
    expect(within(legend).getByText('60–79 min')).toBeInTheDocument()
    expect(within(legend).getByText('80+ min')).toBeInTheDocument()

    const activityDay = screen.getByRole('button', { name: /2026-09-03/i })
    fireEvent.click(activityDay)
    expect(activityDay).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps visible Calendar copy focused on the heatmap, selected date, and sessions', () => {
    const session = completedSession({
      id: 'copy-reduction',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 45 * MINUTE_MS,
    })

    renderCalendar([session])

    expect(screen.queryByText(/Rolling 12 months/i)).toBeNull()

    fireEvent.click(
      screen.getByRole('button', {
        name: /2026-09-03.*45:00 workout.*activity level 2 of 4/i,
      }),
    )

    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    expect(within(selectedDay).getByRole('heading')).toHaveTextContent(
      '2026-09-03',
    )
    expect(within(selectedDay).queryByText('Activity level 2 of 4')).toBeNull()
    expect(within(selectedDay).queryByText('1 session')).toBeNull()
    expect(
      screen.getByRole('button', {
        name: /2026-09-03.*45:00 workout.*activity level 2 of 4/i,
      }),
    ).toBeInTheDocument()
  })

  it('keeps a zero-session selected day explicit rather than hiding the detail region', () => {
    renderCalendar()

    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    expect(within(selectedDay).getByRole('heading')).toHaveTextContent(
      '2026-09-04',
    )
    expect(
      within(selectedDay).getByText('No completed sessions on this day.'),
    ).toBeInTheDocument()
  })
})
