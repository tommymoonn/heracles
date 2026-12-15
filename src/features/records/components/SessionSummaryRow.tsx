import { forwardRef } from 'react'

import { formatDuration } from '../../../shared/lib/duration'
import { LucideIcon, TruncatedText } from '../../../shared/ui'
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
        className="press-row group flex w-full items-center justify-between gap-3 border-t border-line bg-transparent px-1 py-[14px] text-left text-text hover:bg-raised focus-visible:bg-raised focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px]"
        onClick={() => onOpen(row.id)}
        ref={ref}
        type="button"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold">
            <span className="font-mono tabular-nums">
              {formatDuration(row.workoutDurationMs)}
            </span>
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
        <span className="text-subtle transition-[translate,color] duration-(--duration-press) ease-out group-hover:translate-x-0.5 group-hover:text-text motion-reduce:group-hover:translate-x-0">
          <LucideIcon name="chevron-right" size={15} />
        </span>
      </button>
    )
  }

  return (
    <button
      aria-label={`${formatDateTime(row.startedAtMs)} ${formatDuration(row.workoutDurationMs)} workout · ${row.setCount} ${setLabel}`}
      className="press-row group grid min-h-[76px] w-full grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-6 border-b border-line bg-transparent px-5 py-4 text-left text-text hover:bg-raised focus-visible:bg-raised focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px] mobile-down:gap-3 mobile-down:px-4"
      onClick={() => onOpen(row.id)}
      ref={ref}
      type="button"
    >
      <span className="min-w-0">
        <time
          className="block min-w-0 text-[15px] font-semibold leading-[1.4]"
          dateTime={new Date(row.startedAtMs).toISOString()}
        >
          <TruncatedText>{formatDateTime(row.startedAtMs)}</TruncatedText>
        </time>
        <span className="mt-0.5 block text-[13px] leading-[1.4] text-muted">
          Started {startedTime.format(row.startedAtMs)}
        </span>
      </span>
      <span className="text-right">
        <span className="block font-mono text-[15px] font-semibold leading-[1.4] tabular-nums">
          {formatDuration(row.workoutDurationMs)}
        </span>
        <span className="mt-0.5 block text-[13px] leading-[1.4] text-muted tabular-nums">
          {row.setCount} {setLabel}
        </span>
      </span>
      <span className="text-subtle transition-[translate,color] duration-(--duration-press) ease-out group-hover:translate-x-0.5 group-hover:text-text motion-reduce:group-hover:translate-x-0">
        <LucideIcon name="chevron-right" size={16} />
      </span>
    </button>
  )
})
