import {
  useEffect,
  useId,
  useRef,
  useState,
  type DialogHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'

import { IconButton } from './IconButton'
import { LucideIcon } from './LucideIcon'
import { TooltipContainer } from './Tooltip'

export type DialogPresentation = 'modal' | 'sheet'

export interface DialogProps extends Omit<
  DialogHTMLAttributes<HTMLDialogElement>,
  'open' | 'onClose' | 'onCancel' | 'children' | 'title'
> {
  open: boolean
  title: ReactNode
  children: ReactNode
  onClose: () => void
  description?: ReactNode
  actions?: ReactNode
  showCloseButton?: boolean
  /** `sheet` docks to the bottom edge and can be dragged down to dismiss. */
  presentation?: DialogPresentation
}

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const EASE_DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)'
const DIALOG_EXIT_MS = 150
const SHEET_EXIT_MS = 220
/** Distance (px) past which a released drag dismisses the sheet. */
const SHEET_DISMISS_DISTANCE = 120
/** Release velocity (px/ms) that dismisses regardless of distance. */
const SHEET_DISMISS_VELOCITY = 0.11
/** Travel (px) before velocity counts, so a jittery tap never dismisses. */
const SHEET_FLICK_MIN_DISTANCE = 10

const modalClasses =
  'fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[min(460px,calc(100vw-36px))] max-w-[calc(100vw-30px)] rounded-dialog border'
const sheetClasses =
  'fixed inset-0 mx-auto mt-auto mb-0 max-h-[85svh] w-full max-w-[560px] rounded-t-sheet rounded-b-none border border-b-0'

