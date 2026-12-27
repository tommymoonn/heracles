<script lang="ts" module>
  const fullDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  const monthAndYear = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  })
  const longDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  const shortDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const LEVELS = [0, 1, 2, 3, 4]
  /** More strokes than this no longer fit a day on a phone. */
  const MAX_DAY_MARKS = 4
  const DAYS_BY_KEY: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  }
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import { formatClock } from '../../../shared/lib/duration'
  import { plural } from '../../../shared/lib/plural'
  import Button from '../../../shared/ui/Button.svelte'
  import Icon from '../../../shared/ui/Icon.svelte'
  import IconButton from '../../../shared/ui/IconButton.svelte'
  import { tip } from '../../../shared/ui/tips.svelte'
  import {
    dateFromKey,
    dateKeyOf,
    EMPTY_DAY,
    firstDayOf,
    groupByDay,
    monthOf,
    weeksOf,
  } from '../model/calendar'
  import type { RecordsListItem } from '../model/recordsList'
  import { appear, glide, vanish } from '../rowMotion'
  import MonthHeading from './MonthHeading.svelte'
  import SessionRow from './SessionRow.svelte'

  interface Props {
    /** Newest first. */
    rows: readonly RecordsListItem[]
    /** The day to start on instead of today. */
    initialDateKey: string | undefined
    onopen: (sessionId: string, selectedDateKey: string) => void
  }

  let { rows, initialDateKey, onopen }: Props = $props()

  const today = dateKeyOf(new Date())
  const currentMonth = monthOf(new Date())

  // svelte-ignore state_referenced_locally
  const start =
    initialDateKey && initialDateKey <= today ? initialDateKey : today
  let selectedKey = $state(start)
  /** The one day in the grid that Tab leads to. */
  let focusedKey = $state(start)
  let month = $state(monthOf(dateFromKey(start)))

  let grid: HTMLElement
  let selectedDayPane: HTMLElement

  const days = $derived(groupByDay(rows))
  const selectedRows = $derived((days.get(selectedKey) ?? EMPTY_DAY).rows)
  const monthRows = $derived(
    rows.filter((row) => monthOf(new Date(row.startedAtMs)) === month),
  )

  async function focusDay(key: string) {
    focusedKey = key
    month = monthOf(dateFromKey(key))
    await tick()
    grid.querySelector<HTMLElement>(`[data-calendar-day="${key}"]`)?.focus()
  }

  function selectDay(key: string) {
    selectedKey = key
    void focusDay(key)
  }

  function moveFocus(event: KeyboardEvent, from: Date) {
    const offset = DAYS_BY_KEY[event.key]
    if (offset === undefined) return
    event.preventDefault()
    const next = new Date(from)
    next.setDate(next.getDate() + offset)
    const key = dateKeyOf(next)
    if (key <= today) void focusDay(key)
  }
</script>

