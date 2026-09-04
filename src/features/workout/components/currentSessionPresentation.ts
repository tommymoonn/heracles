import type { CurrentSessionSetLogRow } from '../model/currentSessionLog'

export function formatSetLogDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1_000))
  const hours = Math.floor(totalSeconds / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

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
