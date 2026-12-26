<!--
  The Timer: the stage for the phase the workout is in, the clay over it, and
  the dialogs it opens. The workout itself belongs to the runtime.
-->
<script lang="ts">
  import { tick } from 'svelte'
  import { formatClock } from '../../../shared/lib/duration'
  import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'
  import BlockingConfirmation from '../../../shared/ui/BlockingConfirmation.svelte'
  import Button from '../../../shared/ui/Button.svelte'
  import IconButton from '../../../shared/ui/IconButton.svelte'
  import OverflowMenu from '../../../shared/ui/OverflowMenu.svelte'
  import {
    canUndoLatestSet,
    getSessionLogRows,
    type SessionLogRow,
  } from '../model/currentSessionLog'
  import { announceWorkoutChange } from '../model/workoutAnnouncement'
  import { isLiveWorkoutState, type WorkoutState } from '../model/workoutState'
  import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
  import type { WorkoutRuntime } from '../runtime/workoutRuntime.svelte'
  import { keepScreenOn } from '../screenWakeLock.svelte'
  import { WorkoutActions, type RiskyAction } from '../workoutActions.svelte'
  import { createWorkoutClock } from '../workoutClock.svelte'
  import FinishReview from './FinishReview.svelte'
  import RestClay from './RestClay.svelte'
  import SaveSuccess, { type SavedFrom } from './SaveSuccess.svelte'
  import SetLog from './SetLog.svelte'
  import WorkoutStage from './WorkoutStage.svelte'

  interface Props {
    /** The same one for as long as the Timer is open. */
    runtime: WorkoutRuntime
    onopensession: (sessionId: string) => void
  }

  let { runtime, onopensession }: Props = $props()

  /** A forgotten workout must not keep the screen on all day. */
  const KEEP_AWAKE_MS = 10 * 60_000
  const PHASE_SWAP_MS = 180
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

  // svelte-ignore state_referenced_locally
  const actions = new WorkoutActions(runtime)
  const clock = createWorkoutClock(() => runtime.state)
  const workout = $derived(runtime.state)
  const rest = $derived(getRestTiming(workout, clock.now))
  const rows = $derived(getSessionLogRows(workout))
  const completedAtMs = $derived(
    rows.map((row) => row.completionElapsedMs).reverse(),
  )

  let frame: HTMLElement
  let setLog = $state<SetLog>()
  let setLogButton = $state<HTMLButtonElement>()
  let undoButton = $state<HTMLButtonElement>()
  let menuButton = $state<HTMLButtonElement>()

  let setLogOpen = $state(false)
  let savedFrom = $state.raw<SavedFrom | null>(null)
  let announcement = $state('')
  let previous: WorkoutState | null = null

  keepScreenOn(
    () =>
      isLiveWorkoutState(workout) &&
      (rest ? rest.overtimeMs : getActiveDurationMs(workout, clock.now)) <
        KEEP_AWAKE_MS,
  )

  $effect(() => {
    const before = previous
    previous = workout
    if (!before) return

    const message = announceWorkoutChange(before, workout, Date.now())
    if (message) announcement = message
    // Saving has its own change of scene, see SaveSuccess.
    if (before.status !== workout.status && workout.status !== 'completed') {
      playPhaseSwap()
    }
  })

  // The saved screen waits for the user. Leaving the Timer is an answer too:
  // coming back shows the start.
  $effect(() => () => {
    if (runtime.state.status !== 'completed') return
    runtime.dispatch({ type: 'completionAcknowledged' }).catch(() => {
      // The app is closing; there is no screen left to update.
    })
  })

  /**
   * When the phase changes, the figure means something different. It fades in
   * from a slight blur so the swap reads as one change rather than two
   * overlapping states.
   */
  function playPhaseSwap() {
    frame
      .querySelector('[data-numeral]')
      ?.animate(
        prefersReducedMotion()
          ? [{ opacity: 0.35 }, {}]
          : [{ opacity: 0.35, filter: 'blur(4px)' }, { filter: 'blur(0px)' }],
        { duration: PHASE_SWAP_MS, easing: EASE_OUT },
      )
  }

  async function focusClock() {
    await tick()
    frame.querySelector<HTMLElement>('[data-timer-clock]')?.focus()
  }

  async function closeSetLog() {
    setLogOpen = false
    await tick()
    // Undoing the only set removes the button; the clock takes focus instead.
    if (setLogButton) setLogButton.focus()
    else void focusClock()
  }

  /** The button that asked now names another set, or left with the workout. */
  function moveOnFrom(action: RiskyAction) {
    if (action.kind === 'discard' || !setLogOpen) void focusClock()
  }

  async function request(action: RiskyAction) {
    if (await actions.request(action)) moveOnFrom(action)
  }

  const requestDiscard = () => request({ kind: 'discard' })
  const requestUndo = ({ setId, setNumber }: SessionLogRow) =>
    request({ kind: 'undo', setId, setNumber })

  async function confirm(action: RiskyAction) {
    if (await actions.confirm()) moveOnFrom(action)
  }

  async function cancel(action: RiskyAction) {
    actions.cancel()
    await tick()
    if (action.kind === 'discard') menuButton?.focus()
    else if (setLog) setLog.focusUndo()
    else undoButton?.focus()
  }

  async function continueWorkout() {
    const next = await actions.send({
      type: 'finishCancelled',
      atMs: Date.now(),
    })
    if (next && isLiveWorkoutState(next)) void focusClock()
  }

  async function startNewWorkout() {
    if (await actions.send({ type: 'completionAcknowledged' })) {
      void focusClock()
    }
  }

  function save() {
    const number = frame.querySelector('[data-numeral]')
    if (number) {
      const { top, left } = number.getBoundingClientRect()
      savedFrom = { top, left, size: getComputedStyle(number).fontSize }
    }
    return actions.send(
      { type: 'sessionSaved' },
      'Unable to save workout. Your workout is still available.',
    )
  }
