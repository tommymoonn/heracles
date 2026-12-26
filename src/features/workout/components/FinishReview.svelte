<script lang="ts">
  import type { Snippet } from 'svelte'
  import { formatClock } from '../../../shared/lib/duration'
  import Button from '../../../shared/ui/Button.svelte'
  import type { WorkoutActions } from '../workoutActions.svelte'
  import TimerStage from './TimerStage.svelte'

  interface Props {
    durationMs: number
    completedAtMs: readonly number[]
    actions: WorkoutActions
    controls: Snippet
    oncontinue: () => void
    onsave: () => Promise<unknown>
  }

  let {
    durationMs,
    completedAtMs,
    actions,
    controls,
    oncontinue,
    onsave,
  }: Props = $props()

  /** Saving is nearly always instant; naming it then would only flash. */
  const SAVING_LABEL_DELAY_MS = 300

  let saving = $state(false)

  const sets = $derived.by(() => {
    const count = completedAtMs.length
    return count === 0 ? 'No sets' : `${count} ${count === 1 ? 'set' : 'sets'}`
  })

  async function save() {
    const label = setTimeout(() => (saving = true), SAVING_LABEL_DELAY_MS)
    await onsave()
    clearTimeout(label)
    saving = false
  }
</script>

<TimerStage
  {completedAtMs}
  {controls}
  error={actions.confirming ? null : actions.error}
  line="{sets}. Save this workout?"
  numeral={{ time: formatClock(durationMs) }}
  onlinemount={(title) => title.focus()}
  phase="finishing"
>
  {#snippet primary()}
    <Button disabled={actions.pending} onclick={save} variant="primary">
      {saving ? 'Saving…' : 'Save workout'}
    </Button>
  {/snippet}
  {#snippet footer()}
    <Button disabled={actions.pending} onclick={oncontinue}>Keep going</Button>
  {/snippet}
</TimerStage>
