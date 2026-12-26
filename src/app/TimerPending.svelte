<script lang="ts">
  import Button from '../shared/ui/Button.svelte'

  let { failed, onretry }: { failed: boolean; onretry: () => void } = $props()
</script>

<section
  aria-labelledby="timer-loading-title"
  class="grid min-h-[548px] place-content-center gap-4 rounded-control border border-line bg-surface px-6 text-center"
>
  <p class="text-xs font-bold tracking-[0.07em] text-muted uppercase">Timer</p>
  <h1 id="timer-loading-title">
    {failed ? 'Timer unavailable' : 'Loading timer'}
  </h1>
  {#if failed}
    <p class="text-sm text-muted" role="alert">
      Unable to load the active workout. Try again.
    </p>
    <Button onclick={onretry}>Retry</Button>
  {:else}
    <p class="text-sm text-muted">Checking for an active workout.</p>
  {/if}
</section>
