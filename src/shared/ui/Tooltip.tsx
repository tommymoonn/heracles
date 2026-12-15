import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import {
  createContext,
  use,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'

import { cn } from '../lib/cn'

/*
 * Tooltips, shadcn-style, on Base UI's tooltip primitive.
 *
 * Timing (TooltipProvider):
 * - The first tooltip waits OPEN_DELAY_MS, so a pointer passing over a
 *   control on its way somewhere else never sets one off.
 * - Once one has shown, every other tooltip opens at once, with no entrance
 *   animation, until GRACE_MS after the last one closed. Scanning a toolbar
 *   reads labels as fast as the pointer moves.
 * - Keyboard focus opens at once and never animates.
 *
 * Inside a TooltipGroup, the triggers share one popup. Moving between them
 * keeps it open and slides it to the next trigger instead of closing one
 * tooltip and opening another, so a row of icon buttons reads as one surface.
 */

export const TOOLTIP_OPEN_DELAY_MS = 500
export const TOOLTIP_GRACE_MS = 400

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right'
export type TooltipAlign = 'start' | 'center' | 'end'

export type TooltipProviderProps = Readonly<{
  children: ReactNode
  delay?: number
  timeout?: number
}>

export function TooltipProvider({
  children,
  delay = TOOLTIP_OPEN_DELAY_MS,
  timeout = TOOLTIP_GRACE_MS,
}: TooltipProviderProps) {
  return (
    <TooltipPrimitive.Provider closeDelay={0} delay={delay} timeout={timeout}>
      {children}
    </TooltipPrimitive.Provider>
  )
}

/*
 * A modal <dialog> sits in the top layer and makes the rest of the page
 * inert, so a tooltip portalled to <body> would render behind it. Dialogs
 * point their tooltips at themselves through this context.
 */
const TooltipContainerContext = createContext<HTMLElement | null>(null)

export function TooltipContainer({
  container,
  children,
}: Readonly<{ container: HTMLElement | null; children: ReactNode }>) {
  return (
    <TooltipContainerContext value={container}>
      {children}
    </TooltipContainerContext>
  )
}

export function Tooltip<Payload>(props: TooltipPrimitive.Root.Props<Payload>) {
  return <TooltipPrimitive.Root {...props} />
}

export function TooltipTrigger<Payload>(
  props: TooltipPrimitive.Trigger.Props<Payload>,
) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

export type TooltipContentProps = TooltipPrimitive.Popup.Props &
  Readonly<{
    side?: TooltipSide
    align?: TooltipAlign
    sideOffset?: number
  }>

export function TooltipContent({
  className,
  side = 'top',
  align = 'center',
  sideOffset = 6,
  children,
  ...props
}: TooltipContentProps) {
  const container = use(TooltipContainerContext)

  return (
    <TooltipPrimitive.Portal {...(container ? { container } : {})}>
      <TooltipPrimitive.Positioner
        align={align}
        className={cn(
          'pointer-events-none z-50 max-w-(--available-width)',
          // The slide: when a group's popup moves to another trigger, the
          // positioner glides to the new spot. It only runs while the popup
          // is settled open, so the first open never flies in from a stale
          // position, and keyboard focus (data-instant) jumps.
          'has-[>[data-open]:not([data-starting-style])]:transition-[top,left,right,bottom,transform]',
          'duration-(--duration-tooltip-move) ease-out data-instant:transition-none motion-reduce:transition-none',
        )}
        collisionPadding={8}
        data-slot="tooltip-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <TooltipPrimitive.Popup
          className={cn(
            'flex max-w-[min(20rem,var(--available-width))] origin-(--transform-origin) items-center gap-2 rounded-control border border-line bg-raised px-2 py-1 text-[12px] leading-[1.35] font-medium text-text shadow-tooltip wrap-break-word',
            // Enter from 97%, never from nothing; exit faster than enter.
            'transition-[opacity,scale] duration-(--duration-tooltip) ease-out',
            'data-starting-style:scale-(--pop-scale) data-starting-style:opacity-0',
            'data-ending-style:scale-(--pop-scale) data-ending-style:opacity-0 data-ending-style:duration-(--duration-tooltip-out)',
            // Subsequent tooltips (inside the grace period) and keyboard
            // focus skip the animation entirely.
            'data-instant:duration-0!',
            'forced-colors:border-[CanvasText]',
            className,
          )}
          data-slot="tooltip-content"
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

/** A key or chord shown beside a tooltip label, e.g. "Esc". */
export function TooltipShortcut({ children }: Readonly<{ children: string }>) {
  return (
    <kbd className="-mr-1 rounded-segment border border-line bg-surface px-1 font-mono text-[11px] leading-[1.4] font-medium text-muted">
      {children}
    </kbd>
  )
}

type TipPayload = Readonly<{
  label: ReactNode
  shortcut: string | undefined
  side: TooltipSide | undefined
  align: TooltipAlign | undefined
}>

function TipBody({ label, shortcut }: TipPayload) {
  return (
    <>
      <span className="min-w-0">{label}</span>
      {shortcut ? <TooltipShortcut>{shortcut}</TooltipShortcut> : null}
    </>
  )
}

type TooltipGroupValue = Readonly<{
  handle: TooltipPrimitive.Handle<TipPayload>
  side: TooltipSide
  align: TooltipAlign
}>

const TooltipGroupContext = createContext<TooltipGroupValue | null>(null)

export type TooltipGroupProps = Readonly<{
  children: ReactNode
  side?: TooltipSide
  align?: TooltipAlign
}>

/**
 * Every <Tip> inside shares one popup, which slides between triggers.
 * Use it for controls that sit side by side: toolbars, pagers, a grid.
 */
export function TooltipGroup({
  children,
  side = 'top',
  align = 'center',
}: TooltipGroupProps) {
  const [handle] = useState(() => TooltipPrimitive.createHandle<TipPayload>())

  return (
    <TooltipGroupContext value={{ handle, side, align }}>
      {children}
      <TooltipPrimitive.Root handle={handle}>
        {({ payload }) =>
          payload ? (
            <TooltipContent
              align={payload.align ?? align}
              side={payload.side ?? side}
            >
              <TipBody {...payload} />
            </TooltipContent>
          ) : null
        }
      </TooltipPrimitive.Root>
    </TooltipGroupContext>
  )
}

export type TipProps = Readonly<{
  /** The tooltip text. Keep it short; it repeats what the control does. */
  label: ReactNode
  /** Keyboard shortcut shown after the label. */
  shortcut?: string
  side?: TooltipSide
  align?: TooltipAlign
  /** Keep the trigger but never open the tooltip. */
  disabled?: boolean
  /** The trigger: one element that accepts a ref and event handlers. */
  children: ReactElement
}>

/**
 * The everyday tooltip: wrap one control and give it a label.
 * Inside a TooltipGroup it joins the group's sliding popup.
 */
export function Tip({
  label,
  shortcut,
  side,
  align,
  disabled = false,
  children,
}: TipProps) {
  const group = use(TooltipGroupContext)
  const payload: TipPayload = { label, shortcut, side, align }

  if (group) {
    return (
      <TooltipPrimitive.Trigger
        disabled={disabled}
        handle={group.handle}
        payload={payload}
        render={children}
      />
    )
  }

  return (
    <TooltipPrimitive.Root disabled={disabled}>
      <TooltipPrimitive.Trigger render={children} />
      <TooltipContent align={align ?? 'center'} side={side ?? 'top'}>
        <TipBody {...payload} />
      </TooltipContent>
    </TooltipPrimitive.Root>
  )
}
