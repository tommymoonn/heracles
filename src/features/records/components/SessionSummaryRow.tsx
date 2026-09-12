import { forwardRef } from 'react'

import { formatDuration } from '../../../shared/lib/duration'
import type { RecordsListItem } from '../model/recordsList'

import './SessionSummaryRow.css'

export type SessionSummaryRowProps = Readonly<{
  row: RecordsListItem
  formatDateTime: (timestamp: number) => string
  onOpen: (sessionId: string) => void
}>

export const SessionSummaryRow = forwardRef<
  HTMLButtonElement,
  SessionSummaryRowProps
>(function SessionSummaryRow({ row, formatDateTime, onOpen }, ref) {
  const setLabel = row.setCount === 1 ? 'set' : 'sets'

  return (
    <button
      className="session-summary-row"
      onClick={() => onOpen(row.id)}
      ref={ref}
      type="button"
    >
      <span className="session-summary-row__primary">
        <time
          className="session-summary-row__time"
          dateTime={new Date(row.startedAtMs).toISOString()}
        >
          {formatDateTime(row.startedAtMs)}
        </time>
        <span className="session-summary-row__meta">
          {formatDuration(row.workoutDurationMs)} workout · {row.setCount}{' '}
          {setLabel}
        </span>
      </span>
      <span className="session-summary-row__rest">
        {formatDuration(row.totalPostSetIntervalMs)} rest interval
      </span>
    </button>
  )
})
