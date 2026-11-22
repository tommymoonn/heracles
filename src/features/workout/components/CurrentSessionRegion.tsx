import type { Ref } from 'react'

import { Button, LucideIcon } from '../../../shared/ui'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'
import { SessionSetRows } from './SessionSetRows'

export type CurrentSessionRegionProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
  undoTriggerRef?: Ref<HTMLButtonElement>
  undoDisabled?: boolean
  onUndoRequested?: (setId: string) => void
}>

export function CurrentSessionRegion({
  rows,
  undoTriggerRef,
  undoDisabled = false,
  onUndoRequested,
}: CurrentSessionRegionProps) {
  const latest = rows[0]
  const canUndo =
    latest?.undoCompletionAvailable && onUndoRequested !== undefined

  return (
    <aside
      aria-label="Current session"
      className="mt-4 flex max-h-[320px] min-h-[108px] min-w-0 flex-col overflow-hidden rounded-control border border-line bg-surface px-5 py-4 tablet-down:hidden forced-colors:border-[CanvasText]"
      data-timer-set-log
    >
      <header className="flex flex-none items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="m-0 text-[15px] font-semibold tracking-[-0.035em]">
            Set log
          </h2>
          <span className="whitespace-nowrap text-xs font-button tabular-nums text-muted">
            {rows.length} {rows.length === 1 ? 'set' : 'sets'}
          </span>
        </div>
        {onUndoRequested ? (
          <Button
            aria-label={
              canUndo ? `Undo Set ${latest.setNumber} completion` : undefined
            }
            className="h-9 min-h-9 shrink-0"
            disabled={undoDisabled || !canUndo}
            onClick={() => {
              if (canUndo) onUndoRequested(latest.setId)
            }}
            ref={undoTriggerRef}
            size="small"
            title={
              canUndo ? `Undo Set ${latest.setNumber} completion` : undefined
            }
            variant="standard"
          >
            <LucideIcon name="undo-2" size={15} />
            Undo last set
          </Button>
        ) : null}
      </header>

      {rows.length === 0 ? (
        <p className="mb-0 mt-3 text-[13px] leading-[1.5] text-muted">
          No sets yet.
        </p>
      ) : (
        <div className="mt-2 min-h-0 flex-1 overflow-hidden">
          <SessionSetRows rows={rows} />
        </div>
      )}
    </aside>
  )
}
