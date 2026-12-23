import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react'

import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'
import { Button } from '../../../shared/ui'
import { FIRE_EASING, FIRE_MS } from './RestClay'
import { tallySize } from '../model/tallyLayout'
import { SetTally } from './SetTally'
import { Numeral, TimerStage } from './TimerStage'

/** The clay is nearly up when the first mark is cut. */
const FIRST_CUT_MS = 330
const CUT_MS = 300
/** Many sets are cut faster, so the last one never keeps anyone waiting. */
const CUT_STEP_MS = 55
const ALL_CUTS_MS = 600
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const UNCUT = 'polygon(0 0, 100% 0, 100% 0, 0 0)'
const CUT = 'polygon(0 0, 100% 4%, 68% 100%, 34% 97%)'

/** Where the review showed the duration, so it can stay until clay covers it. */
export type SavedFrom = Readonly<{ top: number; left: number; size: string }>

export type SaveSuccessProps = Readonly<{
  sessionId: string
  duration: string
  completedAtMs: readonly number[]
  /** Set when the save happened on this screen; without it nothing moves. */
  from: SavedFrom | null
  onStartNewWorkout: () => void
  onViewSavedSession?: () => void
  controls?: ReactNode
}>

/** The page turns to clay and the workout's marks are cut into it, large. */
export function SaveSuccess({
  sessionId,
  duration,
  completedAtMs,
  from,
  onStartNewWorkout,
  onViewSavedSession,
  controls,
}: SaveSuccessProps) {
  const lineRef = useRef<HTMLHeadingElement>(null)
  const numberRef = useRef<HTMLDivElement>(null)
  const marksRef = useRef<HTMLDivElement>(null)
  const setCount = completedAtMs.length
  const size = tallySize(completedAtMs)

  useEffect(() => {
    lineRef.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const number = numberRef.current
    if (!number || typeof number.animate !== 'function') return undefined
    if (prefersReducedMotion()) return undefined

    // The clip follows the clay's edge: same distance, easing, and start.
    const { bottom } = number.getBoundingClientRect()
    const edgeAt = (y: number) => `inset(-20% -5% ${bottom - y}px -5%)`
    const animations = [
      number.animate(
        { clipPath: [edgeAt(window.innerHeight), edgeAt(0)] },
        { duration: FIRE_MS, easing: FIRE_EASING, fill: 'forwards' },
      ),
    ]
    const strokes =
      marksRef.current?.querySelectorAll<HTMLElement>('[data-stroke]') ?? []
    const step = Math.min(
      CUT_STEP_MS,
      ALL_CUTS_MS / Math.max(1, strokes.length),
    )
    strokes.forEach((stroke, index) => {
      animations.push(
        stroke.animate(
          { clipPath: [UNCUT, CUT] },
          {
            delay: FIRST_CUT_MS + index * step,
            duration: CUT_MS,
            easing: EASE_OUT,
            fill: 'backwards',
          },
        ),
      )
    })
    return () => animations.forEach((animation) => animation.cancel())
  }, [])

  return (
    <div
      data-saved-entrance={from ? '' : undefined}
      data-session-id={sessionId}
    >
      <span aria-hidden="true" data-session-ground />
      {from ? (
        <div
          aria-hidden="true"
          data-saved-number
          ref={numberRef}
          style={{ top: from.top, left: from.left, fontSize: from.size }}
        >
          <Numeral numeral={{ time: duration }} />
        </div>
      ) : null}
      <TimerStage
        controls={controls}
        {...(setCount > 0
          ? {
              figure: (
                <div
                  data-saved-marks
                  ref={marksRef}
                  style={
                    {
                      '--marks-width': size.width,
                      '--marks-height': size.height,
                    } as CSSProperties
                  }
                >
                  <SetTally completedAtMs={completedAtMs} />
                </div>
              ),
            }
          : {})}
        footerActions={<Button onClick={onStartNewWorkout}>New workout</Button>}
        line={
          setCount === 0
            ? 'Workout saved'
            : `${setCount} ${setCount === 1 ? 'set' : 'sets'} done`
        }
        lineAsHeading
        lineRef={lineRef}
        note={`${duration}, saved to Records`}
        numeral={{ time: duration }}
        phase="saved"
        primaryAction={
          <Button
            disabled={!onViewSavedSession}
            onClick={onViewSavedSession}
            variant="primary"
          >
            View workout
          </Button>
        }
      />
    </div>
  )
}
