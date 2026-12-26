<script lang="ts">
  import { tick } from 'svelte'
  import IconButton from './IconButton.svelte'

  interface Props {
    triggerLabel: string
    menuLabel: string
    items: readonly {
      label: string
      onselect: () => void
      variant?: 'danger'
    }[]
    disabled?: boolean
    trigger?: HTMLButtonElement | undefined
  }

  let {
    triggerLabel,
    menuLabel,
    items,
    disabled = false,
    trigger = $bindable(),
  }: Props = $props()

  const id = $props.id()

  let root: HTMLElement
  let menu = $state<HTMLElement>()
  let open = $state(false)
  /** Keyboard-initiated opens skip the entrance animation. */
  let instant = $state(false)

  function menuItems() {
    return [
      ...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ]
  }

  async function openMenu(first: 0 | -1, byKeyboard: boolean) {
    instant = byKeyboard
    open = true
    await tick()
    menuItems().at(first)?.focus()
  }

  function closeToTrigger() {
    open = false
    trigger?.focus()
  }

  function moveFocus(step: 1 | -1) {
    const all = menuItems()
    const current = all.indexOf(document.activeElement as HTMLButtonElement)
    all.at((current + step) % all.length)?.focus()
  }

  function handleTriggerKey(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      void openMenu(event.key === 'ArrowUp' ? -1 : 0, true)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      closeToTrigger()
    }
  }

  function handleMenuKey(event: KeyboardEvent) {
    switch (event.key) {
      case 'Escape':
        closeToTrigger()
        break
      case 'ArrowDown':
        moveFocus(1)
        break
      case 'ArrowUp':
        moveFocus(-1)
        break
      case 'Home':
        menuItems().at(0)?.focus()
        break
      case 'End':
        menuItems().at(-1)?.focus()
        break
      default:
        return
    }
    event.preventDefault()
  }
</script>

<svelte:document
  onpointerdown={(event) => {
    if (open && !root.contains(event.target as Node)) open = false
  }}
/>

<div
  bind:this={root}
  class="relative inline-grid"
  onfocusout={(event) => {
    if (open && !menu?.contains(event.relatedTarget as Node | null)) {
      open = false
    }
  }}
>
  <IconButton
    bind:element={trigger}
    aria-controls={open ? id : undefined}
    aria-expanded={open}
    aria-haspopup="menu"
    {disabled}
    icon="ellipsis"
    label={triggerLabel}
    onclick={(event) => {
      // detail is 0 when Enter or Space activated the button.
      if (open) open = false
      else void openMenu(0, event.detail === 0)
    }}
    onkeydown={handleTriggerKey}
  />
  {#if open}
    <!-- Its items take the focus, never the menu. -->
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div
      bind:this={menu}
      aria-label={menuLabel}
      class="absolute top-[calc(100%+5px)] right-0 z-20 w-max min-w-[176px] rounded-control border border-line bg-surface p-[5px] shadow-menu"
      data-instant={instant ? '' : undefined}
      data-ui="popover"
      {id}
      onkeydown={handleMenuKey}
      role="menu"
    >
      {#each items as item (item.label)}
        <button
          class={[
            'press-row flex min-h-10 w-full items-center gap-2 rounded-segment border-0 bg-transparent px-[10px] text-left text-[13px] font-button focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px] enabled:hover:bg-raised',
            item.variant === 'danger' ? 'text-danger' : 'text-text',
          ]}
          onclick={() => {
            open = false
            item.onselect()
          }}
          role="menuitem"
          tabindex="-1"
          type="button"
        >
          {item.label}
        </button>
      {/each}
    </div>
  {/if}
</div>
