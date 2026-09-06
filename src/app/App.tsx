import { useCallback, useEffect, useRef, useState } from 'react'

import {
  RecordsDestination,
  type RecordsOpenSessionContext,
} from '../features/records/components/RecordsDestination'
import { SavedSessionSurface } from '../features/records/components/SavedSessionSurface'
import { SettingsSurface } from '../features/settings/components/SettingsSurface'
import {
  createThemePreferenceController,
  type ThemePreferenceControllerContract,
  type WorkoutPreferences,
} from '../features/settings/themePreference'
import {
  deleteSavedRecordsSession,
  loadCompletedRecordsSessions,
  loadSavedRecordsSession,
  type RecordsSessionLoader,
  type SavedSessionDeleter,
  type SavedSessionLoader,
} from '../features/records/recordsData'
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
import { AppShell, type AppPrimaryDestination } from './shell/AppShell'

type RecordsDestinationState = Readonly<{
  kind: 'records'
  restoreFocusSessionId?: string
  representation?: 'list' | 'calendar'
  selectedDateKey?: string
}>

type AppDestination =
  | Readonly<{ kind: 'timer' }>
  | RecordsDestinationState
  | Readonly<{
      kind: 'saved-session'
      sessionId: string
      recordsOrigin: RecordsOpenSessionContext
    }>

function recordsReturnDestination(
  origin: RecordsOpenSessionContext,
  sessionId: string,
): RecordsDestinationState {
  if (origin.representation === 'calendar') {
    return {
      kind: 'records',
      representation: 'calendar',
      selectedDateKey: origin.selectedDateKey,
      restoreFocusSessionId: sessionId,
    }
  }

  return {
    kind: 'records',
    representation: 'list',
    restoreFocusSessionId: sessionId,
  }
}

export type AppProps = Readonly<{
  runtimeFactory?: () => Promise<WorkoutRuntimeContract>
  recordsLoader?: RecordsSessionLoader
  savedSessionLoader?: SavedSessionLoader
  savedSessionDeleter?: SavedSessionDeleter
  savedSessionDeleteConfirmationRequired?: boolean
  createId?: WorkoutTimerProps['createId']
  now?: WorkoutTimerProps['now']
  restTargetMs?: WorkoutTimerProps['restTargetMs']
  restSoundEnabled?: boolean
  repeatRestAlertEnabled?: boolean
  alertService?: RestAlertServiceContract
  themePreferenceController?: ThemePreferenceControllerContract
}>

export function App({
  runtimeFactory,
  recordsLoader = loadCompletedRecordsSessions,
  savedSessionLoader = loadSavedRecordsSession,
  savedSessionDeleter = deleteSavedRecordsSession,
  savedSessionDeleteConfirmationRequired = true,
  createId,
  now = Date.now,
  restTargetMs,
  restSoundEnabled,
  repeatRestAlertEnabled,
  alertService,
  themePreferenceController,
}: AppProps) {
  const [themeController] = useState<ThemePreferenceControllerContract>(
    () => themePreferenceController ?? createThemePreferenceController(),
  )
  const [workoutPreferences, setWorkoutPreferences] =
    useState<WorkoutPreferences>(() => {
      const settings = themeController.getSettings()
      return {
        defaultRestDurationMs: settings.defaultRestDurationMs,
        restSoundEnabled: settings.restSoundEnabled,
        repeatRestAlertEnabled: settings.repeatRestAlertEnabled,
      }
    })
  const initialWorkoutPreferencesRef = useRef(workoutPreferences)
  const settingsButtonRef = useRef<HTMLButtonElement>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [runtime, setRuntime] = useState<WorkoutRuntimeContract | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [destination, setDestination] = useState<AppDestination>({
    kind: 'timer',
  })

  useEffect(() => {
    themeController.start()
    return () => themeController.dispose()
  }, [themeController])

  const openRuntime = useCallback(
    () =>
      runtimeFactory
        ? runtimeFactory()
        : openWorkoutRuntime({
            now,
            restSoundEnabled:
              restSoundEnabled ??
              initialWorkoutPreferencesRef.current.restSoundEnabled,
            repeatRestAlertEnabled:
              repeatRestAlertEnabled ??
              initialWorkoutPreferencesRef.current.repeatRestAlertEnabled,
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

  useEffect(() => {
    if (!runtime) {
      return
    }

    runtime.updateRestAlertSettings({
      soundEnabled: restSoundEnabled ?? workoutPreferences.restSoundEnabled,
      repeatEnabled:
        repeatRestAlertEnabled ?? workoutPreferences.repeatRestAlertEnabled,
    })
  }, [
    repeatRestAlertEnabled,
    restSoundEnabled,
    runtime,
    workoutPreferences.repeatRestAlertEnabled,
    workoutPreferences.restSoundEnabled,
  ])

  const navigatePrimary = (next: AppPrimaryDestination) => {
    setSettingsOpen(false)
    setDestination({ kind: next })
  }

  const closeSettings = () => {
    setSettingsOpen(false)
    settingsButtonRef.current?.focus()
  }

  const activePrimaryDestination: AppPrimaryDestination =
    destination.kind === 'timer' ? 'timer' : 'records'

  let content
  if (settingsOpen) {
    content = (
      <SettingsSurface
        onBack={closeSettings}
        onWorkoutSettingsChange={setWorkoutPreferences}
        themePreferenceController={themeController}
      />
    )
  } else if (destination.kind === 'records') {
    content = (
      <RecordsDestination
        calendarReferenceTimestampMs={now()}
        initialRepresentation={destination.representation ?? 'list'}
        loadSessions={recordsLoader}
        onOpenSession={(sessionId, recordsOrigin) =>
          setDestination({ kind: 'saved-session', sessionId, recordsOrigin })
        }
        {...(destination.selectedDateKey !== undefined
          ? { initialCalendarDateKey: destination.selectedDateKey }
          : {})}
        {...(destination.restoreFocusSessionId !== undefined
          ? { restoreFocusSessionId: destination.restoreFocusSessionId }
          : {})}
      />
    )
  } else if (destination.kind === 'saved-session') {
    content = (
      <SavedSessionSurface
        deleteConfirmationRequired={savedSessionDeleteConfirmationRequired}
        deleteSession={savedSessionDeleter}
        loadSession={savedSessionLoader}
        onDeleted={() =>
          setDestination(
            recordsReturnDestination(
              destination.recordsOrigin,
              destination.sessionId,
            ),
          )
        }
        onBack={() =>
          setDestination(
            recordsReturnDestination(
              destination.recordsOrigin,
              destination.sessionId,
            ),
          )
        }
        sessionId={destination.sessionId}
      />
    )
  } else if (runtime) {
    content = (
      <WorkoutTimer
        now={now}
        runtime={runtime}
        {...(createId ? { createId } : {})}
        restTargetMs={restTargetMs ?? workoutPreferences.defaultRestDurationMs}
      />
    )
  } else {
    content = (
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
    )
  }

  return (
    <AppShell
      activeDestination={activePrimaryDestination}
      onNavigate={navigatePrimary}
      onOpenSettings={() => setSettingsOpen(true)}
      settingsButtonRef={settingsButtonRef}
    >
      {content}
    </AppShell>
  )
}
