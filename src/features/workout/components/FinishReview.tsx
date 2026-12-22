import { useEffect, useRef, type ReactNode } from 'react'

import { formatClock } from '../../../shared/lib/duration'
import { Button } from '../../../shared/ui'
import type { FinishReviewSummary } from '../model/finishReview'
import { TimerStage } from './TimerStage'

export type FinishReviewProps = Readonly<{
  summary: FinishReviewSummary
  completedAtMs: readonly number[]
  controls?: ReactNode
  onContinue: () => void
  onSave: () => void
  pending?: boolean
  saving?: boolean
  error?: string | null
}>

export function FinishReview({
  summary,
  completedAtMs,
  controls,
  onContinue,
  onSave,
  pending = false,
  saving = false,
  error = null,
}: FinishReviewProps) {
  const lineRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    lineRef.current?.focus()
  }, [])

  const sets =
    summary.setCount === 0
      ? 'No sets'
      : `${summary.setCount} ${summary.setCount === 1 ? 'set' : 'sets'}`

  return (
    <TimerStage
      completedAtMs={completedAtMs}
      controls={controls}
      error={error}
      footerActions={
        <Button disabled={pending} onClick={onContinue}>
          Keep going
        </Button>
      }
      line={`${sets}. Save this workout?`}
      lineAsHeading
      lineRef={lineRef}
      numeral={{ time: formatClock(summary.workoutDurationMs) }}
      phase="finishing"
      primaryAction={
        <Button disabled={pending} onClick={onSave} variant="primary">
          {saving ? 'Saving…' : 'Save workout'}
        </Button>
      }
    />
  )
}
