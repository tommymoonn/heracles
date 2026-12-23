import { type ReactNode, type Ref } from 'react'

import { TooltipGroup } from '../../../shared/ui'
import { SetTally } from './SetTally'
import './timerStage.css'

export type TimerStagePhase =
  'idle' | 'active' | 'rest' | 'overtime' | 'paused' | 'finishing' | 'saved'

/** The one thing to read from across the room: a time, or the set to do. */
export type TimerNumeral =
  Readonly<{ time: string }> | Readonly<{ set: number }>

export type TimerStageProps = Readonly<{
  phase: TimerStagePhase
  numeral: TimerNumeral
  /** Shown instead of the numeral. */
  figure?: ReactNode
  /** One sentence under the numeral. */
  line: string
  lineAsHeading?: boolean
  lineRef?: Ref<HTMLHeadingElement>
  /** Session time, shown while a workout is under way. */
  total?: string
  /** A second, quieter sentence in the tally's place. */
  note?: string
  /** Active time at which each set was completed; omitted before a workout. */
  completedAtMs?: readonly number[]
  showNextSet?: boolean
  controls?: ReactNode
  adjustments?: ReactNode
  primaryAction: ReactNode
  footerActions?: ReactNode
  error?: string | null
  numeralRef?: Ref<HTMLHeadingElement>
}>

export function Numeral({ numeral }: Readonly<{ numeral: TimerNumeral }>) {
  const digits = 'time' in numeral ? numeral.time : String(numeral.set)
  return (
    <span aria-hidden="true" data-numeral>
      {'set' in numeral ? <span data-numeral-word>Set</span> : null}
      {[...digits].map((character, index) => (
        // Fixed cells: a changing digit never moves its neighbours.
        <span
          data-cell={character === ':' ? 'colon' : 'digit'}
          key={`${digits.length}-${index}`}
        >
          {character}
        </span>
      ))}
    </span>
  )
}

/** Longer figures step down in size so every one spans the same width. */
function numeralScale(numeral: TimerNumeral) {
  const length =
    'time' in numeral ? numeral.time.length : String(numeral.set).length + 2
  return length <= 4 ? 'short' : length === 5 ? 'medium' : 'long'
}

export function TimerStage({
  phase,
  numeral,
  figure,
  line,
  note,
  lineAsHeading = false,
  lineRef,
  total,
  completedAtMs,
  showNextSet = false,
  controls,
  adjustments,
  primaryAction,
  footerActions,
  error,
  numeralRef,
}: TimerStageProps) {
  return (
    <section aria-label="Workout timer" data-phase={phase} data-timer-stage>
      <div data-stage-top>
        {total ? (
          <span className="tabular-nums">{total} total</span>
        ) : (
          <span aria-hidden="true" data-stage-brand>
            Heracles
          </span>
        )}
        <div className="flex flex-none items-center gap-1">
          {/* Side by side, so their tooltips share one popup that slides. */}
          <TooltipGroup side="bottom">{controls}</TooltipGroup>
        </div>
      </div>

      <div data-stage-center>
        {figure ?? (
          <h2
            data-numeral-scale={numeralScale(numeral)}
            data-timer-clock
            ref={numeralRef}
            tabIndex={-1}
          >
            {/* One readable copy; the separate cells are hidden so no reader
              announces the time in fragments. */}
            <span className="sr-only">
              {'time' in numeral ? numeral.time : `Set ${numeral.set}`}
            </span>
            <Numeral numeral={numeral} />
          </h2>
        )}
        <div data-stage-foot>
          {lineAsHeading ? (
            <h2
              data-stage-line
              ref={lineRef}
              tabIndex={lineRef ? -1 : undefined}
            >
              {line}
            </h2>
          ) : (
            <p data-stage-line>{line}</p>
          )}
          {error ? (
            <p data-stage-error role="alert">
              {error}
            </p>
          ) : null}
          {/* Reserved before the first set, so nothing moves when it lands. */}
          <div data-stage-tally>
            {note ? <p data-stage-note>{note}</p> : null}
            {completedAtMs ? (
              <SetTally completedAtMs={completedAtMs} showNext={showNextSet} />
            ) : null}
          </div>
        </div>
      </div>

      <div data-stage-actions>
        {/* Both rows keep their height when empty: the primary action must
            not move under a thumb between phases. */}
        <div data-stage-row="adjust">{adjustments}</div>
        <div data-stage-primary>{primaryAction}</div>
        <div data-stage-row="footer">{footerActions}</div>
      </div>
    </section>
  )
}
