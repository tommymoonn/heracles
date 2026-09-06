import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import { formatDuration } from '../../../shared/lib/duration'
import { Button } from '../../../shared/ui'
import type { CompletedWorkoutState } from '../../workout'
import {
  buildCalendarActivityModel,
  type CalendarActivityDay,
  type CalendarActivityLevel,
} from '../model/calendarActivity'
import { buildRecordsListItems } from '../model/recordsList'

import './CalendarHeatmapSurface.css'

const defaultDayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
})

const defaultMonthFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
})

const mobileCalendarBreakpointPx = 600

const defaultSessionFormatter = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
})

const activityLegend: readonly Readonly<{
  level: CalendarActivityLevel
  label: string
}>[] = [
  { level: 0, label: 'No activity' },
  { level: 1, label: 'Under 40 min' },
  { level: 2, label: '40–59 min' },
  { level: 3, label: '60–79 min' },
  { level: 4, label: '80+ min' },
]

function parseDateKey(dateKey: string) {
  const [yearPart, monthPart, dayPart] = dateKey.split('-')
  const year = Number(yearPart)
  const month = Number(monthPart)
  const day = Number(dayPart)

  return { year, month, day }
}

function dateFromKey(dateKey: string) {
  const { year, month, day } = parseDateKey(dateKey)
  return new Date(year, month - 1, day, 12)
}

