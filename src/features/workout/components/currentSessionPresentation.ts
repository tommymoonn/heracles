import { formatDuration } from '../../../shared/lib/duration'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'

export const formatSetLogDuration = formatDuration

export function getSetLogIntervalPresentation(row: CurrentSessionSetLogRow) {
  switch (row.postSetInterval.status) {
    case 'finalized':
      return {
        label: 'Rest interval',
        value: formatSetLogDuration(row.postSetInterval.durationMs),
      }
    case 'live':
      return {
        label: row.postSetInterval.paused ? 'Paused interval' : 'Live interval',
        value: formatSetLogDuration(row.postSetInterval.elapsedMs),
      }
    case 'unavailable':
      return { label: 'Rest interval', value: '—' }
  }
}
