import { useEffect, useMemo, useRef, useState } from 'react'

import { Button, LucideIcon, SegmentedControl } from '../../../shared/ui'
import type { RecordsSessionLoader } from '../recordsData'
import { buildRecordsListItems } from '../model/recordsList'
import { CalendarHeatmapSurface } from './CalendarHeatmapSurface'
import { SessionSummaryRow } from './SessionSummaryRow'

export type RecordsRepresentation = 'list' | 'calendar'
export type RecordsOpenSessionContext =
  | Readonly<{ representation: 'list' }>
  | Readonly<{ representation: 'calendar'; selectedDateKey: string }>

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'error' }>
  | Readonly<{
      status: 'loaded'
      sessions: Awaited<ReturnType<RecordsSessionLoader>>
    }>

const representationOptions = [
  { value: 'list', label: 'Recent' },
  { value: 'calendar', label: 'Calendar' },
] as const

const defaultCalendarReferenceTimestampMs = Date.now()

const rowDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})
const groupMonth = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
})

/** "9h 40m" / "48m": a month's total at a glance. */
function formatTotal(durationMs: number) {
  const minutes = Math.round(durationMs / 60_000)
  const hours = Math.floor(minutes / 60)
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

export type RecordsDestinationProps = Readonly<{
  loadSessions: RecordsSessionLoader
  /** Changes whenever stored sessions changed elsewhere; reloads the list. */
  revision?: number
  onOpenSession: (sessionId: string, context: RecordsOpenSessionContext) => void
  onStartWorkout?: () => void
  formatDateTime?: (timestamp: number) => string
  restoreFocusSessionId?: string
  initialRepresentation?: RecordsRepresentation
  initialCalendarDateKey?: string
  calendarReferenceTimestampMs?: number
}>

export function RecordsDestination({
  loadSessions,
  revision = 0,
  onOpenSession,
  onStartWorkout,
  formatDateTime = (timestamp) => rowDate.format(timestamp),
  restoreFocusSessionId,
  initialRepresentation = 'list',
  initialCalendarDateKey,
  calendarReferenceTimestampMs = defaultCalendarReferenceTimestampMs,
}: RecordsDestinationProps) {
  const [representation, setRepresentation] = useState<RecordsRepresentation>(
    initialRepresentation,
  )
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const titleRef = useRef<HTMLHeadingElement>(null)
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const focusRestoredRef = useRef(false)

  useEffect(() => {
    let active = true
    void loadSessions().then(
      (sessions) => {
        if (active) setLoadState({ status: 'loaded', sessions })
      },
      () => {
        if (active) setLoadState({ status: 'error' })
      },
    )
    return () => {
      active = false
    }
  }, [loadAttempt, loadSessions, revision])

  const rows = useMemo(
    () =>
      loadState.status === 'loaded'
        ? buildRecordsListItems(loadState.sessions)
        : [],
    [loadState],
  )
  const groups = useMemo(() => {
    const grouped = new Map<string, typeof rows>()
    for (const row of rows) {
      const month = groupMonth.format(row.startedAtMs)
      const items = grouped.get(month)
      if (items) items.push(row)
      else grouped.set(month, [row])
    }
    return [...grouped.entries()]
  }, [rows])

  useEffect(() => {
    if (
      restoreFocusSessionId === undefined ||
      focusRestoredRef.current ||
      representation !== 'list' ||
      loadState.status !== 'loaded'
    )
      return
    ;(rowRefs.current.get(restoreFocusSessionId) ?? titleRef.current)?.focus()
    focusRestoredRef.current = true
  }, [loadState.status, representation, restoreFocusSessionId])

  const retry = () => {
    setLoadState({ status: 'loading' })
    setLoadAttempt((attempt) => attempt + 1)
  }

  return (
    <section aria-labelledby="records-title" className="min-w-0">
      <header className="mb-[22px] flex min-h-[66px] items-start justify-between gap-[18px] mobile-down:mb-[13px] mobile-down:min-h-[52px] mobile-down:flex-wrap mobile-down:gap-3">
        <div>
          <h1
            className="text-page mobile-down:text-page-mobile"
            id="records-title"
            ref={titleRef}
            tabIndex={-1}
          >
            Records
          </h1>
          <p className="mt-2 text-sm leading-normal text-muted mobile-down:mt-[5px] mobile-down:text-[13px]">
            Saved sessions on this device.
          </p>
        </div>
        <div className="mobile-down:w-full mobile-down:[&_fieldset]:grid mobile-down:[&_fieldset]:w-full mobile-down:[&_fieldset]:grid-cols-2">
          <SegmentedControl
            label="Records representation"
            name="records-representation"
            onChange={setRepresentation}
            options={representationOptions}
            value={representation}
          />
        </div>
      </header>
      <section aria-label="Records content" className="min-w-0">
        {loadState.status === 'loading' ? (
          <div role="status">
            {/* Same geometry as the loaded list so nothing moves when the
                sessions arrive. */}
            <p className="sr-only">Loading local records…</p>
            <div className="mb-2 flex h-[15px] items-center px-1">
              <div className="h-2.5 w-28 rounded-[2px] bg-raised" />
            </div>
            <div className="overflow-hidden rounded-control border border-line bg-surface forced-colors:border-[CanvasText]">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  aria-hidden="true"
                  className="grid min-h-[76px] grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-6 border-b border-line px-5 last:border-b-0 mobile-down:gap-3 mobile-down:px-4"
                  key={index}
                >
                  <div className="space-y-2.5">
                    <div className="h-3 w-[38%] rounded-[2px] bg-raised" />
                    <div className="h-3 w-[26%] rounded-[2px] bg-raised" />
                  </div>
                  <div className="w-14 space-y-2.5">
                    <div className="h-3 rounded-[2px] bg-raised" />
                    <div className="ml-auto h-3 w-9 rounded-[2px] bg-raised" />
                  </div>
                  <div />
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {loadState.status === 'error' ? (
          <div
            className="rounded-control border border-line bg-surface px-6 py-12 forced-colors:border-[CanvasText]"
            role="alert"
          >
            <span className="text-overline uppercase text-danger">
              Records unavailable
            </span>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em]">
              Records could not be loaded
            </h2>
            <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-muted">
              Unable to load completed sessions. Your saved data has not been
              changed.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={retry} variant="primary">
                Retry loading
              </Button>
              {onStartWorkout ? (
                <Button onClick={onStartWorkout}>Open Timer</Button>
              ) : null}
            </div>
          </div>
        ) : null}
        {loadState.status === 'loaded' && rows.length === 0 ? (
          <div className="rounded-control border border-line bg-surface px-6 py-[50px] forced-colors:border-[CanvasText]">
            <h2 className="text-xl font-semibold tracking-[-0.02em]">
              No completed sessions yet.
            </h2>
            <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-muted">
              Saved workouts will appear here in chronological order. Sessions
              stay on this device.
            </p>
            {onStartWorkout ? (
              <Button
                className="mt-5"
                onClick={onStartWorkout}
                variant="primary"
              >
                Start a workout <LucideIcon name="arrow-right" size={16} />
              </Button>
            ) : null}
          </div>
        ) : null}
        {loadState.status === 'loaded' &&
        rows.length > 0 &&
        representation === 'calendar' ? (
          <CalendarHeatmapSurface
            formatDateTime={formatDateTime}
            onOpenSession={(sessionId, selectedDateKey) =>
              onOpenSession(sessionId, {
                representation: 'calendar',
                selectedDateKey,
              })
            }
            referenceTimestampMs={calendarReferenceTimestampMs}
            sessions={loadState.sessions}
            {...(initialCalendarDateKey !== undefined
              ? { initialSelectedDateKey: initialCalendarDateKey }
              : {})}
            {...(restoreFocusSessionId !== undefined
              ? { restoreFocusSessionId }
              : {})}
          />
        ) : null}
        {loadState.status === 'loaded' &&
        rows.length > 0 &&
        representation === 'list' ? (
          <section
            aria-label="Completed sessions"
            className="grid grid-cols-1 gap-8"
          >
            {groups.map(([month, monthRows]) => (
              <div key={month}>
                <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
                  <h2 className="text-overline text-muted uppercase">
                    {month}
                  </h2>
                  <span className="text-xs text-subtle tabular-nums">
                    {monthRows.length}{' '}
                    {monthRows.length === 1 ? 'session' : 'sessions'} ·{' '}
                    {formatTotal(
                      monthRows.reduce(
                        (total, row) => total + row.workoutDurationMs,
                        0,
                      ),
                    )}
                  </span>
                </div>
                <ol
                  aria-label={month}
                  className="m-0 list-none overflow-hidden rounded-control border border-line bg-surface p-0 forced-colors:border-[CanvasText] [&_li:last-child>button]:border-b-0"
                >
                  {monthRows.map((row) => (
                    <li key={row.id}>
                      <SessionSummaryRow
                        formatDateTime={formatDateTime}
                        onOpen={(sessionId) =>
                          onOpenSession(sessionId, { representation: 'list' })
                        }
                        ref={(node) => {
                          if (node) rowRefs.current.set(row.id, node)
                          else rowRefs.current.delete(row.id)
                        }}
                        row={row}
                      />
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        ) : null}
      </section>
    </section>
  )
}
