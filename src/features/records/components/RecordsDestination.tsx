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

export type RecordsDestinationProps = Readonly<{
  loadSessions: RecordsSessionLoader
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
  }, [loadAttempt, loadSessions])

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
          <div
            aria-busy="true"
            aria-live="polite"
            className="overflow-hidden rounded-control border border-line bg-surface forced-colors:border-[CanvasText]"
            role="status"
          >
            <p className="px-[22px] pt-[18px] pb-2 text-[13px] text-muted">
              Loading local records…
            </p>
            <div className="border-b border-line bg-raised px-[22px] py-[15px] text-overline uppercase text-muted">
              Sessions
            </div>
            {Array.from({ length: 5 }, (_, index) => (
              <div
                aria-hidden="true"
                className="grid min-h-[82px] grid-cols-[minmax(0,1fr)_140px_100px_22px] items-center gap-[14px] border-b border-line px-[22px] last:border-b-0 mobile-down:min-h-[78px] mobile-down:grid-cols-[minmax(0,1fr)_66px_50px_14px] mobile-down:gap-[7px] mobile-down:px-3"
                key={index}
              >
                <div className="space-y-3">
                  <div className="h-3 w-[55%] rounded-[2px] bg-raised" />
                  <div className="h-3 w-[38%] rounded-[2px] bg-raised" />
                </div>
                <div className="h-3 w-[72%] rounded-[2px] bg-raised" />
                <div className="h-3 w-[60%] rounded-[2px] bg-raised" />
              </div>
            ))}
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
            className="overflow-hidden rounded-control border border-line bg-surface forced-colors:border-[CanvasText]"
          >
            <div
              aria-hidden="true"
              className="grid grid-cols-[minmax(0,1fr)_140px_100px_22px] gap-[14px] border-b border-line px-[22px] py-[13px] text-xs font-semibold text-muted mobile-down:hidden"
            >
              <span>Session</span>
              <span>Duration</span>
              <span>Sets</span>
              <span />
            </div>
            {groups.map(([month, monthRows], groupIndex) => (
              <div
                className="last:[&_li:last-child>button]:border-b-0"
                key={month}
              >
                <h2
                  className={`border-t border-line bg-raised px-[22px] py-[15px] text-overline uppercase text-muted mobile-down:px-[14px] mobile-down:py-[13px] ${groupIndex === 0 ? 'border-t-0' : ''}`}
                >
                  {month}
                </h2>
                <ol aria-label={month} className="m-0 list-none p-0">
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
