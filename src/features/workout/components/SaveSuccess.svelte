<!-- The page turns to clay and the workout's marks are cut into it, large. -->
<script lang="ts" module>
  /** Where the review showed the duration, to stay until clay covers it. */
  export type SavedFrom = Readonly<{ top: number; left: number; size: string }>
</script>

<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'
  import Button from '../../../shared/ui/Button.svelte'
  import { tallySize } from '../model/tallyLayout'
  import Numeral from './Numeral.svelte'
  import { FIRE_EASING, FIRE_MS } from './RestClay.svelte'
  import SetTally from './SetTally.svelte'
  import TimerStage from './TimerStage.svelte'

  interface Props {
    sessionId: string
    duration: string
    completedAtMs: readonly number[]
    from: SavedFrom | null
    controls: Snippet
    onstartnew: () => void
    onview: () => void
  }

  let {
    sessionId,
    duration,
    completedAtMs,
    from,
    controls,
    onstartnew,
    onview,
  }: Props = $props()

  /** The clay is nearly up when the first mark is cut. */
  const FIRST_CUT_MS = 330
  const CUT_MS = 300
  /** Many sets are cut faster, so the last one never keeps anyone waiting. */
  const CUT_STEP_MS = 55
  const ALL_CUTS_MS = 600
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
  const UNCUT = 'polygon(0 0, 100% 0, 100% 0, 0 0)'
  const CUT = 'polygon(0 0, 100% 4%, 68% 100%, 34% 97%)'

  let number = $state<HTMLElement>()
  let marks = $state<HTMLElement>()

  const setCount = $derived(completedAtMs.length)
  const size = $derived(tallySize(completedAtMs))

  onMount(() => {
    if (!number || prefersReducedMotion()) return

    // The clip follows the clay's edge: same distance, easing, and start.
    const { bottom } = number.getBoundingClientRect()
    const edgeAt = (y: number) => `inset(-20% -5% ${bottom - y}px -5%)`
    number.animate(
      { clipPath: [edgeAt(window.innerHeight), edgeAt(0)] },
      { duration: FIRE_MS, easing: FIRE_EASING, fill: 'forwards' },
    )

    const strokes = marks?.querySelectorAll('[data-stroke]') ?? []
    const step = Math.min(
      CUT_STEP_MS,
      ALL_CUTS_MS / Math.max(1, strokes.length),
    )
    strokes.forEach((stroke, index) => {
      stroke.animate(
        { clipPath: [UNCUT, CUT] },
        {
          delay: FIRST_CUT_MS + index * step,
          duration: CUT_MS,
          easing: EASE_OUT,
          fill: 'backwards',
        },
      )
    })
  })
</script>

{#snippet savedMarks()}
  <div
    bind:this={marks}
    style:--marks-height={size.height}
    style:--marks-width={size.width}
    data-saved-marks
  >
    <SetTally {completedAtMs} />
  </div>
{/snippet}

<div data-saved-entrance={from ? '' : undefined} data-session-id={sessionId}>
  <span aria-hidden="true" data-session-ground></span>
  {#if from}
    <div
      bind:this={number}
      style:font-size={from.size}
      style:left="{from.left}px"
      style:top="{from.top}px"
      aria-hidden="true"
      data-saved-number
    >
      <Numeral numeral={{ time: duration }} />
    </div>
  {/if}
  <TimerStage
    {controls}
    figure={setCount > 0 ? savedMarks : undefined}
    line={setCount === 0
      ? 'Workout saved'
      : `${setCount} ${setCount === 1 ? 'set' : 'sets'} done`}
    note="{duration}, saved to Records"
    numeral={{ time: duration }}
    onlinemount={(title) => title.focus({ preventScroll: true })}
    phase="saved"
  >
    {#snippet primary()}
      <Button onclick={onview} variant="primary">View workout</Button>
    {/snippet}
    {#snippet footer()}
      <Button onclick={onstartnew}>New workout</Button>
    {/snippet}
  </TimerStage>
</div>
