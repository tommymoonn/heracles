<!-- One large figure, one sentence, the set tally, and the controls. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import Numeral, { type TimerNumeral } from './Numeral.svelte'
  import SetTally from './SetTally.svelte'
  import './timerStage.css'

  interface Props {
    phase:
      'idle' | 'active' | 'rest' | 'overtime' | 'paused' | 'finishing' | 'saved'
    numeral: TimerNumeral
    /** Shown instead of the numeral. */
    figure?: Snippet | undefined
    /** One sentence under the numeral. */
    line: string
    /** The sentence is this screen's title, and takes the focus. */
    onlinemount?: (title: HTMLElement) => void
    /** Session time, shown while a workout is under way. */
    total?: string | undefined
    /** A second, quieter sentence in the tally's place. */
    note?: string
    /** Active time at which each set was completed; omitted before a workout. */
    completedAtMs?: readonly number[] | undefined
    showNextSet?: boolean
    error?: string | null
    controls?: Snippet | undefined
    adjustments?: Snippet
    primary: Snippet
    footer: Snippet
  }

  let {
    phase,
    numeral,
    figure,
    line,
    onlinemount,
    total,
    note,
    completedAtMs,
    showNextSet = false,
    error = null,
    controls,
    adjustments,
    primary,
    footer,
  }: Props = $props()

  /** Longer figures step down in size so every one spans the same width. */
  const scale = $derived.by(() => {
    const length =
      'time' in numeral ? numeral.time.length : `${numeral.set}`.length + 2
    return length <= 4 ? 'short' : length === 5 ? 'medium' : 'long'
  })
</script>

<section aria-label="Workout timer" data-phase={phase} data-timer-stage>
  <div data-stage-top>
    {#if total}
      <span class="tabular-nums">{total} total</span>
    {:else}
      <span aria-hidden="true" data-stage-brand>Heracles</span>
    {/if}
    <!-- Side by side, so their tooltips share one popup that slides. -->
    <div class="flex flex-none items-center gap-1" data-tip-group="bottom">
      {@render controls?.()}
    </div>
  </div>

  <div data-stage-center>
    {#if figure}
      {@render figure()}
    {:else}
      <h2 data-numeral-scale={scale} data-timer-clock tabindex="-1">
        <!-- One readable copy; the separate cells are hidden so no reader
             announces the time in fragments. -->
        <span class="sr-only">
          {'time' in numeral ? numeral.time : `Set ${numeral.set}`}
        </span>
        <Numeral {numeral} />
      </h2>
    {/if}
    <div data-stage-foot>
      {#if onlinemount}
        <h2 data-stage-line tabindex="-1" {@attach onlinemount}>{line}</h2>
      {:else}
        <p data-stage-line>{line}</p>
      {/if}
      {#if error}<p data-stage-error role="alert">{error}</p>{/if}
      <!-- Reserved before the first set, so nothing moves when it lands. -->
      <div data-stage-tally>
        {#if note}<p data-stage-note>{note}</p>{/if}
        {#if completedAtMs}
          <SetTally {completedAtMs} showNext={showNextSet} />
        {/if}
      </div>
    </div>
  </div>

  <div data-stage-actions>
    <!-- Both rows keep their height when empty: the primary action must not
         move under a thumb between phases. -->
    <div data-stage-row="adjust">{@render adjustments?.()}</div>
    <div data-stage-primary>{@render primary()}</div>
    <div data-stage-row="footer">{@render footer()}</div>
  </div>
</section>
