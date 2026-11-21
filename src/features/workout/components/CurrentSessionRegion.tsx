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
      className="flex h-[548px] min-h-0 min-w-0 flex-col border-l border-line px-[18px] wide-down:px-4 tablet-down:hidden short-desktop:h-[552px] forced-colors:border-l-[CanvasText]"
      data-timer-rail
    >
      <header className="flex items-center justify-between gap-2 py-[22px] pb-[17px]">
        <h2 className="text-[15px] font-semibold tracking-[-0.035em]">
          Set log
        </h2>
        <span className="text-xs font-button tabular-nums text-muted">
          {rows.length} {rows.length === 1 ? 'set' : 'sets'}
        </span>
      </header>

      {rows.length === 0 ? (
        <p className="min-h-0 flex-1 border-t border-line pt-[18px] text-[13px] leading-[1.65] text-muted">
          No completed sets yet. Entries appear as you complete sets.
        </p>
      ) : (
        <SessionSetRows rows={rows} />
      )}

      <div className="border-t border-line py-3 pb-[14px]">
        <Button
          aria-label={
            canUndo ? `Undo Set ${latest.setNumber} completion` : undefined
          }
          className="h-[35px] min-h-[35px] w-full text-xs"
          title={
            canUndo ? `Undo Set ${latest.setNumber} completion` : undefined
          }
          disabled={undoDisabled || !canUndo}
          onClick={() => {
            if (canUndo) onUndoRequested(latest.setId)
          }}
          ref={undoTriggerRef}
          size="small"
          variant="quiet"
        >
          <LucideIcon name="undo-2" size={15} />
          Undo last set
        </Button>
      </div>
    </aside>
  )
}
