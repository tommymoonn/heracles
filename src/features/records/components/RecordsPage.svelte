<script lang="ts" module>
  const monthAndYear = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  })
</script>

<script lang="ts">
  import { onMount } from 'svelte'
  import { plural } from '../../../shared/lib/plural'
  import Button from '../../../shared/ui/Button.svelte'
  import Icon from '../../../shared/ui/Icon.svelte'
  import SegmentedControl from '../../../shared/ui/SegmentedControl.svelte'
  import SetTally from '../../workout/components/SetTally.svelte'
  import {
    buildRecordsListItems,
    type RecordsListItem,
  } from '../model/recordsList'
  import type { RecordsOrigin, RecordsReturn } from '../recordsOrigin'
  import { appear, glide, vanish } from '../rowMotion'
  import type { SavedSessions } from '../savedSessions.svelte'
  import CalendarView from './CalendarView.svelte'
  import MonthHeading from './MonthHeading.svelte'
  import SessionRow from './SessionRow.svelte'
  import './records.css'

  interface Props {
    sessions: SavedSessions
    /** The place in Records to come back to, after a session was open. */
    returnTo: RecordsReturn | null
    /** The scroll position that belongs to it, given once. */
    takeScroll: () => number | null
    onopensession: (sessionId: string, origin: RecordsOrigin) => void
    onstartworkout: () => void
  }

  let { sessions, returnTo, takeScroll, onopensession, onstartworkout }: Props =
    $props()

  // svelte-ignore state_referenced_locally
  let representation = $state(returnTo?.representation ?? 'list')
  let failed = $state(false)

  let page: HTMLElement
  let title: HTMLElement
  let returned = false

  const rows = $derived(sessions.all && buildRecordsListItems(sessions.all))
  const months = $derived.by(() => {
    const byName = new Map<string, RecordsListItem[]>()
    for (const row of rows ?? []) {
      const name = monthAndYear.format(row.startedAtMs)
      const monthRows = byName.get(name)
      if (monthRows) monthRows.push(row)
      else byName.set(name, [row])
    }
    return [...byName]
  })

  async function load() {
    failed = false
    try {
      await sessions.load()
    } catch {
      failed = true
    }
  }

  onMount(() => void load())

  // Before the page is painted, so it never shows from the wrong place.
  $effect(() => {
    if (!rows || !returnTo) return
    const row = page.querySelector<HTMLElement>(
      `[data-session-id="${CSS.escape(returnTo.restoreFocusSessionId)}"]`,
    )
    if (!returned) {
      returned = true
      ;(row ?? title).focus()
      // The focus above has scrolled to its row.
      const scroll = takeScroll()
      if (scroll !== null) window.scrollTo(0, scroll)
    } else if (!row && document.activeElement === document.body) {
      // The session was gone from storage, and its row took the focus along.
      title.focus()
    }
  })
</script>

<section
  bind:this={page}
  aria-labelledby="records-title"
  class="min-w-0"
  data-records
>
  <header data-page-top>
    <h1 bind:this={title} id="records-title" tabindex="-1">Records</h1>
    <SegmentedControl
      name="records-representation"
      bind:value={representation}
      label="Records representation"
      options={[
        { value: 'list', label: 'Recent' },
        { value: 'calendar', label: 'Calendar' },
      ]}
    />
  </header>
  <section aria-label="Records content" class="min-w-0">
    {#if sessions.unreadable > 0}
      <p class="mb-6 text-sm text-muted" role="status">
        {plural(sessions.unreadable, 'session')} could not be read and
        {sessions.unreadable === 1 ? 'is' : 'are'} not shown. Nothing was deleted.
      </p>
    {/if}
    {#if failed}
      <div class="py-6" role="alert">
        <h2 class="text-[22px] font-semibold tracking-[-0.02em]">
          Records could not be loaded
        </h2>
        <p class="mt-2 max-w-[62ch] text-sm leading-relaxed text-muted">
          Unable to load completed sessions. Your saved data has not been
          changed.
        </p>
        <div class="mt-5 flex flex-wrap gap-2">
          <Button onclick={load} variant="primary">Retry loading</Button>
          <Button onclick={onstartworkout}>Open Timer</Button>
        </div>
      </div>
    {:else if !rows}
      <div data-loading role="status">
        <!-- Same geometry as the loaded list so nothing moves when the
             sessions arrive. -->
        <p class="sr-only">Loading local records…</p>
        <div aria-hidden="true" data-records-month>
          <div data-month-heading>
            <div class="w-[70%] rounded-[4px] bg-raised" data-month-name>
              &nbsp;
            </div>
            <div data-month-line>
              <div class="h-3 w-32 rounded-[2px] bg-raised"></div>
            </div>
          </div>
          <ol data-session-list>
            {#each { length: 5 }, index (index)}
              <li class="space-y-5 py-[22px]">
                <div class="h-3 w-[38%] rounded-[2px] bg-raised"></div>
                <div class="h-6 w-[60%] rounded-[2px] bg-raised"></div>
              </li>
            {/each}
          </ol>
        </div>
      </div>
    {:else if rows.length === 0}
      <div>
        <h2 data-records-statement>No sessions yet.</h2>
        <!-- The stroke the first set will cut. -->
        <span aria-hidden="true" data-saved-tally>
          <SetTally completedAtMs={[]} showNext />
        </span>
        <p class="mt-6 max-w-[44ch] text-[15px] leading-relaxed text-muted">
          Every set you finish cuts a mark like this one. Saved workouts keep
          theirs here, on this device.
        </p>
        <Button class="mt-5" onclick={onstartworkout} variant="primary">
          Start a workout
          <Icon name="arrow-right" size={16} />
        </Button>
      </div>
    {:else if representation === 'calendar'}
      <CalendarView
        initialDateKey={returnTo?.representation === 'calendar'
          ? returnTo.selectedDateKey
          : undefined}
        onopen={(sessionId, selectedDateKey) =>
          onopensession(sessionId, {
            representation: 'calendar',
            selectedDateKey,
          })}
        {rows}
      />
    {:else}
      <section aria-label="Completed sessions" data-records-months>
        {#each months as [name, monthRows] (name)}
          <div data-records-month animate:glide in:appear out:vanish>
            <MonthHeading
              month={new Date(monthRows[0]?.startedAtMs ?? 0)}
              rows={monthRows}
            />
            <ol aria-label={name} data-session-list>
              {#each monthRows as row (row.id)}
                <li animate:glide in:appear out:vanish>
                  <SessionRow
                    onopen={() =>
                      onopensession(row.id, { representation: 'list' })}
                    {row}
                  />
                </li>
              {/each}
            </ol>
          </div>
        {/each}
      </section>
    {/if}
  </section>
</section>
