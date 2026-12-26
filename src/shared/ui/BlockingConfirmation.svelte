<script lang="ts">
  import Button from './Button.svelte'
  import Dialog from './Dialog.svelte'

  interface Props {
    title: string
    description: string
    confirmLabel: string
    pendingConfirmLabel: string
    pending: boolean
    error: string | null
    oncancel: () => void
    onconfirm: () => void
  }

  let {
    title,
    description,
    confirmLabel,
    pendingConfirmLabel,
    pending,
    error,
    oncancel,
    onconfirm,
  }: Props = $props()

  let cancelButton = $state<HTMLButtonElement>()
  let confirmButton = $state<HTMLButtonElement>()
</script>

<Dialog
  aria-busy={pending}
  closeButton={false}
  {description}
  onclose={oncancel}
  onkeydown={(event) => {
    // Tab goes round the two answers instead of out to the browser.
    if (event.key !== 'Tab' || pending) return
    const [from, to] = event.shiftKey
      ? [cancelButton, confirmButton]
      : [confirmButton, cancelButton]
    if (event.target !== from) return
    event.preventDefault()
    to?.focus()
  }}
  {title}
>
  {#if error}
    <p class="text-sm font-semibold text-danger" role="alert">{error}</p>
  {/if}
  {#snippet actions()}
    <Button bind:element={cancelButton} disabled={pending} onclick={oncancel}>
      Cancel
    </Button>
    <Button
      bind:element={confirmButton}
      disabled={pending}
      onclick={onconfirm}
      variant="danger"
    >
      {pending ? pendingConfirmLabel : confirmLabel}
    </Button>
  {/snippet}
</Dialog>
