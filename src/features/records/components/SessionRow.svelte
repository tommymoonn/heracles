<script lang="ts" module>
  const startedDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const startedTime = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
</script>

<script lang="ts">
  import { formatClock } from '../../../shared/lib/duration'
  import { plural } from '../../../shared/lib/plural'
  import SetTally from '../../workout/components/SetTally.svelte'
  import type { RecordsListItem } from '../model/recordsList'

  interface Props {
    row: RecordsListItem
    /** The day is already named above the row, so only the time is shown. */
    timeOnly?: boolean
    onopen: () => void
  }

  let { row, timeOnly = false, onopen }: Props = $props()

  const setCount = $derived(row.completedAtMs.length)
  const time = $derived(startedTime.format(row.startedAtMs))
  const day = $derived(startedDay.format(row.startedAtMs))
  const result = $derived(
    `${plural(setCount, 'set')}, ${formatClock(row.workoutDurationMs)}`,
  )
</script>

<button
  aria-label="{day}, {time}, {result} workout"
  data-session-id={row.id}
  data-session-row
  onclick={onopen}
  type="button"
>
  <span aria-hidden="true" data-session-ground></span>
  <span data-session-line>
    <time datetime={new Date(row.startedAtMs).toISOString()}>
      {#if timeOnly}
        <strong>{time}</strong>
      {:else}
        <strong>{day}</strong> <span class="text-muted">{time}</span>
      {/if}
    </time>
    <span data-session-result>{result}</span>
  </span>
  {#if setCount > 0}
    <span aria-hidden="true" data-session-tally>
      <SetTally completedAtMs={row.completedAtMs} />
    </span>
  {/if}
</button>