function weekdayFromKey(dateKey: string) {
  const { year, month, day } = parseDateKey(dateKey)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

function defaultFormatDate(dateKey: string) {
  return defaultDayFormatter.format(dateFromKey(dateKey))
}

function defaultFormatSessionDateTime(timestamp: number) {
  return defaultSessionFormatter.format(new Date(timestamp))
}

function activityLabel(day: CalendarActivityDay, formattedDate: string) {
  return `${formattedDate}, ${formatDuration(day.totalWorkoutDurationMs)} workout, activity level ${day.level} of 4`
}

function requireCalendarDay(
  day: CalendarActivityDay | undefined,
): CalendarActivityDay {
  if (day === undefined) {
    throw new Error('Calendar activity model must contain at least one day')
  }
  return day
}

export type CalendarHeatmapSurfaceProps = Readonly<{
  sessions: readonly CompletedWorkoutState[]
  referenceTimestampMs: number
  onOpenSession: (sessionId: string, selectedDateKey: string) => void
  formatDate?: (dateKey: string) => string
  formatDateTime?: (timestamp: number) => string
  initialSelectedDateKey?: string
  restoreFocusSessionId?: string
}>

export function CalendarHeatmapSurface({
  sessions,
  referenceTimestampMs,
  onOpenSession,
  formatDate = defaultFormatDate,
  formatDateTime = defaultFormatSessionDateTime,
  initialSelectedDateKey,
  restoreFocusSessionId,
}: CalendarHeatmapSurfaceProps) {
  const model = useMemo(
    () => buildCalendarActivityModel(sessions, referenceTimestampMs),
    [referenceTimestampMs, sessions],
  )
  const dayByKey = useMemo(
    () => new Map(model.days.map((day) => [day.dateKey, day])),
    [model.days],
  )
  const initialDateKey =
    initialSelectedDateKey && dayByKey.has(initialSelectedDateKey)
      ? initialSelectedDateKey
      : model.endDateKey
  const [selectedDateKeyState, setSelectedDateKey] = useState(initialDateKey)
  const [focusedDateKeyState, setFocusedDateKey] = useState(initialDateKey)
  const dayButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const mobileDateInputRef = useRef<HTMLInputElement>(null)
  const sessionButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const focusRestoredRef = useRef(false)
  const selectedDateKey = dayByKey.has(selectedDateKeyState)
    ? selectedDateKeyState
    : model.endDateKey
  const focusedDateKey = dayByKey.has(focusedDateKeyState)
    ? focusedDateKeyState
    : selectedDateKey

  const selectedDay = requireCalendarDay(
    dayByKey.get(selectedDateKey) ?? model.days.at(-1),
  )
  const selectedRows = buildRecordsListItems(selectedDay.sessions)
  const firstWeekday = weekdayFromKey(model.startDateKey)
  const weekCount = Math.ceil((firstWeekday + model.days.length) / 7)

  const monthMarkers = useMemo(() => {
    const markers: Array<Readonly<{ label: string; column: number }>> = []
    let previousMonth = -1

    model.days.forEach((day, index) => {
      const date = dateFromKey(day.dateKey)
      const month = date.getMonth()
      if (month === previousMonth) return

      previousMonth = month
      markers.push({
        label: defaultMonthFormatter.format(date),
        column: Math.floor((firstWeekday + index) / 7) + 1,
      })
    })

    return markers
  }, [firstWeekday, model.days])

  useEffect(() => {
    if (
      restoreFocusSessionId === undefined ||
      focusRestoredRef.current ||
      selectedDay.dateKey !== selectedDateKey
    ) {
      return
    }

    let active = true
    queueMicrotask(() => {
      if (!active || focusRestoredRef.current) return

      const target =
        sessionButtonRefs.current.get(restoreFocusSessionId) ??
        dayButtonRefs.current.get(selectedDateKey)
      target?.focus()
      focusRestoredRef.current = true
    })

    return () => {
      active = false
    }
  }, [restoreFocusSessionId, selectedDateKey, selectedDay.dateKey])

  function moveFocus(fromDateKey: string, offset: number) {
    const index = model.days.findIndex((day) => day.dateKey === fromDateKey)
    if (index < 0) return

    const target = model.days[index + offset]
    if (!target) return

    setFocusedDateKey(target.dateKey)
    dayButtonRefs.current.get(target.dateKey)?.focus()
  }

  function handleDayKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    dateKey: string,
  ) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      moveFocus(dateKey, -1)
      return
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      moveFocus(dateKey, 1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveFocus(dateKey, -7)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveFocus(dateKey, 7)
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setSelectedDateKey(dateKey)
    }
  }

  function selectDate(dateKey: string) {
    if (!dayByKey.has(dateKey)) return

    setSelectedDateKey(dateKey)
    setFocusedDateKey(dateKey)
  }

  function selectToday() {
    selectDate(model.endDateKey)

    if (window.innerWidth <= mobileCalendarBreakpointPx) {
      mobileDateInputRef.current?.focus()
      return
    }

    dayButtonRefs.current.get(model.endDateKey)?.focus()
  }

  return (
    <div className="calendar-surface">
      <section
        aria-labelledby="calendar-activity-title"
        className="calendar-surface__activity"
      >
        <header className="calendar-surface__activity-header">
          <div>
            <h2 id="calendar-activity-title">Activity</h2>
            <p>
              Rolling 12 months · workout duration ·{' '}
              {formatDate(model.startDateKey)}
              {' – '}
              {formatDate(model.endDateKey)}
            </p>
          </div>
          <Button onClick={selectToday}>Today</Button>
        </header>

        <div className="calendar-heatmap__frame">
          <div
            aria-hidden="true"
            className="calendar-heatmap__months"
            style={{
              gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))`,
            }}
          >
            {monthMarkers.map((marker, index) => (
              <span
                key={`${marker.label}-${marker.column}-${index}`}
                style={{ gridColumn: marker.column }}
              >
                {marker.label}
              </span>
            ))}
          </div>

          <div
            aria-colcount={weekCount}
            aria-label="Workout activity, rolling 12 months"
            aria-rowcount={7}
            className="calendar-heatmap__grid"
            role="grid"
            style={{
              gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))`,
            }}
          >
            {model.days.map((day, index) => {
              const row = weekdayFromKey(day.dateKey) + 1
              const column = Math.floor((firstWeekday + index) / 7) + 1
              const formattedDate = formatDate(day.dateKey)
              const selected = selectedDateKey === day.dateKey

              return (
                <div
                  aria-colindex={column}
                  aria-rowindex={row}
                  aria-selected={selected}
                  className="calendar-heatmap__cell"
                  key={day.dateKey}
                  role="gridcell"
                  style={{ gridColumn: column, gridRow: row }}
                >
                  <button
                    aria-label={activityLabel(day, formattedDate)}
                    aria-pressed={selected}
                    className="calendar-heatmap__day"
                    data-activity-level={day.level}
                    onClick={() => selectDate(day.dateKey)}
                    onFocus={() => setFocusedDateKey(day.dateKey)}
                    onKeyDown={(event) => handleDayKeyDown(event, day.dateKey)}
                    ref={(node) => {
                      if (node) {
                        dayButtonRefs.current.set(day.dateKey, node)
                      } else {
                        dayButtonRefs.current.delete(day.dateKey)
                      }
                    }}
                    tabIndex={focusedDateKey === day.dateKey ? 0 : -1}
                    type="button"
                  />
                </div>
              )
            })}
          </div>
        </div>

        <label className="calendar-mobile-day-picker">
          <span>Select date</span>
          <input
            aria-label="Select calendar date"
            max={model.endDateKey}
            min={model.startDateKey}
            onChange={(event) => selectDate(event.currentTarget.value)}
            ref={mobileDateInputRef}
            type="date"
            value={selectedDateKey}
          />
        </label>

        <ul aria-label="Activity levels" className="calendar-heatmap__legend">
          {activityLegend.map((item) => (
            <li key={item.level}>
              <span
                aria-hidden="true"
                className="calendar-heatmap__legend-swatch"
                data-activity-level={item.level}
              />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Selected day" className="calendar-selected-day">
        <p className="calendar-selected-day__eyebrow">Selected day</p>
        <h2>{formatDate(selectedDay.dateKey)}</h2>
        <div className="calendar-selected-day__summary">
          <strong>
            {formatDuration(selectedDay.totalWorkoutDurationMs)} workout
          </strong>
          <span>Activity level {selectedDay.level} of 4</span>
          <span>
            {selectedRows.length}{' '}
            {selectedRows.length === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        {selectedRows.length === 0 ? (
          <p className="calendar-selected-day__empty">
            No completed sessions on this day.
          </p>
        ) : (
          <ol className="calendar-selected-day__sessions">
            {selectedRows.map((row) => (
              <li key={row.id}>
                <button
                  className="calendar-selected-day__session"
                  onClick={() => onOpenSession(row.id, selectedDay.dateKey)}
                  ref={(node) => {
                    if (node) {
                      sessionButtonRefs.current.set(row.id, node)
                    } else {
                      sessionButtonRefs.current.delete(row.id)
                    }
                  }}
                  type="button"
                >
                  <span className="calendar-selected-day__session-primary">
                    <time dateTime={new Date(row.startedAtMs).toISOString()}>
                      {formatDateTime(row.startedAtMs)}
                    </time>
                    <span>
                      {formatDuration(row.workoutDurationMs)} workout ·{' '}
                      {row.setCount} {row.setCount === 1 ? 'set' : 'sets'}
                    </span>
                  </span>
                  <span className="calendar-selected-day__session-rest">
                    {formatDuration(row.totalRestIntervalMs)} rest interval
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
