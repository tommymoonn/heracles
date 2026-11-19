import { useRef } from 'react'

import { Button } from './Button'
import { Dialog } from './Dialog'

export type BlockingConfirmationProps = Readonly<{
  confirmLabel: string
  description: string
  error?: string | null
  onCancel: () => void
  onConfirm: () => void
  pending?: boolean
  pendingConfirmLabel: string
  title: string
}>

export function BlockingConfirmation({
  confirmLabel,
  description,
  error = null,
  onCancel,
  onConfirm,
  pending = false,
  pendingConfirmLabel,
  title,
}: BlockingConfirmationProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  return (
    <Dialog
      aria-busy={pending}
      data-app-blocking-surface
      description={description}
      onClose={onCancel}
      onKeyDown={(event) => {
        if (event.key !== 'Tab' || pending) return

        const first = cancelRef.current
        const last = confirmRef.current
        const from = event.shiftKey ? first : last
        const to = event.shiftKey ? last : first
        if (event.target === from && to) {
          event.preventDefault()
          to.focus()
        }
      }}
      open
      showCloseButton={false}
      title={title}
      actions={
        <>
          <Button disabled={pending} onClick={onCancel} ref={cancelRef}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={onConfirm}
            ref={confirmRef}
            variant="danger"
          >
            {pending ? pendingConfirmLabel : confirmLabel}
          </Button>
        </>
      }
    >
      {error ? (
        <p className="text-sm font-semibold text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}
