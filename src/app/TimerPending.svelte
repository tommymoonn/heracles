<!-- In the Timer's place until this tab has the workout. -->
<script lang="ts">
  import Button from '../shared/ui/Button.svelte'

  interface Props {
    /** Another tab has it. */
    waiting: boolean
    failed: boolean
    onretry: () => void
    ontakeover: () => void
  }

  let { waiting, failed, onretry, ontakeover }: Props = $props()
</script>

<!-- `data-loading` waits a moment: nearly always, the workout is there first. -->
<section
  aria-labelledby="timer-pending-title"
  class="grid min-h-[548px] place-content-center justify-items-center gap-4 px-6 text-center"
  data-loading
>
  <h1 id="timer-pending-title" class="text-[22px] font-semibold">
    {#if failed}
      Timer unavailable
    {:else if waiting}
      Heracles is open in another tab
    {:else}
      Loading timer
    {/if}
  </h1>
  {#if failed}
    <p class="text-sm text-muted" role="alert">
      Unable to load the active workout. Try again.
    </p>
    <Button onclick={onretry}>Retry</Button>
  {:else if waiting}
    <p class="text-sm text-muted" role="status">
      Only one tab can run the timer. A workout under way moves here paused.
    </p>
    <Button onclick={ontakeover} variant="primary">Use it here</Button>
  {/if}
</section>
