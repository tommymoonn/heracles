<script lang="ts">
  import type { WorkoutStatus } from '../../features/workout/model/workoutStatus'
  import { tip } from '../../shared/ui/tips.svelte'

  interface Props {
    /** Null leaves the room it takes, so the header never shifts. */
    status: WorkoutStatus | null
    disabled: boolean
    onreturn: () => void
  }

  let { status, disabled, onreturn }: Props = $props()
</script>

<div
  class="flex w-[174px] min-w-[174px] items-center justify-end overflow-hidden font-mono whitespace-nowrap tabular-nums wide-down:w-[150px] wide-down:min-w-[150px] mobile-down:hidden"
>
  {#if status}
    <button
      aria-label={status.returnLabel}
      class="inline-flex w-full min-w-0 items-center justify-end gap-2 border-0 bg-transparent p-0 text-right text-[12px] font-bold text-warn transition-colors duration-[130ms] hover:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none"
      {disabled}
      onclick={onreturn}
      type="button"
      {@attach tip(() => ({
        label: status.text,
        detail: ' · Return to timer',
      }))}
    >
      <span
        aria-hidden="true"
        class="size-[7px] flex-none rounded-full bg-current"
      ></span>
      <span class="min-w-0 truncate font-mono">{status.text}</span>
    </button>
  {/if}
</div>
