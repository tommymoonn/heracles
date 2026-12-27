<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  interface Props extends HTMLButtonAttributes {
    children: Snippet
    variant?: 'standard' | 'primary' | 'quiet' | 'danger'
    size?: 'standard' | 'small'
    fullWidth?: boolean
    element?: HTMLButtonElement | undefined
  }

  let {
    children,
    variant = 'standard',
    size = 'standard',
    fullWidth = false,
    element = $bindable(),
    class: className,
    type = 'button',
    ...rest
  }: Props = $props()

  // A press tints at once. Under the rest clay, where no tint would leave the
  // label legible, it draws the edge instead. One that is on keeps its color.
  const pressed =
    'not-aria-pressed:enabled:active:border-press-edge not-aria-pressed:enabled:active:bg-raised-active'

  const variants = {
    standard: [
      'border-transparent bg-raised text-text enabled:hover:bg-raised-hover',
      pressed,
    ],
    primary:
      'border-action bg-action text-on-action enabled:hover:border-action-hover enabled:hover:bg-action-hover enabled:active:border-action-active enabled:active:bg-action-active',
    quiet: [
      'border-transparent bg-transparent text-muted enabled:hover:bg-raised enabled:hover:text-text enabled:active:text-text',
      pressed,
    ],
    danger: [
      'border-transparent bg-raised text-danger enabled:hover:bg-raised-hover',
      pressed,
    ],
  }

  const sizes = {
    standard: 'h-11 min-h-11 px-4 text-button',
    small: 'h-9 min-h-9 px-3 text-[13px] font-button',
  }
</script>

<button
  {...rest}
  bind:this={element}
  class={[
    'press inline-flex items-center justify-center gap-2 rounded-control border leading-[1.2] whitespace-nowrap no-underline focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48]',
    variants[variant],
    sizes[size],
    { 'w-full': fullWidth },
    className,
  ]}
  data-ui="button"
  {type}
>
  {@render children()}
</button>
