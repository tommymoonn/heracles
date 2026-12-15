import type { ReactNode } from 'react'

import { Button, LucideIcon } from '../../../shared/ui'
import { TimerStage } from './TimerStage'

export type SaveSuccessProps = Readonly<{
  duration: string
  completedSets: number
  restTarget: string
  onStartNewWorkout: () => void
  onViewSavedSession?: () => void
  controls?: ReactNode
}>

export function SaveSuccess({
  duration,
  completedSets,
  restTarget,
  onStartNewWorkout,
  onViewSavedSession,
  controls,
}: SaveSuccessProps) {
  return (
    <TimerStage
      celebrate
      phase="saved"
      status="Saved"
      context="SESSION DURATION"
      clock={duration}
      title="Workout recorded"
      titleAsHeading
      titleId="save-success-title"
      caption="Saved locally. View it in Records."
      completedSets={completedSets}
      elapsed={duration}
      restTarget={restTarget}
      controls={controls}
      adjustments={
        <span className="text-xs text-success">Saved to Records</span>
      }
      primaryAction={
        <Button
          disabled={!onViewSavedSession}
          fullWidth
          onClick={onViewSavedSession}
          size="large"
          variant="primary"
        >
          View saved session
          <LucideIcon name="arrow-right" size={18} />
        </Button>
      }
      footerActions={
        <Button onClick={onStartNewWorkout} variant="quiet">
          <LucideIcon name="plus" size={15} />
          Start new workout
        </Button>
      }
    />
  )
}
