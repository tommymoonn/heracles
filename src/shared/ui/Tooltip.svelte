<!--
  One tooltip for the whole app, see tips.svelte.ts for giving a control one.

  - The first waits until the pointer rests on a control, so passing over one
    on the way somewhere else never sets it off.
  - Once one has shown, the next opens at once until GRACE_MS after it closed.
    Scanning a toolbar reads labels as fast as the pointer moves.
  - Keyboard focus opens at once and never animates.

  Being a popover, it opens above a modal dialog.
-->
<script lang="ts">
  import { tips } from './tips.svelte'

  const REST_MS = 500
  const GRACE_MS = 400
  /** A pointer crossing the gap between two controls has not left them. */
  const LEAVE_MS = 40
  /** As --duration-tooltip-out: for this long it can still turn back. */
  const FADE_OUT_MS = 100
  const OFFSET = 6
  const MARGIN = 8

  let popup: HTMLElement
  /** The control under the pointer, whether its tooltip is open or not. */
  let hovered: Element | null = null
  let resting = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let closedAt = -Infinity
  /** Focused when the window was left: coming back is not asking for it. */
  let leftFocused: Element | null = null

  /** Kept while the popup fades out. */
  let trigger = $state.raw<Element | null>(null)
  let open = $state(false)
  let motion = $state<'fade' | 'slide' | 'none'>('fade')
  let place = $state.raw({ left: 0, top: 0, origin: '' })

  const content = $derived(trigger && read(trigger))

  function read(element: Element) {
    return tips.get(element)?.() ?? null
  }

  function find(from: EventTarget | null) {
    for (
      let element = from instanceof Element ? from : null;
      element;
      element = element.parentElement
    ) {
      if (!tips.has(element)) continue
      // Its own menu is open, or was when this key or press closed it.
      if (element.ariaExpanded === 'true') return null
      return read(element) ? element : null
    }
    return null
  }

  function groupOf(element: Element) {
    return element.closest<HTMLElement>('[data-tip-group]')
  }

  function show(next: Element, byKeyboard = false) {
    clearTimeout(timer)
    resting = false
    const sinceClosed = performance.now() - closedAt
    const shared =
      trigger !== null &&
      (next === trigger ||
        (groupOf(next) !== null && groupOf(next) === groupOf(trigger)))
    if (byKeyboard) motion = 'none'
    else if (shared) {
      motion = open || sinceClosed < FADE_OUT_MS ? 'slide' : 'fade'
    } else motion = open || sinceClosed < GRACE_MS ? 'none' : 'fade'
    trigger = next
    open = true
  }

  function hide() {
    clearTimeout(timer)
    resting = false
    if (!open) return
    open = false
    closedAt = performance.now()
  }

  function rest(next: Element) {
    clearTimeout(timer)
    resting = true
    timer = setTimeout(() => show(next), REST_MS)
  }

  function follow(next: Element | null) {
    if (next === hovered) return
    const left = hovered
    hovered = next
    clearTimeout(timer)
    resting = false
    if (!next) {
      // One that the keyboard opened stays with the focus.
      if (left === trigger) timer = setTimeout(hide, LEAVE_MS)
    } else if (open && next === trigger) return
    else if (open || performance.now() - closedAt < GRACE_MS) show(next)
    else rest(next)
  }

  function position() {
    if (!trigger) return
    const box = trigger.getBoundingClientRect()
    const { offsetWidth: width, offsetHeight: height } = popup
    const { clientWidth, clientHeight } = document.documentElement
    const center = box.left + box.width / 2
    // Inside a dialog it keeps to the dialog, not only to the window.
    const dialog = trigger.closest('dialog')?.getBoundingClientRect()
    const start = Math.max(0, dialog?.left ?? 0)
    const end = Math.min(clientWidth, dialog?.right ?? clientWidth)
    const left = Math.max(
      start + MARGIN,
      Math.min(end - MARGIN - width, center - width / 2),
    )
    const above = box.top - OFFSET - height
    const below = box.bottom + OFFSET
    const fitsAbove = above >= MARGIN
    const fitsBelow = below + height <= clientHeight - MARGIN
    const isBelow =
      groupOf(trigger)?.dataset.tipGroup === 'bottom'
        ? fitsBelow || !fitsAbove
        : !fitsAbove && fitsBelow
    place = {
      left: left + scrollX,
      top: (isBelow ? below : above) + scrollY,
      origin: `${center - left}px ${isBelow ? `${-OFFSET}px` : `calc(100% + ${OFFSET}px)`}`,
    }
  }

  // The popup is measured and moved by the browser, so this follows what it
  // says: the label of a running workout changes while it is open.
  $effect(() => {
    if (!open) popup.hidePopover()
    else if (!content) {
      // Its control is gone, or no longer has a tooltip.
      motion = 'none'
      hide()
    } else {
      if (!popup.matches(':popover-open')) popup.showPopover()
      position()
    }
  })
