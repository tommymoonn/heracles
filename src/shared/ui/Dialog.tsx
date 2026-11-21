import {
  useEffect,
  useId,
  useRef,
  type DialogHTMLAttributes,
  type ReactNode,
} from 'react'

import { IconButton } from './IconButton'
import { LucideIcon } from './LucideIcon'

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
}

export function Dialog({
  open,
  title,
  children,
  onClose,
  description,
  actions,
  showCloseButton = true,
  className,
  ...dialogProps
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const closingFromPropsRef = useRef(false)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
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

  function restoreFocus() {
    const returnTarget = returnFocusRef.current
    returnFocusRef.current = null
    returnTarget?.focus()
  }

  function requestClose() {
    const dialog = dialogRef.current
    if (dialog?.open) {
      dialog.close()
      return
    }

    onClose()
    restoreFocus()
  }

  function handleClose() {
    const closedFromProps = closingFromPropsRef.current
    closingFromPropsRef.current = false

    if (!closedFromProps) {
      onClose()
    }
    restoreFocus()
  }

  return (
    <dialog
      {...dialogProps}
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={[
        'fixed inset-0 m-auto max-h-[calc(100dvh-32px)] max-w-[calc(100vw-30px)] w-[min(460px,calc(100vw-36px))] overflow-auto overscroll-contain rounded-dialog border border-line bg-surface p-[27px] text-text shadow-dialog backdrop:bg-shade forced-colors:border-[CanvasText]',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-ui="dialog"
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClose={handleClose}
      ref={dialogRef}
      tabIndex={-1}
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          className="m-0 text-xl font-semibold leading-[1.25] tracking-[-0.02em] text-balance"
          id={titleId}
        >
          {title}
        </h2>
        {showCloseButton ? (
          <IconButton label="Close dialog" onClick={requestClose}>
            <LucideIcon name="x" size={18} />
          </IconButton>
        ) : null}
      </div>
      {description ? (
        <p
          className="mt-[10px] text-[14px] leading-[1.55] text-muted text-pretty"
          id={descriptionId}
        >
          {description}
        </p>
      ) : null}
      <div className="mt-5">{children}</div>
      {actions ? (
        <div className="mt-[27px] flex flex-wrap justify-end gap-2">
          {actions}
        </div>
      ) : null}
    </dialog>
  )
}