function prefersReducedMotion() {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

type DragState = {
  pointerId: number
  startY: number
  startTime: number
  offset: number
}

export function Dialog({
  open,
  title,
  children,
  onClose,
  description,
  actions,
  showCloseButton = true,
  presentation = 'modal',
  className,
  onClick,
  onPointerDown,
  ...dialogProps
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  // Tooltips inside render into the dialog: it is in the top layer and
  // everything outside it is inert.
  const [tooltipContainer, setTooltipContainer] =
    useState<HTMLDialogElement | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const closingFromPropsRef = useRef(false)
  /** Running exit animations; null when no exit is in flight. */
  const exitRef = useRef<readonly Animation[] | null>(null)
  const dragRef = useRef<DragState | null>(null)
  /** Whether the current press started on the backdrop (the dialog box). */
  const pressOnBackdropRef = useRef(false)
  const titleId = useId()
  const descriptionId = useId()
  const sheet = presentation === 'sheet'

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      cancelExit(dialog)
      dialog.showModal()
      const initialFocusTarget = dialog.querySelector<HTMLElement>(
        '[autofocus], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
      )
      ;(initialFocusTarget ?? dialog).focus()
      return
    }

    if (!open && dialog.open) {
      closingFromPropsRef.current = true
      dialog.close()
    }
  }, [open])

  /** Stops an in-flight exit and clears everything it applied. */
  function cancelExit(dialog: HTMLDialogElement) {
    exitRef.current?.forEach((animation) => animation.cancel())
    exitRef.current = null
    dialog.inert = false
    dialog.style.translate = ''
  }

  function restoreFocus() {
    const returnTarget = returnFocusRef.current
    returnFocusRef.current = null
    returnTarget?.focus()
  }

  /**
   * Closes after a short exit animation. Exits are faster than entrances and
   * start from wherever the surface currently is (for example, mid-drag).
   */
  function requestClose(fromOffset = 0) {
    const dialog = dialogRef.current
    if (!dialog?.open) {
      onClose()
      restoreFocus()
      return
    }
    if (exitRef.current) return

    if (typeof dialog.animate !== 'function') {
      dialog.close()
      return
    }

    // The exit is a decision already made: nothing inside stays operable.
    dialog.inert = true
    const reduce = prefersReducedMotion()
    const duration = sheet ? SHEET_EXIT_MS : DIALOG_EXIT_MS
    const surface = sheet
      ? dialog.animate(
          reduce
            ? [{ opacity: 1 }, { opacity: 0 }]
            : [{ translate: `0 ${fromOffset}px` }, { translate: '0 100%' }],
          { duration, easing: EASE_DRAWER, fill: 'forwards' },
        )
      : dialog.animate(
          reduce
            ? [{ opacity: 1 }, { opacity: 0 }]
            : [
                { opacity: 1, scale: 1 },
                { opacity: 0, scale: 0.96 },
              ],
          { duration, easing: EASE_OUT, fill: 'forwards' },
        )
    const animations: Animation[] = [surface]
    try {
      animations.push(
        dialog.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration,
          easing: 'ease',
          fill: 'forwards',
          pseudoElement: '::backdrop',
        }),
      )
    } catch {
      // Older engines cannot target ::backdrop; the surface still animates.
    }
    exitRef.current = animations

    void surface.finished
      .catch(() => undefined)
      .then(() => {
        // A reopen (or a newer exit) replaced this one: leave it alone.
        if (exitRef.current !== animations) return
        if (dialog.open) dialog.close()
        cancelExit(dialog)
      })
  }

  function handleClose() {
    const closedFromProps = closingFromPropsRef.current
    closingFromPropsRef.current = false

    if (!closedFromProps) {
      onClose()
    }
    restoreFocus()
  }

  function handleDragStart(event: ReactPointerEvent<HTMLDivElement>) {
    const dialog = dialogRef.current
    // One drag at a time; ignore extra fingers and presses on controls.
    if (!dialog || dragRef.current || exitRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if ((event.target as Element).closest('button, a, input, select')) return

    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: performance.now(),
      offset: 0,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dialog.style.transition = 'none'
  }

  function handleDragMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    const dialog = dialogRef.current
    if (!drag || !dialog || event.pointerId !== drag.pointerId) return

    const raw = event.clientY - drag.startY
    // Friction past the resting edge instead of a hard stop.
    drag.offset = raw < 0 ? -Math.sqrt(-raw) * 2 : raw
    dialog.style.translate = `0 ${drag.offset}px`
  }

  function handleDragEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    const dialog = dialogRef.current
    if (!drag || !dialog || event.pointerId !== drag.pointerId) return

    dragRef.current = null
    const elapsed = Math.max(1, performance.now() - drag.startTime)
    const velocity = Math.abs(drag.offset) / elapsed
    dialog.style.transition = ''

    if (
      drag.offset > SHEET_DISMISS_DISTANCE ||
      (drag.offset >= SHEET_FLICK_MIN_DISTANCE &&
        velocity > SHEET_DISMISS_VELOCITY)
    ) {
      requestClose(drag.offset)
      return
    }
    // Snap back with the sheet's own entrance transition.
    dialog.style.translate = ''
  }

  const header = (
    <div className="flex items-center justify-between gap-3">
      <h2
        className="m-0 text-xl font-semibold leading-[1.25] tracking-[-0.02em] text-balance"
        id={titleId}
      >
        {title}
      </h2>
      {showCloseButton ? (
        <IconButton
          label="Close dialog"
          onClick={() => requestClose()}
          shortcut="Esc"
          tooltipSide="bottom"
        >
          <LucideIcon name="x" size={18} />
        </IconButton>
      ) : null}
    </div>
  )

  return (
    <dialog
      {...dialogProps}
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={[
        sheet ? sheetClasses : modalClasses,
        'overflow-auto overscroll-contain border-line bg-surface p-0 text-text shadow-dialog backdrop:bg-shade forced-colors:border-[CanvasText]',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-presentation={presentation}
      data-ui="dialog"
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        // The dialog box has no padding of its own, so a click whose target
        // is the <dialog> itself landed on the backdrop. The press must also
        // have started there: dragging out of a button is not a dismissal.
        const startedOnBackdrop = pressOnBackdropRef.current
        pressOnBackdropRef.current = false
        if (event.target === dialogRef.current) {
          if (startedOnBackdrop) requestClose()
          return
        }
        if (
          event.target instanceof Element &&
          event.target.closest('[data-dialog-close]')
        ) {
          requestClose()
        }
      }}
      onClose={handleClose}
      onPointerDown={(event) => {
        onPointerDown?.(event)
        pressOnBackdropRef.current = event.target === dialogRef.current
      }}
      ref={(node) => {
        dialogRef.current = node
        setTooltipContainer(node)
      }}
      tabIndex={-1}
    >
      <TooltipContainer container={tooltipContainer}>
        <div
          className={
            sheet
              ? 'px-5 pb-[calc(16px+env(safe-area-inset-bottom))]'
              : 'p-[27px] mobile-down:p-6'
          }
        >
          {sheet ? (
            <div
              className="-mx-5 cursor-grab touch-none px-5 pt-2.5 pb-3 select-none active:cursor-grabbing"
              data-sheet-handle
              onLostPointerCapture={handleDragEnd}
              onPointerCancel={handleDragEnd}
              onPointerDown={handleDragStart}
              onPointerMove={handleDragMove}
              onPointerUp={handleDragEnd}
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-line"
              />
              {header}
            </div>
          ) : (
            header
          )}
          {description ? (
            <p
              className="mt-[10px] text-[14px] leading-[1.55] text-muted text-pretty"
              id={descriptionId}
            >
              {description}
            </p>
          ) : null}
          <div className={sheet ? 'mt-1' : 'mt-5'}>{children}</div>
          {actions ? (
            <div className="mt-[27px] flex flex-wrap justify-end gap-2">
              {actions}
            </div>
          ) : null}
        </div>
      </TooltipContainer>
    </dialog>
  )
}