</script>

<svelte:window
  onblur={() => (leftFocused = open ? null : document.activeElement)}
  onresize={() => {
    if (open) position()
  }}
/>

<!-- Captured, so that pressing a control has closed its tooltip before
     whatever the press opens. -->
<svelte:document
  onpointerover={(event) => {
    if (event.pointerType !== 'touch') follow(find(event.target))
  }}
  onpointermove={({ movementX, movementY }) => {
    if (resting && hovered && movementX ** 2 + movementY ** 2 >= 2) {
      rest(hovered)
    }
  }}
  onpointerleave={() => follow(null)}
  onpointerdowncapture={hide}
  onclickcapture={hide}
  onkeydowncapture={(event) => {
    if (event.key !== 'Escape' || !open) return
    // Only the tooltip. The dialog under it takes the next one.
    event.preventDefault()
    hide()
  }}
  onfocusin={(event) => {
    const returning = event.target === leftFocused
    leftFocused = null
    if (returning || !(event.target as Element).matches(':focus-visible')) {
      return
    }
    const next = find(event.target)
    if (next) show(next, true)
  }}
  onfocusout={(event) => {
    if (!open || find(event.target) !== trigger) return
    if (find(event.relatedTarget)) return
    motion = 'none'
    hide()
  }}
/>

<div
  bind:this={popup}
  class={[
    'pointer-events-none max-w-[min(20rem,calc(100vw-16px))] items-center gap-2 rounded-control border border-line bg-raised px-2 py-1 text-[12px] leading-[1.35] font-medium text-text shadow-tooltip wrap-break-word forced-colors:border-[CanvasText]',
    motion,
  ]}
  popover="manual"
  role="tooltip"
  style:left="{place.left}px"
  style:top="{place.top}px"
  style:transform-origin={place.origin}
>
  {#if content}
    <span class="min-w-0">
      {content.label}{#if content.detail}<span class="text-muted">
          {content.detail}
        </span>{/if}
    </span>
    {#if content.shortcut}
      <kbd
        class="-mr-1 rounded-segment border border-line bg-surface px-1 font-mono text-[11px] leading-[1.4] font-medium text-muted"
      >
        {content.shortcut}
      </kbd>
    {/if}
  {/if}
</div>

<style>
  [popover] {
    position: absolute;
    inset: auto;
    width: max-content;
    /* Enters from 97%, never from nothing, and leaves faster than it came. */
    opacity: 0;
    scale: var(--pop-scale);
    transition:
      opacity var(--duration-tooltip-out) var(--ease-out),
      scale var(--duration-tooltip-out) var(--ease-out),
      overlay var(--duration-tooltip-out) allow-discrete,
      display var(--duration-tooltip-out) allow-discrete;
  }

  [popover]:popover-open {
    display: flex;
    opacity: 1;
    scale: 1;
    transition-duration: var(--duration-tooltip);
  }

  @starting-style {
    [popover]:popover-open {
      opacity: 0;
      scale: var(--pop-scale);
    }
  }

  .slide:popover-open {
    transition:
      left var(--duration-tooltip-move) var(--ease-out),
      top var(--duration-tooltip-move) var(--ease-out),
      opacity var(--duration-tooltip) var(--ease-out),
      scale var(--duration-tooltip) var(--ease-out);
  }

  .none {
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .slide:popover-open {
      transition-property: opacity, scale;
    }
  }
</style>
