import { useLayoutEffect, useRef, type CSSProperties } from 'react'

import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'
import { SETS_PER_ROW, strokeStep, STROKE_WIDTH } from '../model/tallyLayout'
import './setTally.css'

const CUT_MS = 200
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const STROKE = 'polygon(0 0, 100% 4%, 68% 100%, 34% 97%)'
const STROKE_UNCUT = 'polygon(0 0, 100% 4%, 96% 6%, 4% 4%)'

export type SetTallyProps = Readonly<{
  /** Active time at which each set was completed, oldest first. */
  completedAtMs: readonly number[]
  /** Faint stroke for the set that comes next. */
  showNext?: boolean
  /** Index of a set to point out: the other strokes step back. */
  pointedSet?: number | null
}>

/**
 * The workout's own mark: one chiselled stroke per completed set. A set that
 * is completed while the tally is on screen is cut in from the top; strokes
 * that were already there render still.
 */
export function SetTally({
  completedAtMs,
  showNext = false,
  pointedSet = null,
}: SetTallyProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const previousCountRef = useRef(completedAtMs.length)
  const count = completedAtMs.length

  useLayoutEffect(() => {
    const previousCount = previousCountRef.current
    previousCountRef.current = count
    if (count !== previousCount + 1) return

    const strokes = rootRef.current?.querySelectorAll<HTMLElement>(
      '[data-stroke="done"]',
    )
    const cut = strokes?.[strokes.length - 1]
    if (!cut || typeof cut.animate !== 'function') return
    cut.animate(
      prefersReducedMotion()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ clipPath: STROKE_UNCUT }, { clipPath: STROKE }],
      { duration: CUT_MS, easing: EASE_OUT },
    )
  }, [count])

  const total = count + (showNext ? 1 : 0)
  const rows = Array.from(
    { length: Math.ceil(total / SETS_PER_ROW) },
    (_, row) => row * SETS_PER_ROW,
  )

  return (
    <div
      aria-label={
        count === 0
          ? 'No sets done yet'
          : `${count} ${count === 1 ? 'set' : 'sets'} done`
      }
      data-rows={rows.length}
      data-set-tally
      ref={rootRef}
      role="img"
    >
      {rows.map((start) => (
        <span data-tally-row key={start}>
          {Array.from(
            { length: Math.min(SETS_PER_ROW, total - start) },
            (_, offset) => {
              const index = start + offset
              const gap =
                offset === 0
                  ? 0
                  : strokeStep(completedAtMs, index) - STROKE_WIDTH
              return (
                <span
                  data-faded={
                    pointedSet !== null && pointedSet !== index ? '' : undefined
                  }
                  data-stroke={index < count ? 'done' : 'next'}
                  key={index}
                  style={{ '--gap': gap.toFixed(1) } as CSSProperties}
                />
              )
            },
          )}
        </span>
      ))}
    </div>
  )
}
