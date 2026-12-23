import type { CSSProperties } from 'react'

import { formatClock } from '../../../shared/lib/duration'
import type { SetGaps } from '../model/setGaps'

/** The last bar starts this long after the first, however many there are. */
const ENTRANCE_SPREAD_MS = 220

export type SetPaceBarsProps = Readonly<{
  pace: SetGaps
  /** The set under the pointer, so its mark can be pointed out. */
  onPointAt: (setIndex: number | null) => void
}>

/** The workout's pace: one bar per set, as long as it took to come around. */
export function SetPaceBars({ pace, onPointAt }: SetPaceBarsProps) {
  const { gaps, restTargetMs } = pace
  const step = ENTRANCE_SPREAD_MS / Math.max(1, gaps.length - 1)

  return (
    <div data-pace>
      <h2 className="sr-only">Sets</h2>
      <p data-pace-key>
        {gaps.length > 1 ? (
          <span data-kind="rest">
            Planned rest
            {restTargetMs === null ? '' : `, ${formatClock(restTargetMs)}`}
          </span>
        ) : null}
        <span data-kind="set">
          {gaps.length > 1 ? 'The set, and any extra rest' : 'The set'}
        </span>
      </p>
      <ol aria-label="Time between sets" onPointerLeave={() => onPointAt(null)}>
        {gaps.map((gap, index) => (
          <li key={gap.setNumber} onPointerEnter={() => onPointAt(index)}>
            <span data-pace-set>
              <span className="sr-only">Set </span>
              {gap.setNumber}
            </span>
            <span
              aria-hidden="true"
              data-cut-short={gap.cutShort ? '' : undefined}
              data-pace-bar
              style={
                {
                  '--rest': gap.restShare,
                  '--after': gap.restOfGapShare,
                  '--delay': `${Math.round(index * step)}ms`,
                } as CSSProperties
              }
            >
              {gap.restShare > 0 ? <span data-kind="rest" /> : null}
              {gap.restOfGapShare > 0 ? <span data-kind="set" /> : null}
            </span>
            <span data-pace-time>
              <span className="sr-only">
                {index === 0 ? 'done at ' : 'done after '}
              </span>
              {formatClock(gap.gapMs)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
