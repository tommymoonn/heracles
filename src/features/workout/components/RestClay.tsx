import { useLayoutEffect, useRef } from 'react'

import { recolorAtOnce } from '../../../shared/lib/recolorAtOnce'
import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'

const RISE_MS = 400
const SETTLE_MS = 240
/** Saving a workout: slower than a rest, and it stays. */
export const FIRE_MS = 620
export const FIRE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'
/** Re-sync when the picture is this far from the clock (sleep, throttling). */
const DRIFT_TOLERANCE_MS = 1_500
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

export type RestClayProps = Readonly<{
  /** Rest left. Zero whenever there is no rest to show. */
  remainingMs: number
  targetMs: number
  /** False while paused: the level holds. */
  running: boolean
  /** The workout is saved: clay covers the page and holds. */
  fired?: boolean
}>

function transformAt(level: number) {
  return `translateY(${((1 - level) * 100).toFixed(3)}%)`
}

/** While any clay shows, the stage wears one color (see app.css). */
function setShowing(element: HTMLElement, showing: boolean) {
  if ('showing' in element.dataset === showing) return
  recolorAtOnce(() => {
    if (showing) element.dataset.showing = ''
    else delete element.dataset.showing
  })
}

type Move = Readonly<{
  animation: Animation
  lift: Animation | undefined
  durationMs: number
}>

function cancelMove(move: Move | null) {
  move?.animation.cancel()
  move?.lift?.cancel()
}

/** The level on screen right now, mid-animation included. */
function readLevel(element: HTMLElement) {
  const height = element.offsetHeight
  if (height === 0) return null
  const { transform } = getComputedStyle(element)
  if (!transform || transform === 'none') return 1
  const offset = Number(transform.replace(/^.*,\s*|\)$/g, ''))
  return Number.isFinite(offset) ? 1 - offset / height : null
}

/**
 * Rest, as a level of clay that covers the page and drains as time runs out.
 *
 * Plain layers blended over the page swap ground and figure exactly (see
 * timerStage.css), so nothing is drawn twice. The light theme needs a second
 * layer, which always follows the first. They move by transform alone, in a
 * single animation per rest, off the main thread, rather than one a second.
 * Every change (a new rest, ±10 seconds, undo, pause) starts from the level on
 * screen, so it can be interrupted at any point.
 */
export function RestClay({
  remainingMs,
  targetMs,
  running,
  fired = false,
}: RestClayProps) {
  const ref = useRef<HTMLDivElement>(null)
  const liftRef = useRef<HTMLDivElement>(null)
  const animationRef = useRef<Move | null>(null)
  const seedRef = useRef<string | null>(null)
  const level = fired
    ? 1
    : targetMs > 0
      ? Math.min(1, Math.max(0, remainingMs / targetMs))
      : 0
  const draining = running && !fired && level > 0
  const seed = fired ? 'fired' : `${draining}:${level > 0 ? targetMs : 0}`

  function hasDrifted(expectedMs: number) {
    const current = animationRef.current
    if (!current || current.animation.playState === 'idle') return true
    const elapsedMs = Number(current.animation.currentTime ?? 0)
    return (
      Math.abs(current.durationMs - elapsedMs - expectedMs) > DRIFT_TOLERANCE_MS
    )
  }

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return

    const shown = readLevel(element)
    // The resting position. Animations play over it.
    element.style.transform = transformAt(level)
    if (liftRef.current) liftRef.current.style.transform = transformAt(level)
    if (level > 0) setShowing(element, true)

    const firstPaint = seedRef.current === null
    if (seedRef.current === seed && !(draining && hasDrifted(remainingMs))) {
      return
    }
    seedRef.current = seed

    cancelMove(animationRef.current)
    animationRef.current = null
    if (typeof element.animate !== 'function') {
      if (level === 0) setShowing(element, false)
      return
    }
    const play = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = element.animate(keyframes, options)
      animationRef.current = {
        animation,
        lift: liftRef.current?.animate(keyframes, options),
        durationMs: Number(options.duration),
      }
      return animation
    }

    // Returning to a rest already under way shows its level; it does not rise.
    const from = firstPaint || shown === null ? level : shown

    if (level === 0 && (from <= 0.001 || prefersReducedMotion())) {
      setShowing(element, false)
      return
    }

    if (prefersReducedMotion()) {
      if (!draining) return
      play([{ transform: transformAt(level) }, { transform: transformAt(0) }], {
        duration: remainingMs,
        easing: `steps(${Math.max(1, Math.ceil(remainingMs / 1_000))})`,
        fill: 'forwards',
      })
      return
    }

    const settleMs = level > from ? RISE_MS : SETTLE_MS
    if (draining && remainingMs > settleMs) {
      play(
        [
          { transform: transformAt(from), easing: EASE_OUT },
          {
            transform: transformAt((remainingMs - settleMs) / targetMs),
            offset: settleMs / remainingMs,
            easing: 'linear',
          },
          { transform: transformAt(0) },
        ],
        { duration: remainingMs, fill: 'forwards' },
      )
    } else if (Math.abs(from - level) > 0.001) {
      const animation = play(
        [{ transform: transformAt(from) }, { transform: transformAt(level) }],
        fired
          ? { duration: FIRE_MS, easing: FIRE_EASING }
          : { duration: SETTLE_MS, easing: EASE_OUT },
      )
      if (level === 0) {
        void animation.finished.then(
          () => setShowing(element, false),
          // Cancelled: a newer level took over and owns the attribute.
          () => undefined,
        )
      }
    }
  })

  useLayoutEffect(() => () => cancelMove(animationRef.current), [])

  return (
    <>
      <div aria-hidden="true" data-rest-clay ref={ref} />
      <div aria-hidden="true" data-rest-clay-lift ref={liftRef} />
    </>
  )
}