</script>

<!-- The log is reference, not something to act on mid-set, so it stays one tap
     away instead of sharing the screen with the clock. -->
{#snippet setLogControl()}
  {#if rows.length > 0}
    <IconButton
      bind:element={setLogButton}
      icon="list"
      label="Open set log"
      onclick={() => (setLogOpen = true)}
    />
  {/if}
{/snippet}

{#snippet controls()}
  {const latest = $derived(rows[0])}
  {#if latest && isLiveWorkoutState(workout)}
    <Button
      bind:element={undoButton}
      class="px-2.5"
      disabled={actions.pending}
      onclick={() => requestUndo(latest)}
      size="small"
      variant="quiet"
    >
      Undo set {latest.setNumber}
    </Button>
  {/if}
  {@render setLogControl()}
  <OverflowMenu
    bind:trigger={menuButton}
    disabled={actions.pending}
    items={[
      {
        label: 'Discard workout',
        onselect: requestDiscard,
        variant: 'danger',
      },
    ]}
    menuLabel="Workout actions"
    triggerLabel="More workout actions"
  />
{/snippet}

<!-- The navigation already names this page; the heading stays for assistive
     technology and gives the clock all the vertical room. -->
<h1 class="sr-only">Timer</h1>
<div bind:this={frame} class="w-full min-w-0">
  {#if workout.status === 'completed'}
    {const sessionId = $derived(workout.session.id)}
    <SaveSuccess
      {completedAtMs}
      controls={setLogControl}
      duration={formatClock(getActiveDurationMs(workout, clock.now))}
      from={savedFrom}
      onstartnew={startNewWorkout}
      onview={() => {
        // Leaving acknowledges the save; doing it here would show the start
        // screen for a moment first.
        onopensession(sessionId)
      }}
      {sessionId}
    />
  {:else if workout.status === 'finishing'}
    <FinishReview
      {actions}
      {completedAtMs}
      {controls}
      durationMs={getActiveDurationMs(workout, clock.now)}
      oncontinue={continueWorkout}
      onsave={save}
    />
  {:else}
    <WorkoutStage
      {actions}
      {completedAtMs}
      {controls}
      now={clock.now}
      onannounce={(message) => (announcement = message)}
      ondiscard={requestDiscard}
      {runtime}
      {workout}
    />
  {/if}
  <RestClay
    fired={workout.status === 'completed'}
    remainingMs={rest?.remainingMs ?? 0}
    running={workout.status === 'resting'}
    targetMs={rest?.targetMs ?? 0}
  />
</div>

{#if setLogOpen}
  <SetLog
    bind:this={setLog}
    canUndo={canUndoLatestSet(workout)}
    error={actions.confirming ? null : actions.error}
    onclose={closeSetLog}
    onundo={requestUndo}
    pending={actions.pending}
    {rows}
  />
{/if}

{#if actions.confirming}
  {const action = $derived(actions.confirming)}
  <BlockingConfirmation
    {...action.kind === 'undo'
      ? {
          title: 'Undo last set?',
          description: `This removes Set ${action.setNumber} and restores the workout to the state before it was completed.`,
          confirmLabel: 'Undo set',
          pendingConfirmLabel: 'Undoing…',
        }
      : {
          title: 'Discard workout?',
          description: 'The unfinished workout and its set log will be lost.',
          confirmLabel: 'Discard workout',
          pendingConfirmLabel: 'Discarding…',
        }}
    error={actions.error}
    oncancel={() => cancel(action)}
    onconfirm={() => confirm(action)}
    pending={actions.pending}
  />
{/if}

<div aria-atomic="true" aria-live="polite" class="sr-only" role="status">
  {announcement}
</div>
