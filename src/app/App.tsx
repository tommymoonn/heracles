import { useCallback, useEffect, useState } from 'react'

import { Button } from '../shared/ui'
import {
  WorkoutTimer,
  type WorkoutTimerProps,
} from '../features/workout/components/WorkoutTimer'
import {
  openWorkoutRuntime,
  type WorkoutRuntimeContract,
} from '../features/workout/runtime/workoutRuntime'
import type { RestAlertServiceContract } from '../features/workout/services/restAlertService'
import { AppShell } from './shell/AppShell'

export type AppProps = Readonly<{
  runtimeFactory?: () => Promise<WorkoutRuntimeContract>
  createId?: WorkoutTimerProps['createId']
  now?: WorkoutTimerProps['now']
  restTargetMs?: WorkoutTimerProps['restTargetMs']
  restSoundEnabled?: boolean
  repeatRestAlertEnabled?: boolean
  alertService?: RestAlertServiceContract
}>

export function App({
  runtimeFactory,
  createId,
  now = Date.now,
  restTargetMs,
  restSoundEnabled = true,
  repeatRestAlertEnabled = false,
  alertService,
}: AppProps) {
  const [runtime, setRuntime] = useState<WorkoutRuntimeContract | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)

  const openRuntime = useCallback(
    () =>
      runtimeFactory
        ? runtimeFactory()
        : openWorkoutRuntime({
            now,
            restSoundEnabled,
            repeatRestAlertEnabled,
            ...(alertService ? { alertService } : {}),
          }),
    [
      alertService,
      now,
      repeatRestAlertEnabled,
      restSoundEnabled,
      runtimeFactory,
    ],
  )

  useEffect(() => {
    let active = true
    let resolvedRuntime: WorkoutRuntimeContract | null = null

    void openRuntime()
      .then((nextRuntime) => {
        if (!active) {
          void nextRuntime.dispose()
          return
        }

        resolvedRuntime = nextRuntime
        setLoadError(false)
        setRuntime(nextRuntime)
      })
      .catch(() => {
        if (active) {
          setRuntime(null)
          setLoadError(true)
        }
      })

    return () => {
      active = false
      if (resolvedRuntime) {
        void resolvedRuntime.dispose()
      }
    }
  }, [loadAttempt, openRuntime])

  return (
    <AppShell>
      {runtime ? (
        <WorkoutTimer
          now={now}
          runtime={runtime}
          {...(createId ? { createId } : {})}
          {...(restTargetMs !== undefined ? { restTargetMs } : {})}
        />
      ) : (
        <section
          aria-labelledby="timer-loading-title"
          className="timer-surface timer-surface--loading"
        >
          <p className="timer-surface__eyebrow">Timer</p>
          <h1 id="timer-loading-title">
            {loadError ? 'Timer unavailable' : 'Loading timer'}
          </h1>
          {loadError ? (
            <>
              <p className="timer-surface__message" role="alert">
                Unable to load the active workout. Try again.
              </p>
              <Button onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                Retry
              </Button>
            </>
          ) : (
            <p className="timer-surface__message">
              Checking for an active workout.
            </p>
          )}
        </section>
      )}
    </AppShell>
  )
}
