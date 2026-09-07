import { useEffect, useRef } from 'react'

import { Button, IconButton } from '../../../shared/ui'
import type {
  CurrentSessionSetLogAction,
  CurrentSessionSetLogRow,
} from '../model/currentSessionLog'
import {
  formatSetLogDuration,
  getSetLogIntervalPresentation,
} from './currentSessionPresentation'

import './MobileSetLog.css'

export type MobileSetLogProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
  onClose: () => void
  onActionRequested?: (
    setId: string,
    action: CurrentSessionSetLogAction,
  ) => void
}>

export function MobileSetLog({
  rows,
  onClose,
  onActionRequested,
}: MobileSetLogProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeButtonRef.current?.focus()
  }, [])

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
        <button
          aria-label="Close set log"
          className="ui-icon-button mobile-set-log__close"
          onClick={onClose}
          ref={closeButtonRef}
          type="button"
        >
          <span aria-hidden="true" className="ui-icon-button__glyph">
            ×
          </span>
        </button>
      </header>

      <h2 className="mobile-set-log__session-title">Current session</h2>

      {rows.length === 0 ? (
        <p className="mobile-set-log__empty">No sets yet</p>
      ) : (
        <ol className="mobile-set-log__list">
          {rows.map((row) => {
            const interval = getSetLogIntervalPresentation(row)
            const canRequestDelete =
              onActionRequested !== undefined &&
              row.overflowActions.includes('delete-set')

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

                {canRequestDelete ? (
                  <IconButton
                    className="mobile-set-log-row__overflow"
                    label={`Set ${row.setNumber} actions`}
                    onClick={() => onActionRequested(row.setId, 'delete-set')}
                  >
                    ⋯
                  </IconButton>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      <div className="mobile-set-log__back">
        <Button fullWidth onClick={onClose}>
          Back to workout
        </Button>
      </div>
    </section>
  )
}
