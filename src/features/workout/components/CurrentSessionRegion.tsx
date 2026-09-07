import { IconButton } from '../../../shared/ui'
import type {
  CurrentSessionSetLogAction,
  CurrentSessionSetLogRow,
} from '../model/currentSessionLog'
import {
  formatSetLogDuration,
  getSetLogIntervalPresentation,
} from './currentSessionPresentation'

import './CurrentSessionRegion.css'

export type CurrentSessionRegionProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
  onActionRequested?: (
    setId: string,
    action: CurrentSessionSetLogAction,
  ) => void
}>

export function CurrentSessionRegion({
  rows,
  onActionRequested,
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
            const canRequestDelete =
              onActionRequested !== undefined &&
              row.overflowActions.includes('delete-set')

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

                {canRequestDelete ? (
                  <IconButton
                    className="current-session-row__overflow"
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
    </aside>
  )
}
