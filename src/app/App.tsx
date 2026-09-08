import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'

import {
  RecordsDestination,
  type RecordsOpenSessionContext,
} from '../features/records/components/RecordsDestination'
import { SavedSessionSurface } from '../features/records/components/SavedSessionSurface'
import { exportBackup } from '../features/data/backupExport'
import { importBackupFromNativeFileInput } from '../features/data/backupImport'
import {
  restoreBackupFromNativeFileInput,
  type BackupRestoreMutationLifecycle,
} from '../features/data/backupRestore'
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
  backup?: () => ReturnType<typeof exportBackup>
  importBackup?: () => ReturnType<typeof importBackupFromNativeFileInput>
  restore?: (
    lifecycle?: BackupRestoreMutationLifecycle,
  ) => ReturnType<typeof restoreBackupFromNativeFileInput>
  reloadApplication?: () => void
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
  backup = () => exportBackup(),
  importBackup = () => importBackupFromNativeFileInput(),
  restore = (lifecycle) => restoreBackupFromNativeFileInput(lifecycle),
  reloadApplication = () => window.location.reload(),
  recordsLoader = loadCompletedRecordsSessions,
  savedSessionLoader = loadSavedRecordsSession,
  savedSessionDeleter = deleteSavedRecordsSession,
  savedSessionDeleteConfirmationRequired,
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
  const [confirmationRequired, setConfirmationRequired] = useState(
    () => themeController.getSettings().confirmLowRiskDestructiveActions,
  )
  const settingsButtonRef = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const recordsRoute = useMatch('/records')
  const settingsRoute = useMatch('/settings')
  const settingsOpen = settingsRoute !== null
  const [runtime, setRuntime] = useState<WorkoutRuntimeContract | null>(null)
  const runtimeRef = useRef<WorkoutRuntimeContract | null>(null)
  const runtimeOpeningRef = useRef<Promise<WorkoutRuntimeContract> | null>(null)
  const pendingDataMutationsRef = useRef(new Set<Promise<unknown>>())
  const restoreExclusiveRef = useRef(false)
  const [restoreExclusive, setRestoreExclusive] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [destination, setDestination] = useState<AppDestination>(() => ({
    kind: recordsRoute ? 'records' : 'timer',
  }))

  useEffect(() => {
    if (restoreExclusiveRef.current || settingsOpen) {
      return
    }

    setDestination((current) => {
      if (recordsRoute) {
        return current.kind === 'timer' ? { kind: 'records' } : current
      }

      return current.kind === 'timer' ? current : { kind: 'timer' }
    })
  }, [recordsRoute, settingsOpen])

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
    const openingRuntime = openRuntime()
    runtimeOpeningRef.current = openingRuntime

    void openingRuntime
      .then((nextRuntime) => {
        if (runtimeOpeningRef.current === openingRuntime) {
          runtimeOpeningRef.current = null
        }

        if (!active || restoreExclusiveRef.current) {
          void nextRuntime.dispose()
          return
        }

        resolvedRuntime = nextRuntime
        runtimeRef.current = nextRuntime
        setLoadError(false)
        setRuntime(nextRuntime)
      })
      .catch(() => {
        if (runtimeOpeningRef.current === openingRuntime) {
          runtimeOpeningRef.current = null
        }

        if (active && !restoreExclusiveRef.current) {
          runtimeRef.current = null
          setRuntime(null)
          setLoadError(true)
        }
      })

    return () => {
      active = false
      if (resolvedRuntime) {
        if (runtimeRef.current === resolvedRuntime) {
          runtimeRef.current = null
        }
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

  const subscribeRuntime = useCallback(
    (listener: () => void) =>
      runtime ? runtime.subscribe(() => listener()) : () => undefined,
    [runtime],
  )
  const getRuntimeSnapshot = useCallback(
    () => runtime?.getState() ?? null,
    [runtime],
  )
  const runtimeState = useSyncExternalStore(
    subscribeRuntime,
    getRuntimeSnapshot,
    getRuntimeSnapshot,
  )

  const runDataMutation = useCallback(
    <T,>(mutation: () => Promise<T>): Promise<T> => {
      if (restoreExclusiveRef.current) {
        return Promise.reject(
          new Error('Restore is replacing the local installation.'),
        )
      }

      const pendingMutation = mutation()
      pendingDataMutationsRef.current.add(pendingMutation)
      return pendingMutation.finally(() => {
        pendingDataMutationsRef.current.delete(pendingMutation)
      })
    },
    [],
  )

  const coordinatedImportBackup = useCallback(
    () => runDataMutation(importBackup),
    [importBackup, runDataMutation],
  )
  const coordinatedSavedSessionDeleter = useCallback(
    (sessionId: string) =>
      runDataMutation(() => savedSessionDeleter(sessionId)),
    [runDataMutation, savedSessionDeleter],
  )

  const beginRestoreMutation = useCallback(async () => {
    if (restoreExclusiveRef.current) {
      return
    }

    restoreExclusiveRef.current = true
    setRestoreExclusive(true)

    const currentRuntime = runtimeRef.current
    const openingRuntime = runtimeOpeningRef.current
    const pendingDataMutations = [...pendingDataMutationsRef.current]

    const runtimeQuiescence = (async () => {
      if (currentRuntime) {
        await currentRuntime.dispose()
      }

      if (openingRuntime) {
        try {
          const openedRuntime = await openingRuntime
          if (openedRuntime !== currentRuntime) {
            await openedRuntime.dispose()
          }
        } catch {
          // A failed runtime open has no writer left to quiesce.
        }
      }
    })()

    await Promise.all([
      runtimeQuiescence,
      Promise.allSettled(pendingDataMutations),
    ])

    runtimeRef.current = null
    setRuntime(null)
  }, [])

  const navigatePrimary = (next: AppPrimaryDestination) => {
    if (restoreExclusiveRef.current) {
      return
    }

    setDestination({ kind: next })
    navigate(`/${next}`)
  }

  const closeSettings = () => {
    if (restoreExclusiveRef.current) {
      return
    }

    const openedInApp =
      typeof location.state === 'object' &&
      location.state !== null &&
      'settingsBackground' in location.state &&
      location.state.settingsBackground === true

    if (openedInApp) {
      navigate(-1)
    } else {
      navigate('/timer', { replace: true })
    }
    settingsButtonRef.current?.focus()
  }

  const activePrimaryDestination: AppPrimaryDestination =
    destination.kind === 'timer' ? 'timer' : 'records'
  const workoutActive =
    runtimeState !== null &&
    runtimeState.status !== 'idle' &&
    runtimeState.status !== 'completed'
  const activeWorkoutStatus = workoutActive
    ? runtimeState.status === 'paused'
      ? 'paused'
      : 'active'
    : undefined
  const timerVisible = !settingsOpen && destination.kind === 'timer'

  let destinationContent
  if (destination.kind === 'records') {
    destinationContent = (
      <RecordsDestination
        calendarReferenceTimestampMs={now()}
        {...(destination.representation !== undefined
          ? { initialRepresentation: destination.representation }
          : {})}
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
    destinationContent = (
      <SavedSessionSurface
        deleteConfirmationRequired={
          savedSessionDeleteConfirmationRequired ?? confirmationRequired
        }
        deleteSession={coordinatedSavedSessionDeleter}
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
    destinationContent = (
      <WorkoutTimer
        discardConfirmationRequired={confirmationRequired}
        now={now}
        runtime={runtime}
        {...(createId ? { createId } : {})}
        restTargetMs={restTargetMs ?? workoutPreferences.defaultRestDurationMs}
      />
    )
  } else {
    destinationContent = (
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

  const settingsContent = settingsOpen ? (
    <SettingsSurface
      backup={backup}
      importBackup={coordinatedImportBackup}
      onBack={closeSettings}
      onConfirmationPreferenceChange={setConfirmationRequired}
      onRestoreCompleted={reloadApplication}
      onRestoreMutationStarting={beginRestoreMutation}
      onRestoreRecoveryRequired={reloadApplication}
      onWorkoutSettingsChange={setWorkoutPreferences}
      restore={restore}
      themePreferenceController={themeController}
    />
  ) : null

  return (
    <AppShell
      activeDestination={activePrimaryDestination}
      {...(!timerVisible && activeWorkoutStatus ? { activeWorkoutStatus } : {})}
      interactionDisabled={restoreExclusive}
      onNavigate={navigatePrimary}
      onOpenSettings={() => {
        if (!restoreExclusiveRef.current && !settingsOpen) {
          navigate('/settings', { state: { settingsBackground: true } })
        }
      }}
      settingsButtonRef={settingsButtonRef}
    >
      <div
        hidden={settingsOpen}
        style={{ display: settingsOpen ? 'none' : 'contents' }}
      >
        {destinationContent}
      </div>
      {settingsContent}
    </AppShell>
  )
}
