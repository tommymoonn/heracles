import { useEffect, useMemo, useRef, useState } from 'react'

import { formatDuration } from '../../../shared/lib/duration'
import { Button, SegmentedControl } from '../../../shared/ui'
import type { RecordsSessionLoader } from '../recordsData'
import { buildRecordsListItems } from '../model/recordsList'
import { CalendarHeatmapSurface } from './CalendarHeatmapSurface'

import './RecordsDestination.css'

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
  { value: 'list', label: 'List' },
  { value: 'calendar', label: 'Calendar' },
] as const

const defaultDateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const defaultCalendarReferenceTimestampMs = Date.now()

function defaultFormatDateTime(timestamp: number) {
  return defaultDateTimeFormatter.format(new Date(timestamp))
}

export type RecordsDestinationProps = Readonly<{
  loadSessions: RecordsSessionLoader
  onOpenSession: (sessionId: string, context: RecordsOpenSessionContext) => void
  formatDateTime?: (timestamp: number) => string
  restoreFocusSessionId?: string
  initialRepresentation?: RecordsRepresentation
  initialCalendarDateKey?: string
  calendarReferenceTimestampMs?: number
}>

export function RecordsDestination({
  loadSessions,
  onOpenSession,
  formatDateTime = defaultFormatDateTime,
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
        if (active) {
          setLoadState({ status: 'loaded', sessions })
        }
      },
      () => {
        if (active) {
          setLoadState({ status: 'error' })
        }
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

  useEffect(() => {
    if (
      restoreFocusSessionId === undefined ||
      focusRestoredRef.current ||
      representation !== 'list' ||
      loadState.status !== 'loaded'
    ) {
      return
    }

    const focusTarget =
      rowRefs.current.get(restoreFocusSessionId) ?? titleRef.current
    focusTarget?.focus()
    focusRestoredRef.current = true
  }, [loadState.status, representation, restoreFocusSessionId])

  return (
    <section
      aria-labelledby="records-title"
      className={`records-destination${representation === 'calendar' ? ' records-destination--calendar' : ''}`}
    >
      <header className="records-destination__header">
        <div>
          <p className="records-destination__eyebrow">History</p>
          <h1 id="records-title" ref={titleRef} tabIndex={-1}>
            Records
          </h1>
        </div>
        <SegmentedControl
          label="Records representation"
          name="records-representation"
          onChange={setRepresentation}
          options={representationOptions}
          value={representation}
        />
      </header>

      {loadState.status === 'loading' ? (
        <p className="records-destination__status" role="status">
          Loading completed sessions.
        </p>
      ) : null}

      {loadState.status === 'error' ? (
        <div className="records-destination__status records-destination__status--error">
          <p role="alert">Unable to load completed sessions.</p>
          <Button
            onClick={() => {
              setLoadState({ status: 'loading' })
              setLoadAttempt((attempt) => attempt + 1)
            }}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {representation === 'calendar' && loadState.status === 'loaded' ? (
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

      {representation === 'list' &&
      loadState.status === 'loaded' &&
      rows.length === 0 ? (
        <div className="records-destination__empty">
          <strong>No completed sessions yet.</strong>
          <p>Saved workouts will appear here in chronological order.</p>
        </div>
      ) : null}

      {representation === 'list' &&
      loadState.status === 'loaded' &&
      rows.length > 0 ? (
        <ol className="records-list" aria-label="Completed sessions">
          {rows.map((row) => {
            const dateTime = formatDateTime(row.startedAtMs)
            const setLabel = row.setCount === 1 ? 'set' : 'sets'

            return (
              <li className="records-list__item" key={row.id}>
                <button
                  className="records-list__row"
                  onClick={() =>
                    onOpenSession(row.id, { representation: 'list' })
                  }
                  ref={(node) => {
                    if (node) {
                      rowRefs.current.set(row.id, node)
                    } else {
                      rowRefs.current.delete(row.id)
                    }
                  }}
                  type="button"
                >
                  <span className="records-list__primary">
                    <time dateTime={new Date(row.startedAtMs).toISOString()}>
                      {dateTime}
                    </time>
                    <span className="records-list__meta">
                      {formatDuration(row.workoutDurationMs)} workout ·{' '}
                      {row.setCount} {setLabel}
                    </span>
                  </span>
                  <span className="records-list__rest">
                    {formatDuration(row.totalRestIntervalMs)} rest interval
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      ) : null}
    </section>
  )
}
