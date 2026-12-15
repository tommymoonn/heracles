import { useEffect, type Ref, type RefObject } from 'react'

import { Button, Dialog, LucideIcon } from '../../../shared/ui'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'
import { SessionSetRows } from './SessionSetRows'

export type MobileSetLogProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
  onClose: () => void
  undoTriggerRef?: Ref<HTMLButtonElement>
  initialFocusRef?: RefObject<HTMLButtonElement | null>
  undoDisabled?: boolean
  error?: string | null
  onUndoRequested?: (setId: string) => void
}>

export function MobileSetLog({
  rows,
  onClose,
  undoTriggerRef,
  initialFocusRef,
  undoDisabled = false,
  error = null,
  onUndoRequested,
}: MobileSetLogProps) {
  const latest = rows[0]
  const canUndo =
    latest?.undoCompletionAvailable && onUndoRequested !== undefined

  useEffect(() => {
    if (initialFocusRef) initialFocusRef.current?.focus()
  }, [initialFocusRef])

  return (
    <Dialog
      onClose={onClose}
      open
      presentation="sheet"
      title={
        <>
          <span className="block">Set log</span>
          <span
            aria-hidden="true"
            className="mt-1 block text-xs font-button tracking-normal text-muted tabular-nums"
          >
            {rows.length} {rows.length === 1 ? 'set' : 'sets'}
          </span>
        </>
      }
    >
      <section
        aria-label="Set log"
        className="flex min-h-0 flex-col"
        role="region"
      >
        {error ? (
          <p className="mb-3 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        {onUndoRequested ? (
          <div className="mb-1 flex justify-end">
            <Button
              aria-label={
                canUndo ? `Undo Set ${latest.setNumber} completion` : undefined
              }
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
          </div>
        ) : null}
        {rows.length === 0 ? (
          <p className="min-h-24 pt-2 text-sm text-muted">No sets yet.</p>
        ) : (
          <div className="-mx-5 flex max-h-[min(55svh,430px)] min-h-0 flex-col border-t border-line px-5">
            <SessionSetRows rows={rows} />
          </div>
        )}
        <div className="mt-4 flex justify-end">
          {/* Closes through the sheet so it slides away instead of vanishing. */}
          <Button data-dialog-close fullWidth>
            Close
          </Button>
        </div>
      </section>
    </Dialog>
  )
}
