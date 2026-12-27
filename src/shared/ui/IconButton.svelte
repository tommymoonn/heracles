<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'
  import { tip } from './tips.svelte'

  interface Props extends HTMLButtonAttributes {
    /** Names the button and, as an icon alone does not say what it does, is
        its tooltip too. */
    label: string
    icon: IconName
    iconSize?: number
    /** Keyboard shortcut shown in the tooltip. */
    shortcut?: string
    element?: HTMLButtonElement | undefined
  }

  let {
    label,
    icon,
    iconSize = 18,
    shortcut,
    element = $bindable(),
    ...rest
  }: Props = $props()
</script>

<button
  {...rest}
  bind:this={element}
  aria-label={label}
  class="press press-icon inline-flex size-10 min-w-10 items-center justify-center rounded-control border border-transparent bg-transparent text-muted focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] enabled:hover:bg-raised enabled:hover:text-text disabled:cursor-not-allowed disabled:opacity-[0.48] pointer-coarse:size-11"
  data-ui="icon-button"
  type="button"
  {@attach tip(() => ({ label, shortcut }))}
>
  <span
    aria-hidden="true"
    class="grid size-5 place-items-center text-[20px] leading-none"
  >
    <Icon name={icon} size={iconSize} />
  </span>
</button>
