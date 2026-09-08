import { useEffect, useId, useRef } from 'react'

import { Button } from './Button'

import './BlockingConfirmation.css'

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
  const titleId = useId()
  const descriptionId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  return (
    <section
      aria-busy={pending}
      aria-describedby={descriptionId}
      aria-labelledby={titleId}
      className="ui-blocking-confirmation"
      data-app-blocking-surface
    >
      <header className="ui-blocking-confirmation__header">
        <h1 id={titleId} ref={titleRef} tabIndex={-1}>
          {title}
        </h1>
        <p className="ui-blocking-confirmation__description" id={descriptionId}>
          {description}
        </p>
      </header>

      <div className="ui-blocking-confirmation__actions">
        <Button
          disabled={pending}
          fullWidth
          onClick={onConfirm}
          variant="destructive"
        >
          {pending ? pendingConfirmLabel : confirmLabel}
        </Button>
        <Button disabled={pending} fullWidth onClick={onCancel}>
          Cancel
        </Button>
      </div>

      {error ? (
        <p className="ui-blocking-confirmation__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
