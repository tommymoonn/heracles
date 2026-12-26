<!--
  The workout's own mark: one chiselled stroke per completed set. A set that is
  completed while the tally is on screen is cut in from the top; strokes that
  were already there render still.
-->
<script lang="ts">
  import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'
  import { SETS_PER_ROW, strokeStep, STROKE_WIDTH } from '../model/tallyLayout'
  import './setTally.css'

  interface Props {
    /** Active time at which each set was completed, oldest first. */
    completedAtMs: readonly number[]
    /** Faint stroke for the set that comes next. */
    showNext?: boolean
    /** Index of a set to point out: the other strokes step back. */
    pointedSet?: number | null
  }

  let { completedAtMs, showNext = false, pointedSet = null }: Props = $props()

  const CUT_MS = 200
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
  const STROKE = 'polygon(0 0, 100% 4%, 68% 100%, 34% 97%)'
  const STROKE_UNCUT = 'polygon(0 0, 100% 4%, 96% 6%, 4% 4%)'

  let root: HTMLElement
  let previousCount: number | null = null

  const count = $derived(completedAtMs.length)
  const total = $derived(count + (showNext ? 1 : 0))
  const rows = $derived(Math.ceil(total / SETS_PER_ROW))

  function gapBefore(index: number) {
    return index % SETS_PER_ROW === 0
      ? 0
      : strokeStep(completedAtMs, index) - STROKE_WIDTH
  }

  $effect(() => {
    const isNewSet = previousCount !== null && count === previousCount + 1
    previousCount = count
    if (!isNewSet) return

    const strokes = root.querySelectorAll('[data-stroke="done"]')
    strokes[count - 1]?.animate(
      prefersReducedMotion()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ clipPath: STROKE_UNCUT }, { clipPath: STROKE }],
      { duration: CUT_MS, easing: EASE_OUT },
    )
  })
</script>

<div
  bind:this={root}
  aria-label={count === 0
    ? 'No sets done yet'
    : `${count} ${count === 1 ? 'set' : 'sets'} done`}
  data-rows={rows}
  data-set-tally
  role="img"
>
  {#each { length: rows }, row}
    <span data-tally-row>
      {#each { length: Math.min(SETS_PER_ROW, total - row * SETS_PER_ROW) }, offset}
        {const index = $derived(row * SETS_PER_ROW + offset)}
        <span
          style:--gap={gapBefore(index).toFixed(1)}
          data-faded={pointedSet !== null && pointedSet !== index
            ? ''
            : undefined}
          data-stroke={index < count ? 'done' : 'next'}
        ></span>
      {/each}
    </span>
  {/each}
</div>
