import type { Ref } from 'react'

import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'
import {
  formatSetLogDuration,
  getSetLogIntervalPresentation,
} from './currentSessionPresentation'
import { SetLogUndoButton } from './SetLogUndoButton'

import './CurrentSessionRegion.css'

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
  return (
    <aside
      aria-labelledby="current-session-title"
      className="current-session-region"
    >
      <header className="current-session-region__header">
        <p className="current-session-region__eyebrow">Set log</p>
        <h2
          className="current-session-region__title"
          id="current-session-title"
        >
          Current session
        </h2>
      </header>

      {rows.length === 0 ? (
        <p className="current-session-region__empty">No sets yet</p>
      ) : (
        <ol className="current-session-region__list">
          {rows.map((row) => {
            const interval = getSetLogIntervalPresentation(row)
            const canRequestUndo =
              onUndoRequested !== undefined && row.undoCompletionAvailable

            return (
              <li className="current-session-row" key={row.setId}>
                <div className="current-session-row__identity">
                  <p className="current-session-row__set">
                    Set {row.setNumber}
                  </p>
                  <p className="current-session-row__completed">
                    Completed {formatSetLogDuration(row.completionElapsedMs)}
                  </p>
                </div>

                <div className="current-session-row__interval">
                  <span className="current-session-row__interval-label">
                    {interval.label}
                  </span>
                  <strong className="current-session-row__interval-value">
                    {interval.value}
                  </strong>
                </div>

                {canRequestUndo ? (
                  <SetLogUndoButton
                    className="current-session-row__undo"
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
    </aside>
  )
}
