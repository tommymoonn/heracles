import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'

import {
  calculateActiveDurationMs,
  type CompletedWorkoutState,
} from '../../workout'
import { formatDuration } from '../../../shared/lib/duration'
import {
  Button,
  IconButton,
  LucideIcon,
  Tip,
  TooltipGroup,
} from '../../../shared/ui'
import {
  buildCalendarActivityModel,
  getCalendarActivityLevel,
} from '../model/calendarActivity'
import { buildRecordsListItems } from '../model/recordsList'
import { SessionSummaryRow } from './SessionSummaryRow'

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
})
const monthFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
})
const selectedDayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
})
const shortFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})
function dayTooltip(
  dateLabel: string,
  sessionCount: number,
  workoutDurationMs: number,
) {
  if (sessionCount === 0) return `${dateLabel} · No sessions`
  return `${dateLabel} · ${sessionCount} ${sessionCount === 1 ? 'session' : 'sessions'}, ${formatDuration(workoutDurationMs)}`
}

const sessionFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
})
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateFromKey(key: string) {
  const parts = key.split('-')
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12)
}

function monthKey(date: Date) {
  return date.getFullYear() * 12 + date.getMonth()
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
  formatDate = (key) => dateFormatter.format(dateFromKey(key)),
  formatDateTime = (timestamp) => sessionFormatter.format(timestamp),
  initialSelectedDateKey,
  restoreFocusSessionId,
}: CalendarHeatmapSurfaceProps) {
  const model = useMemo(
    () => buildCalendarActivityModel(sessions, referenceTimestampMs),
    [sessions, referenceTimestampMs],
  )
  const referenceKey = model.endDateKey
  const initialKey =
    initialSelectedDateKey && initialSelectedDateKey <= referenceKey
      ? initialSelectedDateKey
      : referenceKey
  const [selectedDateKey, setSelectedDateKey] = useState(initialKey)
  const [focusedDateKey, setFocusedDateKey] = useState(initialKey)
  const [displayMonth, setDisplayMonth] = useState(
    () =>
      dateFromKey(initialKey).getMonth() +
      12 * dateFromKey(initialKey).getFullYear(),
  )
  const dayRefs = useRef(new Map<string, HTMLButtonElement>())
  const pendingFocusDateKeyRef = useRef<string | null>(null)
  const selectedRowRefs = useRef(new Map<string, HTMLButtonElement>())
  const selectedDayRef = useRef<HTMLElement>(null)
  const focusRestoredRef = useRef(false)

  const dayByKey = useMemo(() => {
    const days = new Map(model.days.map((day) => [day.dateKey, day]))
    // The activity model is a rolling year. Older saved sessions must still be
    // reachable when browsing their month, without changing that data contract.
    const older = new Map<string, CompletedWorkoutState[]>()
    for (const session of sessions) {
      const key = dateKey(new Date(session.session.startedAtMs))
      if (days.has(key)) continue
      const group = older.get(key)
      if (group) group.push(session)
      else older.set(key, [session])
    }
    for (const [key, daySessions] of older) {
      const totalWorkoutDurationMs = daySessions.reduce(
        (total, session) =>
          total +
          calculateActiveDurationMs(session.session, session.finishedAtMs),
        0,
      )
      days.set(key, {
        dateKey: key,
        sessions: daySessions,
        totalWorkoutDurationMs,
        level: getCalendarActivityLevel(totalWorkoutDurationMs),
      })
    }
    return days
  }, [model.days, sessions])

  const monthStart = new Date(
    Math.floor(displayMonth / 12),
    displayMonth % 12,
    1,
    12,
  )
  const mondayOffset = (monthStart.getDay() + 6) % 7
  const cells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth(),
      1 + index - mondayOffset,
      12,
    )
    const key = dateKey(date)
    const day = dayByKey.get(key)
    return {
      date,
      key,
      day,
      inMonth: monthKey(date) === displayMonth,
      isFuture: key > referenceKey,
    }
  })
  const selectedDay = dayByKey.get(selectedDateKey)
  const selectedRows = buildRecordsListItems(selectedDay?.sessions ?? [])

  useEffect(() => {
    if (focusRestoredRef.current || restoreFocusSessionId === undefined) return
    const row = selectedRowRefs.current.get(restoreFocusSessionId)
    if (!row) return
    row.focus()
    focusRestoredRef.current = true
  }, [restoreFocusSessionId, selectedDateKey])

  useLayoutEffect(() => {
    const pendingKey = pendingFocusDateKeyRef.current
    if (!pendingKey) return

    pendingFocusDateKeyRef.current = null
    dayRefs.current.get(pendingKey)?.focus()
  }, [displayMonth, focusedDateKey])

  const selectDate = (key: string) => {
    if (key > referenceKey) return
    const nextMonth = monthKey(dateFromKey(key))
    if (nextMonth !== displayMonth) pendingFocusDateKeyRef.current = key
    setSelectedDateKey(key)
    setFocusedDateKey(key)
    setDisplayMonth(nextMonth)
  }

  const moveFocus = (key: string, days: number) => {
    const date = dateFromKey(key)
    date.setDate(date.getDate() + days)
    const next = dateKey(date)
    if (next > referenceKey) return
    pendingFocusDateKeyRef.current = next
    setFocusedDateKey(next)
    setDisplayMonth(monthKey(date))
  }

  function handleDayKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    key: string,
  ) {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }
    const offset = offsets[event.key]
    if (offset !== undefined) {
      event.preventDefault()
      moveFocus(key, offset)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectDate(key)
    }
  }

  const showSelectedSessions = () => {
    selectedDayRef.current?.focus({ preventScroll: true })
    selectedDayRef.current?.scrollIntoView({ block: 'nearest' })
  }

  const changeMonth = (offset: number) =>
    setDisplayMonth((current) =>
      Math.min(current + offset, monthKey(dateFromKey(referenceKey))),
    )

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(250px,1fr)] overflow-hidden rounded-control border border-line bg-surface wide-down:grid-cols-[minmax(0,1.8fr)_minmax(220px,1fr)] tablet-down:grid-cols-1 forced-colors:border-[CanvasText]">
      <section
        aria-label="Calendar activity"
        className="min-w-0 px-6 pt-[23px] pb-5 tablet-down:px-5 mobile-down:px-3 mobile-down:pt-4"
      >
        <div className="flex items-center justify-between gap-3 pb-[18px] mobile-down:pb-2.5">
          <h2 className="text-xl font-semibold tracking-[-0.02em] mobile-down:text-lg">
            {monthFormatter.format(monthStart)}
          </h2>
          <div className="flex items-center gap-[5px]">
            <Button
              onClick={() => {
                const needsRender =
                  focusedDateKey !== referenceKey ||
                  displayMonth !== monthKey(dateFromKey(referenceKey))
                if (needsRender) pendingFocusDateKeyRef.current = referenceKey
                selectDate(referenceKey)
                if (!needsRender) dayRefs.current.get(referenceKey)?.focus()
              }}
              size="small"
              variant="quiet"
            >
              Today
            </Button>
            <TooltipGroup>
              <IconButton
                label="Previous month"
                onClick={() => changeMonth(-1)}
              >
                <LucideIcon name="chevron-left" size={17} />
              </IconButton>
              <IconButton
                disabled={displayMonth >= monthKey(dateFromKey(referenceKey))}
                label="Next month"
                onClick={() => changeMonth(1)}
              >
                <LucideIcon name="chevron-right" size={17} />
              </IconButton>
            </TooltipGroup>
          </div>
        </div>
        <div
          aria-live="polite"
          className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line py-2 text-[13px] mobile-down:min-h-[46px] mobile-down:py-[7px]"
        >
          <span className="min-w-0 flex-1">
            <strong className="font-semibold mobile-down:block">
              {shortFormatter.format(dateFromKey(selectedDateKey))}
            </strong>
            <span className="ml-2 text-muted mobile-down:ml-0 mobile-down:text-xs">
              {selectedRows.length
                ? `${selectedRows.length} saved ${selectedRows.length === 1 ? 'session' : 'sessions'}`
                : 'No saved sessions'}
            </span>
          </span>
          {selectedRows.length > 0 ? (
            <Button onClick={showSelectedSessions} size="small" variant="quiet">
              View {selectedRows.length}{' '}
              {selectedRows.length === 1 ? 'session' : 'sessions'}
              <LucideIcon name="arrow-right" size={15} />
            </Button>
          ) : null}
        </div>
        <div
          aria-hidden="true"
          className="grid grid-cols-7 border-b border-line pb-1.5"
        >
          {weekdays.map((weekday) => (
            <span
              className="text-center text-xs font-semibold leading-[30px] text-muted"
              key={weekday}
            >
              {weekday}
            </span>
          ))}
        </div>
        <div
          aria-label={monthFormatter.format(monthStart)}
          className="grid grid-cols-7 gap-1"
          role="grid"
          data-calendar
        >
          <TooltipGroup>
            {Array.from({ length: 6 }, (_, week) => (
              <div className="contents" key={week} role="row">
                {cells
                  .slice(week * 7, (week + 1) * 7)
                  .map(({ date, key, day, inMonth, isFuture }, weekday) => (
                    <div
                      aria-colindex={weekday + 1}
                      aria-selected={selectedDateKey === key}
                      className="min-w-0"
                      key={key}
                      role="gridcell"
                    >
                      <Tip
                        disabled={isFuture}
                        label={dayTooltip(
                          shortFormatter.format(date),
                          day?.sessions.length ?? 0,
                          day?.totalWorkoutDurationMs ?? 0,
                        )}
                      >
                        <button
                          aria-label={`${formatDate(key)}, ${day?.sessions.length ?? 0} ${(day?.sessions.length ?? 0) === 1 ? 'session' : 'sessions'}, ${formatDuration(day?.totalWorkoutDurationMs ?? 0)} workout, activity level ${day?.level ?? 0} of 4${selectedDateKey === key ? ', selected' : ''}`}
                          aria-pressed={selectedDateKey === key}
                          className={`press flex h-14 w-full flex-col items-center justify-center gap-[5px] rounded-control border border-transparent text-sm tabular-nums mobile-down:h-12 compact-down:h-11 compact-down:text-[13px] ${selectedDateKey === key ? 'font-bold shadow-[inset_0_0_0_2px_var(--text)] forced-colors:border-[CanvasText]' : ''} ${day?.level ? '' : 'hover:bg-raised'} ${inMonth ? '' : 'font-normal'} ${key === referenceKey ? 'underline decoration-2 underline-offset-[5px]' : ''} ${isFuture ? 'cursor-not-allowed opacity-30' : ''} focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2`}
                          data-calendar-day
                          data-outside-month={inMonth ? undefined : ''}
                          data-activity-level={day?.level ?? 0}
                          disabled={isFuture}
                          onClick={() => selectDate(key)}
                          onFocus={() => setFocusedDateKey(key)}
                          onKeyDown={(event) => handleDayKeyDown(event, key)}
                          ref={(node) => {
                            if (node) dayRefs.current.set(key, node)
                            else dayRefs.current.delete(key)
                          }}
                          tabIndex={focusedDateKey === key ? 0 : -1}
                          type="button"
                        >
                          <span>{date.getDate()}</span>
                          {day?.sessions.length ? (
                            <span
                              aria-hidden="true"
                              data-activity-marker
                              className="size-[5px] rounded-full bg-current opacity-70 forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText] forced-colors:opacity-100"
                            />
                          ) : (
                            <span aria-hidden="true" className="size-[5px]" />
                          )}
                        </button>
                      </Tip>
                    </div>
                  ))}
              </div>
            ))}
          </TooltipGroup>
        </div>
        <div
          aria-hidden="true"
          className="mt-4 flex items-center justify-end gap-1.5 text-xs text-muted forced-colors:hidden"
        >
          Less
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              className="size-3 rounded-[2px] border border-line"
              data-activity-level={level}
              data-calendar-swatch
              key={level}
            />
          ))}
          More
        </div>
      </section>
      <section
        aria-label="Selected day"
        className="flex min-w-0 flex-col overflow-hidden border-l border-line px-5 py-[25px] min-[821px]:[contain:size] tablet-down:h-[260px] tablet-down:border-t tablet-down:border-l-0 mobile-down:px-4 mobile-down:py-5"
        id="selected-day-results"
        ref={selectedDayRef}
        tabIndex={-1}
      >
        <span className="text-overline uppercase text-subtle">
          Selected day
        </span>
        <h2 className="mt-2 text-section">
          {selectedDayFormatter.format(dateFromKey(selectedDateKey))}
        </h2>
        <p className="mt-2 mb-[14px] text-[13px] text-muted">
          {selectedRows.length
            ? `${selectedRows.length} saved ${selectedRows.length === 1 ? 'session' : 'sessions'}`
            : 'No saved sessions on this day.'}
        </p>
        <ol
          aria-label="Saved sessions on selected day"
          className="min-h-0 flex-1 list-none overflow-y-auto p-0 overscroll-contain focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px]"
          tabIndex={selectedRows.length > 0 ? 0 : undefined}
        >
          {selectedRows.map((row) => (
            <li key={row.id}>
              <SessionSummaryRow
                compact
                formatDateTime={formatDateTime}
                onOpen={(sessionId) =>
                  onOpenSession(sessionId, selectedDateKey)
                }
                ref={(node) => {
                  if (node) selectedRowRefs.current.set(row.id, node)
                  else selectedRowRefs.current.delete(row.id)
                }}
                row={row}
              />
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
