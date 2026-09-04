import { formatDuration } from '../../../shared/lib/duration'
import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'

export const formatSetLogDuration = formatDuration

export function getSetLogIntervalPresentation(row: CurrentSessionSetLogRow) {
  switch (row.restInterval.status) {
    case 'finalized':
      return {
        label: 'Rest interval',
        value: formatSetLogDuration(row.restInterval.durationMs),
      }
    case 'live':
      return {
        label: row.restInterval.paused ? 'Paused interval' : 'Live interval',
        value: formatSetLogDuration(row.restInterval.elapsedMs),
      }
    case 'unavailable':
      return { label: 'Rest interval', value: '—' }
  }
}