<div data-records-calendar>
  <MonthHeading month={firstDayOf(month)} rows={monthRows}>
    {#snippet controls()}
      <div class="flex flex-none items-center gap-[5px]">
        <Button onclick={() => selectDay(today)} size="small" variant="quiet">
          Today
        </Button>
        <div class="contents" data-tip-group="top">
          <IconButton
            icon="chevron-left"
            iconSize={17}
            label="Previous month"
            onclick={() => month--}
          />
          <IconButton
            disabled={month >= currentMonth}
            icon="chevron-right"
            iconSize={17}
            label="Next month"
            onclick={() => month++}
          />
        </div>
      </div>
    {/snippet}
  </MonthHeading>
  <section aria-label="Calendar activity" data-calendar-activity>
    <div
      class="flex min-h-[46px] items-center justify-between gap-3 text-[13px] min-[900px]:hidden"
    >
      <span class="min-w-0 flex-1">
        <strong class="font-semibold mobile-down:block">
          {shortDay.format(dateFromKey(selectedKey))}
        </strong><span
          class="ml-2 text-muted mobile-down:ml-0 mobile-down:text-xs"
        >
          {plural(selectedRows.length, 'saved session')}
        </span>
      </span>
      {#if selectedRows.length > 0}
        <Button
          onclick={() => {
            selectedDayPane.focus({ preventScroll: true })
            selectedDayPane.scrollIntoView({ block: 'nearest' })
          }}
          size="small"
          variant="quiet"
        >
          View {plural(selectedRows.length, 'session')}
          <Icon name="arrow-right" size={15} />
        </Button>
      {/if}
    </div>
    <div
      aria-hidden="true"
      class="grid grid-cols-7 border-b border-line pb-1.5"
    >
      {#each WEEKDAYS as weekday (weekday)}
        <span
          class="text-center text-xs leading-[30px] font-semibold text-muted"
        >
          {weekday}
        </span>
      {/each}
    </div>
    <div
      bind:this={grid}
      aria-label={monthAndYear.format(firstDayOf(month))}
      class="grid grid-cols-7 gap-1"
      data-tip-group="top"
      role="grid"
    >
      {#each weeksOf(month) as week, index (index)}
        <div class="contents" role="row">
          {#each week as date, weekday (dateKeyOf(date))}
            {const key = $derived(dateKeyOf(date))}
            {const day = $derived(days.get(key) ?? EMPTY_DAY)}
            {const isSelected = $derived(selectedKey === key)}
            {const isFuture = $derived(key > today)}
            <div
              aria-colindex={weekday + 1}
              aria-selected={isSelected}
              class="min-w-0"
              role="gridcell"
            >
              <button
                aria-label="{fullDate.format(date)}, {plural(
                  day.rows.length,
                  'session',
                )}, {formatClock(
                  day.workoutDurationMs,
                )} workout, activity level {day.level} of 4{isSelected
                  ? ', selected'
                  : ''}"
                aria-pressed={isSelected}
                class={[
                  'press enabled:active:bg-[color-mix(in_srgb,var(--text)_16%,var(--heat,transparent))] flex w-full flex-col items-center justify-center gap-[5px] rounded-control border border-transparent text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2 compact-down:text-[13px]',
                  {
                    'font-bold shadow-[inset_0_0_0_2px_var(--text)] forced-colors:border-[CanvasText]':
                      isSelected,
                    'hover:bg-raised': day.level === 0,
                    'font-normal': monthOf(date) !== month,
                    'underline decoration-2 underline-offset-[5px]':
                      key === today,
                    'cursor-not-allowed opacity-30': isFuture,
                  },
                ]}
                data-activity-level={day.level}
                data-calendar-day={key}
                data-outside-month={monthOf(date) === month ? undefined : ''}
                disabled={isFuture}
                onclick={() => selectDay(key)}
                onfocus={() => (focusedKey = key)}
                onkeydown={(event) => moveFocus(event, date)}
                tabindex={focusedKey === key ? 0 : -1}
                type="button"
                {@attach tip(() =>
                  isFuture
                    ? null
                    : {
                        label: `${shortDay.format(date)} · ${
                          day.rows.length === 0
                            ? 'No sessions'
                            : `${plural(day.rows.length, 'session')}, ${formatClock(day.workoutDurationMs)}`
                        }`,
                      },
                )}
              >
                <span>{date.getDate()}</span>
                <span aria-hidden="true" data-activity-marks>
                  {#each day.rows.slice(0, MAX_DAY_MARKS) as row (row.id)}
                    <span data-activity-marker></span>
                  {/each}
                </span>
              </button>
            </div>
          {/each}
        </div>
      {/each}
    </div>
    <div
      aria-hidden="true"
      class="mt-4 flex items-center justify-end gap-1.5 text-xs text-muted forced-colors:hidden"
    >
      Less
      {#each LEVELS as level (level)}
        <span
          class="size-3 rounded-[2px] border border-line"
          data-activity-level={level}
          data-calendar-swatch
        ></span>
      {/each}
      More
    </div>
  </section>
  <section
    bind:this={selectedDayPane}
    aria-label="Selected day"
    data-selected-day
    tabindex="-1"
  >
    <div aria-live="polite">
      <h2 class="text-section">
        {longDay.format(dateFromKey(selectedKey))}
      </h2>
      <p class="mt-1 mb-[14px] text-[13px] text-muted">
        {plural(selectedRows.length, 'saved session')}
      </p>
    </div>
    <!-- Focusable, so the keyboard can scroll it. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <ol
      aria-label="Saved sessions on selected day"
      data-session-list
      tabindex={selectedRows.length > 0 ? 0 : undefined}
    >
      <!-- Another day is another list: its rows do not move in. -->
      {#key selectedKey}
        {#each selectedRows as row (row.id)}
          <li animate:glide in:appear out:vanish>
            <SessionRow
              onopen={() => onopen(row.id, selectedKey)}
              {row}
              timeOnly
            />
          </li>
        {/each}
      {/key}
    </ol>
  </section>
</div>
