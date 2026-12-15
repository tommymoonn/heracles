import { useLayoutEffect, useRef } from 'react'

import { formatDuration } from '../../../shared/lib/duration'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'

export type SessionSetRowsProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
}>

const ROW_ENTER_MS = 220
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

function prefersReducedMotion() {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * Only a row that appears while the list is mounted animates in: it confirms
 * the set was logged. Rows present on mount (opening the log, reloading)
 * render still.
 */
function useNewRowEntrance(rows: readonly CurrentSessionSetLogRow[]) {
  const listRef = useRef<HTMLOListElement>(null)
  const seenRef = useRef<ReadonlySet<string> | null>(null)

  useLayoutEffect(() => {
    const previous = seenRef.current
    seenRef.current = new Set(rows.map((row) => row.setId))
    const list = listRef.current
    if (!previous || !list) return

    const reduce = prefersReducedMotion()
    for (const item of list.querySelectorAll<HTMLElement>('[data-set-id]')) {
      const id = item.dataset.setId
      if (!id || previous.has(id) || typeof item.animate !== 'function') {
        continue
      }
      item.animate(
        reduce
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, translate: '0 -4px' },
              { opacity: 1, translate: '0 0' },
            ],
        { duration: ROW_ENTER_MS, easing: EASE_OUT },
      )
    }
  }, [rows])

  return listRef
}

export function SessionSetRows({ rows }: SessionSetRowsProps) {
  const listRef = useNewRowEntrance(rows)

  return (
    <ol
      aria-label="Completed sets, scrollable"
      className="relative mt-2 min-h-0 flex-1 list-none overflow-x-hidden overflow-y-auto overscroll-contain p-0 [scrollbar-color:var(--line)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px]"
      ref={listRef}
      tabIndex={0}
    >
      {rows.map((row) => (
        <li
          aria-label={`Set ${row.setNumber}`}
          className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-3 last:border-b-0"
          data-set-id={row.setId}
          key={row.setId}
        >
          <span className="font-mono text-xs font-semibold tabular-nums text-subtle">
            {String(row.setNumber).padStart(2, '0')}
          </span>
          <span className="min-w-0">
            <strong className="block font-mono text-[15px] font-semibold leading-[1.3] tabular-nums">
              {formatDuration(row.completionElapsedMs)}
            </strong>
            <span className="mt-[3px] block text-compact leading-[1.4] text-muted">
              Completed at
            </span>
          </span>
          <span className="whitespace-nowrap font-mono text-xs tabular-nums text-muted">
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
