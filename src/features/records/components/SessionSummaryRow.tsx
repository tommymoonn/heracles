import { forwardRef } from 'react'

import { formatDuration } from '../../../shared/lib/duration'
import { LucideIcon } from '../../../shared/ui'
import type { RecordsListItem } from '../model/recordsList'

export type SessionSummaryRowProps = Readonly<{
  row: RecordsListItem
  formatDateTime: (timestamp: number) => string
  onOpen: (sessionId: string) => void
  compact?: boolean
}>

const startedTime = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
})

export const SessionSummaryRow = forwardRef<
  HTMLButtonElement,
  SessionSummaryRowProps
>(function SessionSummaryRow(
  { row, formatDateTime, onOpen, compact = false },
  ref,
) {
  const setLabel = row.setCount === 1 ? 'set' : 'sets'

  if (compact) {
    return (
      <button
        aria-label={`${formatDateTime(row.startedAtMs)} ${formatDuration(row.workoutDurationMs)} workout · ${row.setCount} ${setLabel}`}
        className="flex w-full items-center justify-between gap-3 border-t border-line bg-transparent py-[15px] text-left text-text transition-colors duration-[130ms] hover:bg-raised focus-visible:bg-raised focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none"
        onClick={() => onOpen(row.id)}
        ref={ref}
        type="button"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold tabular-nums">
            {formatDuration(row.workoutDurationMs)}
            <span className="font-medium text-muted">
              {' '}
              · {row.setCount} {setLabel}
            </span>
          </span>
          <time
            className="mt-1 block text-xs text-muted"
            dateTime={new Date(row.startedAtMs).toISOString()}
          >
            Started {formatDateTime(row.startedAtMs)}
          </time>
        </span>
        <LucideIcon name="arrow-right" size={15} />
      </button>
    )
  }

  return (
    <button
      aria-label={`${formatDateTime(row.startedAtMs)} ${formatDuration(row.workoutDurationMs)} workout · ${row.setCount} ${setLabel}`}
      className="grid min-h-[82px] w-full grid-cols-[minmax(0,1fr)_140px_100px_22px] items-center gap-[14px] border-b border-line bg-transparent px-[22px] py-[13px] text-left text-text transition-colors duration-[130ms] hover:bg-raised focus-visible:bg-raised focus-visible:outline-2 focus-visible:outline-focus mobile-down:min-h-[78px] mobile-down:grid-cols-[minmax(0,1fr)_66px_50px_14px] mobile-down:gap-[7px] mobile-down:px-3 mobile-down:py-[11px] motion-reduce:transition-none"
      onClick={() => onOpen(row.id)}
      ref={ref}
      type="button"
    >
      <span className="min-w-0">
        <time
          className="block text-[15px] font-semibold leading-[1.45] mobile-down:text-sm"
          dateTime={new Date(row.startedAtMs).toISOString()}
        >
          {formatDateTime(row.startedAtMs)}
        </time>
        <span className="mt-1 block text-[13px] leading-[1.45] text-muted mobile-down:text-xs">
          Started {startedTime.format(row.startedAtMs)}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold tabular-nums mobile-down:text-[13px]">
          {formatDuration(row.workoutDurationMs)}
        </span>
        <span className="mt-1 hidden text-xs leading-[1.35] text-subtle mobile-down:block">
          Duration
        </span>
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold tabular-nums mobile-down:text-[13px]">
          {row.setCount}
        </span>
        <span className="mt-1 hidden text-xs leading-[1.35] text-subtle mobile-down:block">
          Sets
        </span>
      </span>
      <span className="justify-self-end text-muted">
        <LucideIcon name="arrow-right" size={16} />
      </span>
    </button>
  )
})
