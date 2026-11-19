import { useEffect, useRef, type ReactNode } from 'react'

import { Button, LucideIcon } from '../../../shared/ui'
import type { FinishReviewSummary } from '../model/finishReview'
import { TimerStage } from './TimerStage'

export type FinishReviewProps = Readonly<{
  summary: FinishReviewSummary
  formatDuration: (ms: number) => string
  restTarget: string
  controls?: ReactNode
  onContinue: () => void
  onSave: () => void
  pending?: boolean
  saving?: boolean
  error?: string | null
}>

export function FinishReview({
  summary,
  formatDuration,
  restTarget,
  controls,
  onContinue,
  onSave,
  pending = false,
  saving = false,
  error = null,
}: FinishReviewProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  return (
    <TimerStage
      phase="finishing"
      status="Finish review"
      context="SESSION DURATION"
      clock={formatDuration(summary.workoutDurationMs)}
      title="Save this workout?"
      titleId="finish-review-title"
      titleAsHeading
      titleRef={titleRef}
      caption="You can continue the session instead."
      completedSets={summary.setCount}
      elapsed={formatDuration(summary.workoutDurationMs)}
      restTarget={restTarget}
      controls={controls}
      adjustments={
        <span className="text-xs text-subtle">
          {summary.setCount} {summary.setCount === 1 ? 'set' : 'sets'} completed
        </span>
      }
      error={error}
      primaryAction={
        <Button
          disabled={pending}
          fullWidth
          onClick={onSave}
          size="large"
          variant="primary"
        >
          {saving ? 'Saving…' : 'Save session'}
          {!saving && <LucideIcon name="check" size={18} />}
        </Button>
      }
      footerActions={
        <Button disabled={pending} onClick={onContinue} variant="quiet">
          <LucideIcon name="arrow-left" size={15} />
          Continue workout
        </Button>
      }
    />
  )
}
