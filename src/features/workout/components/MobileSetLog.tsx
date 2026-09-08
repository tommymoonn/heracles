import { useEffect, useRef, type Ref, type RefObject } from 'react'

import { Button } from '../../../shared/ui'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'
import {
  formatSetLogDuration,
  getSetLogIntervalPresentation,
} from './currentSessionPresentation'
import { SetLogUndoButton } from './SetLogUndoButton'

import './MobileSetLog.css'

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
  const backButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    ;(initialFocusRef?.current ?? backButtonRef.current)?.focus()
  }, [initialFocusRef])

  return (
    <section
      aria-labelledby="mobile-set-log-title"
      className="mobile-set-log"
      role="region"
    >
      <header className="mobile-set-log__topline">
        <h1 className="mobile-set-log__title" id="mobile-set-log-title">
          Set log
        </h1>
        <Button onClick={onClose} ref={backButtonRef}>
          Back
        </Button>
      </header>

      <div className="mobile-set-log__session-heading">
        <h2 className="mobile-set-log__session-title">Current session</h2>
        {error ? (
          <p className="mobile-set-log__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="mobile-set-log__empty">No sets yet</p>
      ) : (
        <ol className="mobile-set-log__list">
          {rows.map((row) => {
            const interval = getSetLogIntervalPresentation(row)
            const canRequestUndo =
              onUndoRequested !== undefined && row.undoCompletionAvailable

            return (
              <li className="mobile-set-log-row" key={row.setId}>
                <div className="mobile-set-log-row__identity">
                  <p className="mobile-set-log-row__set">Set {row.setNumber}</p>
                  <p className="mobile-set-log-row__completed">
                    Completed {formatSetLogDuration(row.completionElapsedMs)}
                  </p>
                </div>

                <div className="mobile-set-log-row__interval">
                  <strong className="mobile-set-log-row__interval-value">
                    {interval.value}
                  </strong>
                  <span className="mobile-set-log-row__interval-label">
                    {interval.label}
                  </span>
                </div>

                {canRequestUndo ? (
                  <SetLogUndoButton
                    className="mobile-set-log-row__undo"
                    disabled={undoDisabled}
                    onUndoRequested={onUndoRequested}
                    setId={row.setId}
                    setNumber={row.setNumber}
                    triggerRef={undoTriggerRef}
                  />
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
