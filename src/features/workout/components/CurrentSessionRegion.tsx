import { IconButton } from '../../../shared/ui'
import type {
  CurrentSessionSetLogAction,
  CurrentSessionSetLogRow,
} from '../model/currentSessionLog'

import './CurrentSessionRegion.css'

export type CurrentSessionRegionProps = Readonly<{
  rows: readonly CurrentSessionSetLogRow[]
  onActionRequested?: (
    setId: string,
    action: CurrentSessionSetLogAction,
  ) => void
}>

function formatDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1_000))
  const hours = Math.floor(totalSeconds / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function getIntervalPresentation(row: CurrentSessionSetLogRow) {
  switch (row.restInterval.status) {
    case 'finalized':
      return {
        label: 'Rest interval',
        value: formatDuration(row.restInterval.durationMs),
      }
    case 'live':
      return {
        label: row.restInterval.paused ? 'Paused interval' : 'Live interval',
        value: formatDuration(row.restInterval.elapsedMs),
      }
    case 'unavailable':
      return { label: 'Rest interval', value: '—' }
  }
}

export function CurrentSessionRegion({
  rows,
  onActionRequested,
}: CurrentSessionRegionProps) {
  if (rows.length === 0) {
    return null
  }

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

      <ol className="current-session-region__list">
        {rows.map((row) => {
          const interval = getIntervalPresentation(row)
          const canRequestDelete =
            onActionRequested !== undefined &&
            row.overflowActions.includes('delete-set')

          return (
            <li className="current-session-row" key={row.setId}>
              <div className="current-session-row__identity">
                <p className="current-session-row__set">Set {row.setNumber}</p>
                <p className="current-session-row__completed">
                  Completed {formatDuration(row.completionElapsedMs)}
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
    </aside>
  )
}
