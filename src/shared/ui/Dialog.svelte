<!--
  A modal dialog, open for as long as it is mounted. `onclose` is asked for
  once it has left the screen; whoever shows it then unmounts it.
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import type { HTMLDialogAttributes } from 'svelte/elements'
  import { inputMode } from '../lib/inputMode'
  import { EASE_DRAWER, EASE_OUT, prefersReducedMotion } from '../lib/motion'
  import IconButton from './IconButton.svelte'

  interface Props extends Omit<HTMLDialogAttributes, 'title' | 'onclose'> {
    title: string
    /** Shown under the title, for the eye only. */
    subtitle?: string
    description?: string
    children?: Snippet
    actions?: Snippet
    closeButton?: boolean
    /** Docks to the bottom edge and can be dragged down to dismiss. */
    sheet?: boolean
    onclose: () => void
  }

  let {
    title,
    subtitle,
    description,
    children,
    actions,
    closeButton = true,
    sheet = false,
    onclose,
    ...rest
  }: Props = $props()

  const DIALOG_EXIT_MS = 150
  const SHEET_EXIT_MS = 220
  /** Distance (px) past which a released drag dismisses the sheet. */
  const DISMISS_DISTANCE = 120
  /** Release velocity (px/ms) that dismisses regardless of distance. */
  const DISMISS_VELOCITY = 0.11
  /** Travel (px) before velocity counts, so a jittery tap never dismisses. */
  const FLICK_MIN_DISTANCE = 10

  const id = $props.id()

  let dialog: HTMLDialogElement
  let returnFocusTo: Element | null = null
  let leaving = false
  let drag: {
    pointerId: number
    startY: number
    startTime: number
    offset: number
  } | null = null
  /** Whether the current press started on the backdrop (the dialog box). */
  let pressedBackdrop = false

  onMount(() => {
    returnFocusTo = document.activeElement
    dialog.showModal()
    const first = dialog.querySelector<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
    )
    ;(first ?? dialog).focus()
  })

  /**
   * Closes after a short exit, or at once for the keyboard. Exits are faster
   * than entrances and start from wherever the surface is, for example mid-drag.
   */
  async function leave(fromOffset = 0) {
    if (leaving) return
    leaving = true
    // The decision is made: nothing inside stays operable.
    dialog.inert = true
    if (inputMode() === 'keys') {
      dialog.close()
      return
    }

    const fade = [{ opacity: 1 }, { opacity: 0 }]
    const duration = sheet ? SHEET_EXIT_MS : DIALOG_EXIT_MS
    dialog.animate(fade, {
      duration,
      easing: 'ease',
      fill: 'forwards',
      pseudoElement: '::backdrop',
    })
    const surface = dialog.animate(
      prefersReducedMotion()
        ? fade
        : sheet
          ? [{ translate: `0 ${fromOffset}px` }, { translate: '0 100%' }]
          : [
              { opacity: 1, scale: 1 },
              { opacity: 0, scale: 0.96 },
            ],
      { duration, easing: sheet ? EASE_DRAWER : EASE_OUT, fill: 'forwards' },
    )
    try {
      await surface.finished
    } catch {
      // Cancelled: taken off the page while it was leaving.
      return
    }
    dialog.close()
  }

  function startDrag(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    // One drag at a time; ignore extra fingers and presses on controls.
    if (drag || leaving) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if ((event.target as Element).closest('button')) return

    drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: performance.now(),
      offset: 0,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    dialog.style.transition = 'none'
  }

  function moveDrag(event: PointerEvent) {
    if (event.pointerId !== drag?.pointerId) return
    const travelled = event.clientY - drag.startY
    // Friction past the resting edge instead of a hard stop.
    drag.offset = travelled < 0 ? -Math.sqrt(-travelled) * 2 : travelled
    dialog.style.translate = `0 ${drag.offset}px`
  }

  function endDrag(event: PointerEvent) {
    if (event.pointerId !== drag?.pointerId) return
    const { offset, startTime } = drag
    drag = null
    const velocity =
      Math.abs(offset) / Math.max(1, performance.now() - startTime)
    dialog.style.transition = ''

    if (
      offset > DISMISS_DISTANCE ||
      (offset >= FLICK_MIN_DISTANCE && velocity > DISMISS_VELOCITY)
    ) {
      void leave(offset)
      return
    }
    // Snaps back with the sheet's own entrance.
    dialog.style.translate = ''
  }
