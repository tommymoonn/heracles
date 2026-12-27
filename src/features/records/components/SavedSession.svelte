<script lang="ts" module>
  const fullDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  /** Longer figures step down in size so every one spans the same width. */
  function figureScale({ length }: string) {
    return length <= 4 ? 'short' : length === 5 ? 'medium' : 'long'
  }
</script>

<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { toast } from 'svelte-sonner'
  import { loadSession } from '../../../storage/workoutStorage'
  import { formatClock } from '../../../shared/lib/duration'
  import { plural } from '../../../shared/lib/plural'
  import BlockingConfirmation from '../../../shared/ui/BlockingConfirmation.svelte'
  import Button from '../../../shared/ui/Button.svelte'
  import Icon from '../../../shared/ui/Icon.svelte'
  import { preferences } from '../../settings/preferences.svelte'
  import SetTally from '../../workout/components/SetTally.svelte'
  import { tallySize } from '../../workout/model/tallyLayout'
  import type { CompletedWorkoutState } from '../../workout/model/workoutState'
  import { getActiveDurationMs } from '../../workout/model/workoutTiming'
  import { buildSetGaps } from '../model/setGaps'
  import { describeSetPace } from '../model/setPace'
  import SetPaceBars from './SetPaceBars.svelte'
  import './records.css'

  interface Props {
    sessionId: string
    /** Shown at once while the session is read again. */
    cached: CompletedWorkoutState | undefined
    fromCalendar: boolean
    deleteSession: (session: CompletedWorkoutState) => Promise<void>
    onback: () => void
    ondeleted: () => void
  }

  let {
    sessionId,
    cached,
    fromCalendar,
    deleteSession,
    onback,
    ondeleted,
  }: Props = $props()

  const DELETE_FAILED = 'Unable to delete this saved session. Try again.'

  /** Undefined until it is read, null once it turns out to be gone. */
  // svelte-ignore state_referenced_locally
  let saved = $state.raw<CompletedWorkoutState | null | undefined>(cached)
  let failed = $state(false)
  let confirming = $state(false)
  let deleting = $state(false)
  let deleteError = $state<string | null>(null)
  let pointedSet = $state<number | null>(null)

  let title: HTMLElement
  let deleteButton = $state<HTMLButtonElement>()
  let left = false

  const summary = $derived.by(() => {
    if (!saved) return null
    const { sets, startedAtMs } = saved.session
    const completedAtMs = sets.map((set) => set.activeElapsedAtCompletionMs)
    return {
      startedAtMs,
      duration: formatClock(getActiveDurationMs(saved, saved.finishedAtMs)),
      completedAtMs,
      size: tallySize(completedAtMs),
      pace: describeSetPace(completedAtMs),
      gaps: buildSetGaps(sets),
    }
  })
  const origin = $derived(fromCalendar ? 'Calendar' : 'Records')

  onMount(() => {
    title.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    void load()
    return () => (left = true)
  })

  async function load() {
    failed = false
    try {
      saved = await loadSession(sessionId)
    } catch {
      failed = true
    }
  }

  async function performDelete() {
    if (!saved) return
    deleting = true
    deleteError = null
    try {
      await deleteSession(saved)
      // Whoever went elsewhere meanwhile is not taken back.
      if (!left) ondeleted()
    } catch {
      deleting = false
      if (confirming) deleteError = DELETE_FAILED
      else toast.error(DELETE_FAILED)
    }
  }

  async function cancelDelete() {
    deleteError = null
    confirming = false
    await tick()
    deleteButton?.focus()
  }
</script>

<section
  aria-labelledby="saved-session-title"
  class="min-w-0"
  data-session-id={sessionId}
>
  <header data-page-top>
    <Button
      aria-label="Back to {origin}"
      class="-ml-[11px]"
      onclick={onback}
      size="small"
      variant="quiet"
    >
      <Icon name="arrow-left" size={16} />
      Back to {origin}
    </Button>
    <h1
      bind:this={title}
      class="sr-only"
      id="saved-session-title"
      tabindex="-1"
    >
      Saved session
    </h1>
    {#if summary && !failed}
      <Button
        bind:element={deleteButton}
        disabled={deleting}
        onclick={() => {
          if (preferences.settings.confirmLowRiskDestructiveActions) {
            confirming = true
          } else void performDelete()
        }}
        size="small"
        variant="danger"
      >
        Delete session
      </Button>
    {/if}
  </header>
  {#if failed}
    <div class="py-6">
      <p class="text-[15px]" role="alert">Unable to load this saved session.</p>
      <Button class="mt-4" onclick={load}>Retry</Button>
    </div>
  {:else if saved === undefined}
    <p class="py-6 text-sm text-muted" data-loading role="status">
      Loading saved session.
    </p>
  {:else if !summary}
    <p class="py-6" role="alert">This saved session is no longer available.</p>
  {:else}
    {const setCount = $derived(summary.completedAtMs.length)}
    <div data-saved-session>
      <div data-saved-summary>
        <span aria-hidden="true" data-session-ground></span>
        <div data-session-content>
          <div>
            <p
              data-figure-scale={figureScale(summary.duration)}
              data-saved-figure
            >
              <span class="sr-only">Workout duration</span>
              {summary.duration}
            </p>
            <p data-saved-line>{plural(setCount, 'set')}</p>
            <p class="mt-1 text-[15px]">
              {fullDate.format(summary.startedAtMs)}
            </p>
          </div>
          {#if setCount > 0}
            <div
              style:--marks-height={summary.size.height}
              style:--marks-width={summary.size.width}
              data-saved-tally
            >
              <SetTally completedAtMs={summary.completedAtMs} {pointedSet} />
            </div>
          {/if}
          {#if summary.pace}
            <p class="max-w-[40ch] text-[15px] leading-normal font-medium">
              {summary.pace}
            </p>
          {/if}
        </div>
      </div>
      {#if setCount > 0}
        <SetPaceBars
          onpointat={(set) => (pointedSet = set)}
          pace={summary.gaps}
        />
      {/if}
    </div>
  {/if}
</section>

{#if confirming}
  <BlockingConfirmation
    confirmLabel="Delete session"
    description="You can still undo it for a few seconds after."
    error={deleteError}
    oncancel={cancelDelete}
    onconfirm={performDelete}
    pending={deleting}
    pendingConfirmLabel="Deleting…"
    title="Delete saved session?"
  />
{/if}
