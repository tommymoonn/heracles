import { useEffect, useId, useRef, type ReactNode } from 'react'

import { IconButton } from './IconButton'

export interface DialogProps {
  open: boolean
  title: ReactNode
  children: ReactNode
  onClose: () => void
  description?: ReactNode
  actions?: ReactNode
}

export function Dialog({
  open,
  title,
  children,
  onClose,
  description,
  actions,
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
      dialog
        .querySelector<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
        )
        ?.focus()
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
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className="ui-dialog"
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClose={handleClose}
      ref={dialogRef}
    >
      <div className="ui-dialog__header">
        <h2 className="ui-dialog__title" id={titleId}>
          {title}
        </h2>
        <IconButton label="Close dialog" onClick={requestClose}>
          ×
        </IconButton>
      </div>
      {description ? (
        <p className="ui-dialog__description" id={descriptionId}>
          {description}
        </p>
      ) : null}
      <div className="ui-dialog__body">{children}</div>
      {actions ? <div className="ui-dialog__actions">{actions}</div> : null}
    </dialog>
  )
}
