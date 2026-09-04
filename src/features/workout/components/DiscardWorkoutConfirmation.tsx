import { useEffect, useRef } from 'react'

import { Button } from '../../../shared/ui'

import './DiscardWorkoutConfirmation.css'

export type DiscardWorkoutConfirmationProps = Readonly<{
  error?: string | null
  onCancel: () => void
  onConfirm: () => void
  pending?: boolean
}>

export function DiscardWorkoutConfirmation({
  error = null,
  onCancel,
  onConfirm,
  pending = false,
}: DiscardWorkoutConfirmationProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  return (
    <section
      aria-busy={pending}
      aria-describedby="discard-workout-description"
      aria-labelledby="discard-workout-title"
      className="discard-confirmation"
    >
      <header className="discard-confirmation__header">
        <p className="discard-confirmation__eyebrow">Destructive action</p>
        <h1 id="discard-workout-title" ref={titleRef} tabIndex={-1}>
          Discard workout?
        </h1>
        <p
          className="discard-confirmation__description"
          id="discard-workout-description"
        >
          This permanently removes the active unsaved workout. Saved sessions
          are not affected.
        </p>
      </header>

      <div className="discard-confirmation__actions">
        <Button disabled={pending} fullWidth onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="discard-confirmation__confirm"
          disabled={pending}
          fullWidth
          onClick={onConfirm}
        >
          {pending ? 'Discarding…' : 'Discard workout'}
        </Button>
      </div>

      {error ? (
        <p className="discard-confirmation__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
