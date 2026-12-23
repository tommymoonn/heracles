import { forwardRef } from 'react'

import { formatClock } from '../../../shared/lib/duration'
import { SetTally } from '../../workout/components/SetTally'
import type { RecordsListItem } from '../model/recordsList'

export type SessionSummaryRowProps = Readonly<{
  row: RecordsListItem
  formatDateTime: (timestamp: number) => string
  onOpen: (sessionId: string) => void
  /** The day is already named above the row, so only the time is shown. */
  timeOnly?: boolean
}>

const startedTime = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
})

export const SessionSummaryRow = forwardRef<
  HTMLButtonElement,
  SessionSummaryRowProps
>(function SessionSummaryRow(
  { row, formatDateTime, onOpen, timeOnly = false },
  ref,
) {
  const setCount = row.completedAtMs.length
  const day = formatDateTime(row.startedAtMs)
  const time = startedTime.format(row.startedAtMs)
  const result = `${setCount === 0 ? 'No' : setCount} ${setCount === 1 ? 'set' : 'sets'}, ${formatClock(row.workoutDurationMs)}`

  return (
    <button
      aria-label={`${day}, ${time}, ${result} workout`}
      data-session-id={row.id}
      data-session-row
      onClick={() => onOpen(row.id)}
      ref={ref}
      type="button"
    >
      <span aria-hidden="true" data-session-ground />
      <span data-session-line>
        <time dateTime={new Date(row.startedAtMs).toISOString()}>
          {timeOnly ? (
            <strong>{time}</strong>
          ) : (
            <>
              <strong>{day}</strong> <span className="text-muted">{time}</span>
            </>
          )}
        </time>
        <span data-session-result>{result}</span>
      </span>
      {setCount > 0 ? (
        <span aria-hidden="true" data-session-tally>
          <SetTally completedAtMs={row.completedAtMs} />
        </span>
      ) : null}
    </button>
  )
})
