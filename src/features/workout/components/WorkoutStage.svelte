<!-- The stage from the start screen through every set, rest, and pause. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import { formatClock, formatCountdown } from '../../../shared/lib/duration'
  import Button from '../../../shared/ui/Button.svelte'
  import { preferences } from '../../settings/preferences.svelte'
  import type {
    IdleWorkoutState,
    LiveWorkoutState,
    PausedWorkoutState,
  } from '../model/workoutState'
  import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
  import type { WorkoutRuntime } from '../runtime/workoutRuntime.svelte'
  import type { WorkoutActions } from '../workoutActions.svelte'
  import type { TimerNumeral } from './Numeral.svelte'
  import TimerStage from './TimerStage.svelte'

  interface Props {
    workout: IdleWorkoutState | LiveWorkoutState | PausedWorkoutState
    now: number
    runtime: WorkoutRuntime
    actions: WorkoutActions
    completedAtMs: readonly number[]
    controls: Snippet
    ondiscard: () => void
    onannounce: (message: string) => void
  }

  let {
    workout,
    now,
    runtime,
    actions,
    completedAtMs,
    controls,
    ondiscard,
    onannounce,
  }: Props = $props()

  const REST_ADJUSTMENT_MS = 10_000
  /** The buttons stop here; Settings still accepts any length. */
  const MIN_REST_TARGET_MS = 10_000
  const phases = {
    idle: 'idle',
    'active-set': 'active',
    resting: 'rest',
    'resting-overtime': 'overtime',
    paused: 'paused',
  } as const
  /** Keys pressed on these already mean something else. */
  const SPACE_OWNERS =
    'a, button, input, select, textarea, [role="menu"], [contenteditable]'

  let primaryButton = $state<HTMLButtonElement>()

  const phase = $derived(phases[workout.status])
  const isLive = $derived(phase !== 'idle' && phase !== 'paused')
  const restTargetMs = $derived(preferences.settings.defaultRestDurationMs)
  const rest = $derived(getRestTiming(workout, now))
  const nextSet = $derived(completedAtMs.length + 1)

  const numeral = $derived.by((): TimerNumeral => {
    if (phase === 'idle') return { time: formatClock(restTargetMs) }
    if (rest && rest.remainingMs > 0) {
      return { time: formatCountdown(rest.remainingMs) }
    }
    return { set: nextSet }
  })

  const line = $derived.by(() => {
    if (phase === 'idle') return 'rest between sets'
    if (phase === 'paused') return 'Paused'
    if (!rest) return 'First set. Go.'
    return rest.remainingMs > 0
      ? `then set ${nextSet}`
      : `Go. Rest ended ${formatClock(rest.overtimeMs)} ago`
  })

  const pause = {
    text: 'Pause',
    label: 'Pause workout',
    onclick: () => actions.send({ type: 'workoutPaused', atMs: Date.now() }),
  }
  const finish = {
    text: 'Finish',
    label: 'Finish workout',
    onclick: () => actions.send({ type: 'finishRequested', atMs: Date.now() }),
  }
  const discard = {
    text: 'Discard',
    label: undefined,
    variant: 'danger' as const,
    onclick: () => ondiscard(),
  }
  const footerActions = $derived(
    phase === 'idle' ? [] : isLive ? [pause, finish] : [finish, discard],
  )

  /** Longer or shorter: this rest, or before a workout, every rest. */
  function adjustRest(deltaMs: number) {
    if (phase !== 'idle') {
      void actions.send({
        type: 'restTargetAdjusted',
        atMs: Date.now(),
        deltaMs,
      })
      return
    }
    const nextMs = Math.max(MIN_REST_TARGET_MS, restTargetMs + deltaMs)
    try {
      preferences.update({ defaultRestDurationMs: nextMs })
      actions.error = null
      onannounce(`Rest between sets: ${formatClock(nextMs)}.`)
    } catch {
      actions.error = 'Unable to save your rest length. Try again.'
    }
  }

  function completeSet() {
    runtime.primeRestAlert()
    void actions.send({
      type: 'setCompleted',
      atMs: Date.now(),
      setId: crypto.randomUUID(),
      restTargetMs,
    })
  }

  function advance() {
    if (phase === 'idle') {
      void actions.send({
        type: 'workoutStarted',
        atMs: Date.now(),
        sessionId: crypto.randomUUID(),
      })
    } else if (phase === 'paused') {
      void actions.send({ type: 'workoutResumed', atMs: Date.now() })
    } else completeSet()
  }

  function handleKey(event: KeyboardEvent) {
    if (!isLive || event.key !== ' ' || event.repeat) return
    if (event.defaultPrevented) return
    if (event.ctrlKey || event.altKey || event.metaKey) return
    if (event.target instanceof Element && event.target.closest(SPACE_OWNERS)) {
      return
    }
    if (document.querySelector('dialog[open]')) return
    // The timer stays on the page, hidden, while Settings is open.
    if (!primaryButton?.checkVisibility()) return

    event.preventDefault()
    completeSet()
  }
</script>

<svelte:window onkeydown={handleKey} />

<TimerStage
  completedAtMs={phase === 'idle' ? undefined : completedAtMs}
  controls={phase === 'idle' ? undefined : controls}
  error={actions.confirming ? null : actions.error}
  {line}
  {numeral}
  {phase}
  showNextSet
  total={phase === 'idle'
    ? undefined
    : formatClock(getActiveDurationMs(workout, now))}
>
  {#snippet adjustments()}
    {#if phase === 'idle' || phase === 'rest'}
      <Button
        disabled={actions.pending ||
          (phase === 'idle'
            ? restTargetMs <= MIN_REST_TARGET_MS
            : rest?.targetMs === 0)}
        onclick={() => adjustRest(-REST_ADJUSTMENT_MS)}
      >
        −10 sec
      </Button>
      <Button
        disabled={actions.pending}
        onclick={() => adjustRest(REST_ADJUSTMENT_MS)}
      >
        +10 sec
      </Button>
    {:else if runtime.alertRepeating}
      <Button
        onclick={() => {
          runtime.stopRestAlert()
          primaryButton?.focus()
        }}
      >
        Stop alert
      </Button>
    {/if}
  {/snippet}

  {#snippet primary()}
    <!-- One button through every phase, so a press is felt to its end. -->
    <Button
      bind:element={primaryButton}
      aria-keyshortcuts={isLive ? 'Space' : undefined}
      aria-label={phase === 'paused' ? 'Resume workout' : undefined}
      disabled={actions.pending}
      onclick={advance}
      variant="primary"
    >
      {#if phase === 'idle'}
        Start workout
      {:else if phase === 'paused'}
        Resume
      {:else}
        Set {nextSet} done
        <span aria-hidden="true" data-stage-shortcut>Space</span>
      {/if}
    </Button>
  {/snippet}

  {#snippet footer()}
    <!-- Kept by position rather than by name, for the same reason. -->
    <!-- eslint-disable-next-line svelte/require-each-key -->
    {#each footerActions as action}
      <Button
        aria-label={action.label}
        disabled={actions.pending}
        onclick={() => void action.onclick()}
        variant={'variant' in action ? action.variant : 'standard'}
      >
        {action.text}
      </Button>
    {/each}
  {/snippet}
</TimerStage>
