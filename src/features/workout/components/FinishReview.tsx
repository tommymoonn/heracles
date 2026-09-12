import { useEffect, useRef, type ReactNode } from 'react'

import { Button } from '../../../shared/ui'
import type { FinishReviewSummary } from '../model/finishReview'

import './FinishReview.css'

export type FinishReviewProps = Readonly<{
  summary: FinishReviewSummary
  formatDuration: (ms: number) => string
  onContinue: () => void
  onSave: () => void
  pending?: boolean
  saving?: boolean
  error?: string | null
  secondaryActions?: ReactNode
}>

export function FinishReview({
  summary,
  formatDuration,
  onContinue,
  onSave,
  pending = false,
  saving = false,
  error = null,
  secondaryActions,
}: FinishReviewProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  return (
    <section
      aria-busy={pending}
      aria-labelledby="finish-review-title"
      aria-describedby="finish-review-description"
      className="finish-review"
    >
      <div className="finish-review__content">
        <header className="finish-review__header">
          <div className="finish-review__topline">
            <p className="finish-review__eyebrow">Finish review</p>
            {secondaryActions}
          </div>
          <h1 id="finish-review-title" ref={titleRef} tabIndex={-1}>
            Finish workout
          </h1>
          <p
            className="finish-review__description"
            id="finish-review-description"
          >
            Review this session. You can still continue the workout.
          </p>
        </header>

        <dl className="finish-review__summary">
          <div className="finish-review__summary-row">
            <dt>Workout duration</dt>
            <dd>{formatDuration(summary.workoutDurationMs)}</dd>
          </div>
          <div className="finish-review__summary-row">
            <dt>Sets</dt>
            <dd>{summary.setCount}</dd>
          </div>
          <div className="finish-review__summary-row">
            <dt>Total rest interval</dt>
            <dd>{formatDuration(summary.totalPostSetIntervalMs)}</dd>
          </div>
        </dl>

        <div className="finish-review__actions">
          <Button
            disabled={pending}
            fullWidth
            onClick={onSave}
            variant="primary"
          >
            {saving ? 'Saving…' : 'Save session'}
          </Button>
          <Button disabled={pending} fullWidth onClick={onContinue}>
            Continue workout
          </Button>
        </div>

        {error ? (
          <p className="finish-review__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  )
}
