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
  it('renders a fixed six-week Monday-first month matching V10 geometry', () => {
    renderCalendar()
    expect(
      screen.getByRole('heading', { name: 'September 2026' }),
    ).toBeInTheDocument()
    const grid = screen.getByRole('grid', { name: 'September 2026' })
    expect(within(grid).getAllByRole('row')).toHaveLength(6)
    expect(within(grid).getAllByRole('gridcell')).toHaveLength(42)
    const first = within(grid).getByRole('button', { name: /2026-08-31/ })
    expect(first.closest('[role="gridcell"]')).toHaveAttribute(
      'aria-colindex',
      '1',
    )
    expect(
      within(grid).getByRole('button', { name: /2026-09-04/ }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('moves between months without resizing the grid and prevents navigating into the future', () => {
    renderCalendar()
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('grid', { name: 'August 2026' })).toHaveAttribute(
      'data-calendar',
    )
    expect(within(screen.getByRole('grid')).getAllByRole('row')).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(
      screen.getByRole('grid', { name: 'September 2026' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
  })

  it('selects the correct day and opens its newest saved session first', () => {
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
    const other = completedSession({
      id: 'other',
      startedAtMs: localTimestamp(2026, 8, 2, 12),
      workoutDurationMs: 20 * MINUTE_MS,
    })
    renderCalendar([morning, other, evening], onOpenSession)
    fireEvent.click(
      screen.getByRole('button', {
        name: /2026-09-03.*2 sessions.*1:00:00 workout/i,
      }),
    )
    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    expect(within(selectedDay).getByRole('heading')).toHaveTextContent(
      'Thursday, September 3',
    )
    const rows = within(selectedDay).getAllByRole('button', { name: /workout/ })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName(
      new RegExp(
        `^time-${evening.session.startedAtMs}, .+, No sets, 35:00 workout$`,
      ),
    )
    expect(rows[1]).toHaveAccessibleName(
      new RegExp(
        `^time-${morning.session.startedAtMs}, .+, No sets, 25:00 workout$`,
      ),
    )
    const firstRow = rows[0]
    if (!firstRow) throw new Error('Expected at least one session row')
    fireEvent.click(firstRow)
    expect(onOpenSession).toHaveBeenCalledWith('evening', '2026-09-03')
  })

  it('restores the selected-day row focus and selected date after returning', async () => {
    const session = completedSession({
      id: 'calendar-focus',
      startedAtMs: localTimestamp(2026, 8, 3, 18),
      workoutDurationMs: 35 * MINUTE_MS,
    })
    render(
      <CalendarHeatmapSurface
        formatDate={(key) => key}
        initialSelectedDateKey="2026-09-03"
        onOpenSession={() => undefined}
        referenceTimestampMs={localTimestamp(2026, 8, 4)}
        restoreFocusSessionId="calendar-focus"
        sessions={[session]}
      />,
    )
    const selected = screen.getByRole('region', { name: 'Selected day' })
    expect(within(selected).getByRole('heading')).toHaveTextContent(
      'Thursday, September 3',
    )
    await waitFor(() =>
      expect(
        within(selected).getByRole('button', { name: /workout/ }),
      ).toHaveFocus(),
    )
  })

  it('supports mobile date selection with the same six-week grid as desktop', () => {
    const session = completedSession({
      id: 'mobile-date',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 45 * MINUTE_MS,
    })
    renderCalendar([session])
    expect(screen.queryByLabelText('Select calendar date')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /2026-09-03/ }))
    const region = screen.getByRole('region', { name: 'Selected day' })
    expect(
      within(region).getByRole('button', { name: /45:00 workout/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'View 1 session' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('button', { name: /2026-09-04/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('makes the selected-day session list keyboard scrollable when populated', () => {
    const session = completedSession({
      id: 'selected-day-scroll',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 45 * MINUTE_MS,
    })
    renderCalendar([session])
    fireEvent.click(screen.getByRole('button', { name: /2026-09-03/ }))

    const list = screen.getByRole('list', {
      name: 'Saved sessions on selected day',
    })
    expect(list).toHaveAttribute('tabindex', '0')
    list.focus()
    expect(list).toHaveFocus()
  })

  it('keeps focus when selecting a day from an adjacent month', async () => {
    renderCalendar()
    const previousMonthDay = screen.getByRole('button', { name: /2026-08-31/ })
    fireEvent.click(previousMonthDay)

    const selected = screen.getByRole('button', { name: /2026-08-31/ })
    await waitFor(() => expect(selected).toHaveFocus())
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('grid', { name: 'August 2026' }),
    ).toBeInTheDocument()
  })

  it('moves keyboard focus across a month boundary after the new grid commits', async () => {
    renderCalendar()
    const firstOfMonth = screen.getByRole('button', { name: /2026-09-01/ })
    firstOfMonth.focus()
    fireEvent.keyDown(firstOfMonth, { key: 'ArrowLeft' })

    const previousMonthDay = screen.getByRole('button', { name: /2026-08-31/ })
    await waitFor(() => expect(previousMonthDay).toHaveFocus())
    expect(
      screen.getByRole('grid', { name: 'August 2026' }),
    ).toBeInTheDocument()
  })

  it('takes the selected-day action to the actual session list', () => {
    const session = completedSession({
      id: 'selected-day-action',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 30 * MINUTE_MS,
    })
    renderCalendar([session])
    fireEvent.click(screen.getByRole('button', { name: /2026-09-03/ }))
    const selectedDay = screen.getByRole('region', { name: 'Selected day' })
    const scrollIntoView = vi.fn()
    selectedDay.scrollIntoView = scrollIntoView

    fireEvent.click(screen.getByRole('button', { name: 'View 1 session' }))
    expect(selectedDay).toHaveFocus()
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  })

  it('supports roving keyboard navigation without activating a date until Enter', async () => {
    renderCalendar()
    const today = screen.getByRole('button', { name: /2026-09-04/ })
    const yesterday = screen.getByRole('button', { name: /2026-09-03/ })
    today.focus()
    fireEvent.keyDown(today, { key: 'ArrowLeft' })
    await waitFor(() => expect(yesterday).toHaveFocus())
    expect(today).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(yesterday, { key: 'Enter' })
    expect(yesterday).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('region', { name: 'Selected day' }),
    ).toHaveTextContent('Thursday, September 3')
  })

  it('exposes session count and workout duration independently of activity dots', () => {
    const session = completedSession({
      id: 'activity',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 45 * MINUTE_MS,
    })
    renderCalendar([session])
    const button = screen.getByRole('button', { name: /2026-09-03/ })
    expect(button).toHaveAccessibleName(
      /1 session.*45:00 workout.*activity level 2 of 4/i,
    )
  })

  it('marks a day with one stroke per session, up to four', () => {
    const sessions = Array.from({ length: 7 }, (_, index) =>
      completedSession({
        id: `marks-${index}`,
        startedAtMs: localTimestamp(2026, 8, index < 2 ? 3 : 2, 8 + index),
        workoutDurationMs: 5 * MINUTE_MS,
      }),
    )
    renderCalendar(sessions)
    const marks = (day: RegExp) =>
      screen
        .getByRole('button', { name: day })
        .querySelectorAll('[data-activity-marker]')
    expect(marks(/2026-09-04/)).toHaveLength(0)
    expect(marks(/2026-09-03/)).toHaveLength(2)
    expect(marks(/2026-09-02/)).toHaveLength(4)
  })

  it('keeps zero-session selected days and their message visible', () => {
    renderCalendar()
    fireEvent.click(screen.getByRole('button', { name: /2026-09-02/ }))
    const selected = screen.getByRole('region', { name: 'Selected day' })
    expect(selected).toHaveTextContent('No saved sessions on this day.')
    expect(within(selected).queryByRole('button')).toBeNull()
  })
})
