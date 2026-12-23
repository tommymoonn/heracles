import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'

import { Button, LucideIcon, SegmentedControl } from '../../../shared/ui'
import type { RecordsSessionLoader } from '../recordsData'
import { buildRecordsListItems } from '../model/recordsList'
import { CalendarHeatmapSurface } from './CalendarHeatmapSurface'
import { MonthHeading } from './MonthHeading'
import { SessionSummaryRow } from './SessionSummaryRow'
import { SetTally } from '../../workout/components/SetTally'
import './records.css'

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
  /** Shown at once while the sessions are read again. */
  cachedSessions?: Awaited<ReturnType<RecordsSessionLoader>> | null
  /** Changes whenever stored sessions changed elsewhere; reloads the list. */
  revision?: number
  onOpenSession: (sessionId: string, context: RecordsOpenSessionContext) => void
  onStartWorkout?: () => void
  formatDateTime?: (timestamp: number) => string
  restoreFocusSessionId?: string
  /** Scroll position to return to, taken once. */
  restoreScrollRef?: RefObject<number | null>
  initialRepresentation?: RecordsRepresentation
  initialCalendarDateKey?: string
  calendarReferenceTimestampMs?: number
}>

export function RecordsDestination({
  loadSessions,
  cachedSessions = null,
  revision = 0,
  onOpenSession,
  onStartWorkout,
  formatDateTime = (timestamp) => rowDate.format(timestamp),
  restoreFocusSessionId,
  restoreScrollRef,
  initialRepresentation = 'list',
  initialCalendarDateKey,
  calendarReferenceTimestampMs = defaultCalendarReferenceTimestampMs,
}: RecordsDestinationProps) {
  const [representation, setRepresentation] = useState<RecordsRepresentation>(
    initialRepresentation,
  )
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadState, setLoadState] = useState<LoadState>(() =>
    cachedSessions
      ? { status: 'loaded', sessions: cachedSessions }
      : { status: 'loading' },
  )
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

  // Before the page is painted, so it never shows from the wrong place.
  useLayoutEffect(() => {
    if (
      restoreFocusSessionId === undefined ||
      representation !== 'list' ||
      loadState.status !== 'loaded'
    )
      return
    const row = rowRefs.current.get(restoreFocusSessionId)
    if (!focusRestoredRef.current) {
      ;(row ?? titleRef.current)?.focus()
      focusRestoredRef.current = true
    } else if (!row && document.activeElement === document.body) {
      // The session was gone from storage, and its row took the focus along.
      titleRef.current?.focus()
    }
  }, [loadState, representation, restoreFocusSessionId])

  // After the focus above, or the calendar's, has scrolled to its row.
  useLayoutEffect(() => {
    if (loadState.status !== 'loaded' || !restoreScrollRef) return
    const scrollY = restoreScrollRef.current
    if (scrollY === null) return
    restoreScrollRef.current = null
    window.scrollTo(0, scrollY)
  }, [loadState.status, restoreScrollRef])

  const retry = () => {
    setLoadState({ status: 'loading' })
    setLoadAttempt((attempt) => attempt + 1)
  }

  return (
    <section aria-labelledby="records-title" className="min-w-0" data-records>
      <header data-page-top>
        <h1 id="records-title" ref={titleRef} tabIndex={-1}>
          Records
        </h1>
        <SegmentedControl
          label="Records representation"
          name="records-representation"
          onChange={setRepresentation}
          options={representationOptions}
          value={representation}
        />
      </header>
      <section aria-label="Records content" className="min-w-0">
        {loadState.status === 'loading' ? (
          <div data-loading role="status">
            {/* Same geometry as the loaded list so nothing moves when the
                sessions arrive. */}
            <p className="sr-only">Loading local records…</p>
            <div aria-hidden="true" data-records-month>
              <div data-month-heading>
                <div
                  className="w-[70%] rounded-[4px] bg-raised"
                  data-month-name
                >
                  &nbsp;
                </div>
                <div data-month-line>
                  <div className="h-3 w-32 rounded-[2px] bg-raised" />
                </div>
              </div>
              <ol data-session-list>
                {Array.from({ length: 5 }, (_, index) => (
                  <li className="space-y-5 py-[22px]" key={index}>
                    <div className="h-3 w-[38%] rounded-[2px] bg-raised" />
                    <div className="h-6 w-[60%] rounded-[2px] bg-raised" />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : null}
        {loadState.status === 'error' ? (
          <div className="py-6" role="alert">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em]">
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
          <div data-records-empty>
            <h2 data-records-statement>No sessions yet.</h2>
            {/* The stroke the first set will cut. */}
            <span aria-hidden="true" data-saved-tally>
              <SetTally completedAtMs={[]} showNext />
            </span>
            <p className="mt-6 max-w-[44ch] text-[15px] leading-relaxed text-muted">
              Every set you finish cuts a mark like this one. Saved workouts
              keep theirs here, on this device.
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
          <section aria-label="Completed sessions" data-records-months>
            {groups.map(([month, monthRows]) => (
              <div data-records-month key={month}>
                <MonthHeading
                  month={monthRows[0]?.startedAtMs ?? 0}
                  referenceTimestampMs={calendarReferenceTimestampMs}
                  rows={monthRows}
                />
                <ol aria-label={month} data-session-list>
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