</script>

{#snippet header()}
  <div class="flex items-center justify-between gap-3">
    <h2
      class="m-0 text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-balance"
      id="{id}-title"
    >
      {#if subtitle}
        <span class="block">{title}</span>
        <span
          aria-hidden="true"
          class="mt-1 block text-xs font-button tracking-normal text-muted tabular-nums"
        >
          {subtitle}
        </span>
      {:else}
        {title}
      {/if}
    </h2>
    {#if closeButton}
      <div class="contents" data-tip-group="bottom">
        <IconButton
          icon="x"
          label="Close dialog"
          onclick={() => leave()}
          shortcut="Esc"
        />
      </div>
    {/if}
  </div>
{/snippet}

<dialog
  {...rest}
  bind:this={dialog}
  aria-describedby={description ? `${id}-description` : undefined}
  aria-labelledby="{id}-title"
  class={[
    'overflow-auto overscroll-contain border-line bg-surface p-0 text-text shadow-dialog backdrop:bg-shade forced-colors:border-[CanvasText]',
    sheet
      ? 'fixed inset-0 mx-auto mt-auto mb-0 max-h-[85svh] w-full max-w-[560px] rounded-t-sheet rounded-b-none border border-b-0'
      : 'fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[min(460px,calc(100vw-36px))] max-w-[calc(100vw-30px)] rounded-dialog border',
  ]}
  data-presentation={sheet ? 'sheet' : 'modal'}
  data-ui="dialog"
  oncancel={(event) => {
    event.preventDefault()
    void leave()
  }}
  onclick={(event) => {
    // The dialog box has no padding of its own, so a click whose target is the
    // <dialog> itself landed on the backdrop. The press must also have started
    // there: dragging out of a button is not a dismissal.
    if (event.target === dialog) {
      if (pressedBackdrop) void leave()
    } else if ((event.target as Element).closest('[data-dialog-close]')) {
      void leave()
    }
  }}
  onclose={() => {
    onclose()
    if (returnFocusTo instanceof HTMLElement) returnFocusTo.focus()
  }}
  onpointerdown={(event) => (pressedBackdrop = event.target === dialog)}
  tabindex="-1"
>
  <div
    class={sheet
      ? 'px-5 pb-[calc(16px+env(safe-area-inset-bottom))]'
      : 'p-[27px] mobile-down:p-6'}
  >
    {#if sheet}
      <!-- Dragging is a shortcut: Escape and the close button do the same. -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="-mx-5 cursor-grab touch-none px-5 pt-2.5 pb-3 select-none active:cursor-grabbing"
        onlostpointercapture={endDrag}
        onpointercancel={endDrag}
        onpointerdown={startDrag}
        onpointermove={moveDrag}
        onpointerup={endDrag}
      >
        <div
          aria-hidden="true"
          class="mx-auto mb-3 h-1 w-10 rounded-full bg-line"
        ></div>
        {@render header()}
      </div>
    {:else}
      {@render header()}
    {/if}
    {#if description}
      <p
        class="mt-[10px] text-[14px] leading-[1.55] text-pretty text-muted"
        id="{id}-description"
      >
        {description}
      </p>
    {/if}
    <div class={sheet ? 'mt-1' : 'mt-5'}>{@render children?.()}</div>
    {#if actions}
      <div class="mt-[27px] flex flex-wrap justify-end gap-2">
        {@render actions()}
      </div>
    {/if}
  </div>
</dialog>
