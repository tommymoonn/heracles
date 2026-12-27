<!--
  The primary navigation. One underline slides between its tabs. They differ in
  width, so it is measured, not computed.
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte'
  import { inputMode } from '../../shared/lib/inputMode'
  import TabIcon from './TabIcon.svelte'

  interface Props {
    destination: 'timer' | 'records' | 'settings'
    workoutUnderWay: boolean
    disabled: boolean
    onopentimer: () => void
    onopenrecords: () => void
    /** What else the bar holds. */
    children: Snippet
  }

  let {
    destination,
    workoutUnderWay,
    disabled,
    onopentimer,
    onopenrecords,
    children,
  }: Props = $props()

  const items = $derived([
    {
      name: 'timer',
      label: 'Timer',
      open: onopentimer,
      marked: workoutUnderWay,
    },
    {
      name: 'records',
      label: 'Records',
      open: onopenrecords,
      marked: false,
    },
  ] as const)

  let nav: HTMLElement
  const buttons: Record<string, HTMLButtonElement> = $state({})
  const icons: Record<string, TabIcon> = $state({})
  let underline = $state.raw({ left: 0, width: 0 })
  let sliding = $state(false)

  export function focusTimer() {
    buttons.timer?.focus({ preventScroll: true })
  }

  function measure() {
    const tab = buttons[destination]
    if (!tab) return
    const { offsetLeft: left, offsetWidth: width } = tab
    if (left === underline.left && width === underline.width) return
    underline = { left, width }
  }

  // Only slides from a visible position; otherwise it appears in place.
  let wasVisible = false
  $effect.pre(() => {
    sliding = wasVisible
    wasVisible = destination !== 'settings'
  })

  $effect(() => {
    if (destination !== 'settings') untrack(measure)
  })

  // Without sliding when the header or a tab resizes: a new window size, or a
  // web font. The first report only repeats the sizes, and changes nothing.
  $effect(() => {
    let reported = false
    const observer = new ResizeObserver(() => {
      if (reported) sliding = false
      reported = true
      measure()
    })
    for (const element of [nav, ...Object.values(buttons)]) {
      observer.observe(element)
    }
    return () => observer.disconnect()
  })
</script>

<nav
  bind:this={nav}
  aria-label="Primary navigation"
  class="relative flex h-full min-w-0 flex-1 items-stretch gap-[28px] tablet-down:gap-3 mobile-down:fixed mobile-down:inset-x-0 mobile-down:bottom-0 mobile-down:z-20 mobile-down:h-[calc(62px+env(safe-area-inset-bottom))] mobile-down:w-full mobile-down:flex-none mobile-down:items-stretch mobile-down:justify-center mobile-down:gap-0 mobile-down:border-t mobile-down:border-line mobile-down:bg-top mobile-down:pb-[env(safe-area-inset-bottom)]"
>
  <span
    aria-hidden="true"
    class={[
      'pointer-events-none absolute bottom-0 left-0 h-[2px] w-px origin-left bg-text mobile-down:hidden forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]',
      {
        'transition-[transform,opacity] duration-(--duration-seg) ease-in-out motion-reduce:transition-none keys:transition-none':
          sliding,
      },
    ]}
    style:opacity={destination === 'settings' ? 0 : 1}
    style:transform="translateX({underline.left}px) scaleX({underline.width})"
  ></span>
  {#each items as { name, label, open, marked } (name)}
    <button
      bind:this={buttons[name]}
      aria-current={destination === name ? 'page' : undefined}
      class="relative inline-flex h-full items-center border-b-2 border-transparent bg-transparent px-0 pt-[2px] text-[14px] font-medium whitespace-nowrap text-muted transition-colors duration-(--duration-color) hover:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-3px] disabled:cursor-not-allowed disabled:opacity-[0.48] aria-[current=page]:text-text motion-reduce:transition-none mobile-down:min-w-0 mobile-down:flex-1 mobile-down:flex-col mobile-down:justify-center mobile-down:gap-1 mobile-down:border-0 mobile-down:px-2 mobile-down:pt-0 mobile-down:text-[12px] mobile-down:font-semibold"
      {disabled}
      onclick={() => {
        const arriving = destination !== name
        open()
        if (arriving && inputMode() === 'mouse') icons[name]?.draw()
      }}
      type="button"
    >
      <TabIcon bind:this={icons[name]} tab={name} />
      <span>{label}</span>
      {#if marked}
        <span
          aria-hidden="true"
          class="absolute hidden size-[6px] rounded-full bg-warn mobile-down:top-[9px] mobile-down:left-[calc(50%+14px)] mobile-down:block forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]"
        ></span>
      {/if}
    </button>
  {/each}

  <div class="flex-1 mobile-down:hidden"></div>

  {@render children()}
</nav>
