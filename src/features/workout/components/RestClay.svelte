<!--
  Rest, as a level of clay that covers the page and drains as time runs out.

  Plain layers blended over the page swap ground and figure exactly (see
  timerStage.css), so nothing is drawn twice. The light theme needs a second
  layer, which always follows the first. They move by transform alone, in a
  single animation per rest, off the main thread, rather than one a second.
  Every change (a new rest, ±10 seconds, undo, pause) starts from the level on
  screen, so it can be interrupted at any point.
-->
<script lang="ts" module>
  /** Saving a workout: slower than a rest, and it stays. */
  export const FIRE_MS = 620
  export const FIRE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'
</script>

<script lang="ts">
  import { recolorAtOnce } from '../../../shared/lib/recolorAtOnce'
  import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'

  interface Props {
    /** Rest left. Zero whenever there is no rest to show. */
    remainingMs: number
    targetMs: number
    /** False while paused: the level holds. */
    running: boolean
    /** The workout is saved: clay covers the page and holds. */
    fired: boolean
  }

  let { remainingMs, targetMs, running, fired }: Props = $props()

  const RISE_MS = 400
  const SETTLE_MS = 240
  /** Re-sync when the picture is this far from the clock (sleep, throttling). */
  const DRIFT_TOLERANCE_MS = 1_500
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

  let clay: HTMLElement
  let lift: HTMLElement
  /** The movement under way on both layers, or the last one. */
  let moving: Animation[] = []
  let movingMs = 0
  /** What the movement was for; a tick of the clock does not change it. */
  let movedFor: string | null = null

  const level = $derived(
    fired
      ? 1
      : targetMs > 0
        ? Math.min(1, Math.max(0, remainingMs / targetMs))
        : 0,
  )
  const draining = $derived(running && !fired && level > 0)

  function transformAt(at: number) {
    return `translateY(${((1 - at) * 100).toFixed(3)}%)`
  }

  /** The level on screen right now, mid-animation included. */
  function readLevel() {
    const height = clay.offsetHeight
    if (height === 0) return null
    const { transform } = getComputedStyle(clay)
    return 1 - new DOMMatrixReadOnly(transform).m42 / height
  }

  /** While any clay shows, the stage wears one color (see app.css). */
  function setShowing(showing: boolean) {
    if (clay.hasAttribute('data-showing') === showing) return
    recolorAtOnce(() => clay.toggleAttribute('data-showing', showing))
  }

  function hasDrifted() {
    const [animation] = moving
    if (!animation || animation.playState === 'idle') return true
    const leftMs = movingMs - Number(animation.currentTime ?? 0)
    return Math.abs(leftMs - remainingMs) > DRIFT_TOLERANCE_MS
  }

  function stop() {
    for (const animation of moving) animation.cancel()
    moving = []
  }

  function play(
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions & { duration: number },
  ) {
    moving = [clay, lift].map((layer) => layer.animate(keyframes, options))
    movingMs = options.duration
    return moving[0]
  }

  $effect(() => {
    const shown = readLevel()
    // The resting position. Animations play over it.
    clay.style.transform = lift.style.transform = transformAt(level)
    if (level > 0) setShowing(true)

    const firstPaint = movedFor === null
    const reason = fired ? 'fired' : `${draining}:${level > 0 ? targetMs : 0}`
    if (movedFor === reason && !(draining && hasDrifted())) return
    movedFor = reason
    stop()

    // Returning to a rest already under way shows its level; it does not rise.
    const from = firstPaint || shown === null ? level : shown
    const reduced = prefersReducedMotion()

    if (level === 0 && (from <= 0.001 || reduced)) {
      setShowing(false)
      return
    }

    if (reduced) {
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
      const settling = play(
        [{ transform: transformAt(from) }, { transform: transformAt(level) }],
        fired
          ? { duration: FIRE_MS, easing: FIRE_EASING }
          : { duration: SETTLE_MS, easing: EASE_OUT },
      )
      if (level > 0) return
      settling?.finished.then(
        () => setShowing(false),
        () => {
          // Cancelled: a newer level took over and owns the attribute.
        },
      )
    }
  })

  $effect(() => stop)
</script>

<div bind:this={clay} aria-hidden="true" data-rest-clay></div>
<div bind:this={lift} aria-hidden="true" data-rest-clay-lift></div>
