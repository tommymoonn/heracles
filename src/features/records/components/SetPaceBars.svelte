<!-- The workout's pace: one bar per set, as long as it took to come around. -->
<script lang="ts">
  import { formatClock } from '../../../shared/lib/duration'
  import type { SetGaps } from '../model/setGaps'

  interface Props {
    pace: SetGaps
    /** The set under the pointer, so its mark can be pointed out. */
    onpointat: (setIndex: number | null) => void
  }

  let { pace, onpointat }: Props = $props()

  /** The last bar starts this long after the first, however many there are. */
  const ENTRANCE_SPREAD_MS = 220

  const step = $derived(ENTRANCE_SPREAD_MS / Math.max(1, pace.gaps.length - 1))
</script>

<div data-pace>
  <h2 class="sr-only">Sets</h2>
  <p data-pace-key>
    {#if pace.gaps.length > 1}
      <span data-kind="rest">
        Planned rest{pace.restTargetMs === null
          ? ''
          : `, ${formatClock(pace.restTargetMs)}`}
      </span>
    {/if}
    <span data-kind="set">
      {pace.gaps.length > 1 ? 'The set, and any extra rest' : 'The set'}
    </span>
  </p>
  <ol aria-label="Time between sets" onpointerleave={() => onpointat(null)}>
    {#each pace.gaps as gap, index (gap.setNumber)}
      <!-- Not on enter: a page that opens under a resting pointer would start
           with a set pointed out. -->
      <li
        onpointerdown={() => onpointat(index)}
        onpointermove={() => onpointat(index)}
      >
        <span data-pace-set>
          <span class="sr-only">Set</span>
          {gap.setNumber}
        </span>
        <span
          style:--after={gap.restOfGapShare}
          style:--delay="{Math.round(index * step)}ms"
          style:--rest={gap.restShare}
          aria-hidden="true"
          data-cut-short={gap.cutShort ? '' : undefined}
          data-pace-bar
        >
          {#if gap.restShare > 0}<span data-kind="rest"></span>{/if}
          {#if gap.restOfGapShare > 0}<span data-kind="set"></span>{/if}
        </span>
        <span data-pace-time>
          <span class="sr-only">{index === 0 ? 'done at' : 'done after'}</span>
          {formatClock(gap.gapMs)}
        </span>
      </li>
    {/each}
  </ol>
</div>
