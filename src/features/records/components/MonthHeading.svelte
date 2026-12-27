<!-- The month as the one large figure on Records, and what it adds up to. -->
<script lang="ts" module>
  const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' })
  const monthAndYear = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  })

  /** "9h 40m" / "48m": a month's total at a glance. */
  function formatTotal(durationMs: number) {
    const minutes = Math.round(durationMs / 60_000)
    const hours = Math.floor(minutes / 60)
    return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import { plural } from '../../../shared/lib/plural'
  import type { RecordsListItem } from '../model/recordsList'

  interface Props {
    /** Any moment in the month. */
    month: Date
    rows: readonly RecordsListItem[]
    controls?: Snippet
  }

  let { month, rows, controls }: Props = $props()

  const summary = $derived.by(() => {
    const count = plural(rows.length, 'session')
    const year = month.getFullYear()
    // The year is only written out when it is not this one.
    const dated =
      year === new Date().getFullYear() ? count : `${count} in ${year}`
    const total = rows.reduce((sum, row) => sum + row.workoutDurationMs, 0)
    return rows.length > 0 ? `${dated}, ${formatTotal(total)}` : dated
  })
</script>

<div data-month-heading>
  <h2 data-month-name>
    <span class="sr-only">{monthAndYear.format(month)}</span>
    <span aria-hidden="true">{monthName.format(month)}</span>
  </h2>
  <div data-month-line>
    <p>{summary}</p>
    {@render controls?.()}
  </div>
</div>
