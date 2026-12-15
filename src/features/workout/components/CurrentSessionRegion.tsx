import type { Ref } from 'react'

import { Button, LucideIcon } from '../../../shared/ui'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'
import { SessionSetRows } from './SessionSetRows'

export type CurrentSessionRegionProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
  undoTriggerRef?: Ref<HTMLButtonElement>
  undoDisabled?: boolean
  onUndoRequested?: ((setId: string) => void) | undefined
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
      // Beside the stage (above 1100px) the log takes the stage's height
      // without contributing its own (contain: size), so long logs scroll
      // inside it instead of stretching the row.
      className="flex min-h-[108px] min-w-0 flex-col overflow-hidden rounded-control border border-line bg-surface px-5 py-4 min-[1101px]:[contain:size] wide-down:h-[320px] tablet-down:hidden forced-colors:border-[CanvasText]"
      data-timer-set-log
    >
      {/* min-h matches the Undo button so the list does not drop when it
          appears after Start. */}
      <header className="flex min-h-9 flex-none items-center justify-between gap-3">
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
            className="shrink-0"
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
        <SessionSetRows rows={rows} />
      )}
    </aside>
  )
}
