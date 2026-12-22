import type { ReactNode } from 'react'

import { Button } from '../../../shared/ui'
import { TimerStage } from './TimerStage'

export type SaveSuccessProps = Readonly<{
  duration: string
  completedAtMs: readonly number[]
  onStartNewWorkout: () => void
  onViewSavedSession?: () => void
  controls?: ReactNode
}>

export function SaveSuccess({
  duration,
  completedAtMs,
  onStartNewWorkout,
  onViewSavedSession,
  controls,
}: SaveSuccessProps) {
  return (
    <TimerStage
      completedAtMs={completedAtMs}
      controls={controls}
      footerActions={<Button onClick={onStartNewWorkout}>New workout</Button>}
      line="Saved to Records"
      lineAsHeading
      numeral={{ time: duration }}
      phase="saved"
      primaryAction={
        <Button
          disabled={!onViewSavedSession}
          onClick={onViewSavedSession}
          variant="primary"
        >
          View workout
        </Button>
      }
    />
  )
}
