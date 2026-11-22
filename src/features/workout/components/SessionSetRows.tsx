import { formatDuration } from '../../../shared/lib/duration'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'

export type SessionSetRowsProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
}>

export function SessionSetRows({ rows }: SessionSetRowsProps) {
  return (
    <ol
      aria-label="Completed sets, scrollable"
      className="relative mt-2 min-h-0 flex-1 list-none overflow-x-hidden overflow-y-auto overscroll-contain p-0 [scrollbar-color:var(--line)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px]"
      tabIndex={0}
    >
      {rows.map((row) => (
        <li
          aria-label={`Set ${row.setNumber}`}
          className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-[9px] border-b border-line py-[12px] last:border-b-0"
          key={row.setId}
        >
          <span className="text-xs font-bold tabular-nums text-subtle">
            {String(row.setNumber).padStart(2, '0')}
          </span>
          <span className="min-w-0">
            <strong className="block text-[15px] font-semibold leading-[1.3] tabular-nums">
              {formatDuration(row.completionElapsedMs)}
            </strong>
            <span className="mt-[3px] block text-compact leading-[1.4] text-muted">
              Completed at
            </span>
          </span>
          <span className="whitespace-nowrap text-xs tabular-nums text-muted">
            <span className="sr-only">Rest target</span>
            <strong className="font-normal">
              {formatDuration(row.restTargetMs)}
            </strong>{' '}
            target
          </span>
        </li>
      ))}
    </ol>
  )
}
