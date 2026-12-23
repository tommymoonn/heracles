import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  useLocation,
  useMatch,
  useNavigate,
  type NavigateOptions,
} from 'react-router-dom'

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
import { moveSessionMarks } from '../features/records/moveSessionMarks'
import { RecordsCache } from '../features/records/recordsCache'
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
import {
  AppShell,
  type AppPrimaryDestination,
  type AppShellDestination,
} from './shell/AppShell'
import { useWorkoutNavigationStatus } from '../features/workout'

type RecordsReturnContext =
  | Readonly<{
      representation: 'list'
      restoreFocusSessionId: string
    }>
  | Readonly<{
      representation: 'calendar'
      selectedDateKey: string
      restoreFocusSessionId: string
    }>

type SavedSessionNavigationState = Readonly<{
  kind: 'saved-session'
  sessionId: string
  recordsOrigin: RecordsOpenSessionContext
}>

type RecordsReturnNavigationState = Readonly<{
  kind: 'records-return'
  recordsReturnContext: RecordsReturnContext
}>

type AppNavigationState =
  SavedSessionNavigationState | RecordsReturnNavigationState

type SettingsNavigationState = Readonly<{
  kind: 'settings'
  backgroundPath: '/timer' | '/records'
  backgroundState: AppNavigationState | null
}>

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getRecordsOpenSessionContext(
  value: unknown,
): RecordsOpenSessionContext | null {
  if (!isObject(value)) return null
  if (value.representation === 'list') return { representation: 'list' }
  if (
    value.representation === 'calendar' &&
    typeof value.selectedDateKey === 'string'
  ) {
    return {
      representation: 'calendar',
      selectedDateKey: value.selectedDateKey,
    }
  }
  return null
}

function getRecordsReturnContext(value: unknown): RecordsReturnContext | null {
  if (!isObject(value) || typeof value.restoreFocusSessionId !== 'string') {
    return null
  }

  if (value.representation === 'list') {
    return {
      representation: 'list',
      restoreFocusSessionId: value.restoreFocusSessionId,
    }
  }

  if (
    value.representation === 'calendar' &&
    typeof value.selectedDateKey === 'string'
  ) {
    return {
      representation: 'calendar',
      selectedDateKey: value.selectedDateKey,
      restoreFocusSessionId: value.restoreFocusSessionId,
    }
  }

  return null
}

function getAppNavigationState(value: unknown): AppNavigationState | null {
  if (!isObject(value)) return null

  if (value.kind === 'saved-session' && typeof value.sessionId === 'string') {
    const recordsOrigin = getRecordsOpenSessionContext(value.recordsOrigin)
    if (recordsOrigin) {
      return {
        kind: 'saved-session',
        sessionId: value.sessionId,
        recordsOrigin,
      }
    }
  }

  if (value.kind === 'records-return') {
    const recordsReturnContext = getRecordsReturnContext(
      value.recordsReturnContext,
    )
    if (recordsReturnContext) {
      return { kind: 'records-return', recordsReturnContext }
    }
  }

  return null
}

function getSettingsNavigationState(
  value: unknown,
): SettingsNavigationState | null {
  if (
    !isObject(value) ||
    value.kind !== 'settings' ||
    (value.backgroundPath !== '/timer' && value.backgroundPath !== '/records')
  ) {
    return null
  }

  return {
    kind: 'settings',
    backgroundPath: value.backgroundPath,
    backgroundState: getAppNavigationState(value.backgroundState),
  }
}

function recordsReturnDestination(
  origin: RecordsOpenSessionContext,
  sessionId: string,
): RecordsReturnContext {
  if (origin.representation === 'calendar') {
    return {
      representation: 'calendar',
      selectedDateKey: origin.selectedDateKey,
      restoreFocusSessionId: sessionId,
    }
  }

  return {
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
  const navigate = useNavigate()
  const location = useLocation()
  // Resolves once the next page is on screen, its focus and scroll included.
  const pageCommittedRef = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    pageCommittedRef.current?.()
    pageCommittedRef.current = null
  }, [location.key])
  const navigateRecords = (options: NavigateOptions) =>
    new Promise<void>((resolve) => {
      pageCommittedRef.current?.()
      pageCommittedRef.current = resolve
      navigate('/records', options)
    })
  // Where the list was when a session was opened from it.
  const recordsScrollRef = useRef<number | null>(null)
  const settingsRoute = useMatch('/settings')
  const settingsOpen = settingsRoute !== null
  const settingsNavigation = getSettingsNavigationState(location.state)
  const backgroundPath = settingsOpen
    ? (settingsNavigation?.backgroundPath ?? '/timer')
    : location.pathname === '/records'
      ? '/records'
      : '/timer'
  const navigationState = settingsOpen
    ? (settingsNavigation?.backgroundState ?? null)
    : getAppNavigationState(location.state)
  const savedSession =
    navigationState?.kind === 'saved-session' ? navigationState : null
  const recordsReturnContext =
    navigationState?.kind === 'records-return'
      ? navigationState.recordsReturnContext
      : null
  const recordsVisible = backgroundPath === '/records'
  const activeDestination: AppShellDestination = settingsOpen
    ? 'settings'
    : recordsVisible
      ? 'records'
      : 'timer'
  const [runtime, setRuntime] = useState<WorkoutRuntimeContract | null>(null)
  const runtimeRef = useRef<WorkoutRuntimeContract | null>(null)
  const runtimeOpeningRef = useRef<Promise<WorkoutRuntimeContract> | null>(null)
  const pendingDataMutationsRef = useRef(new Set<Promise<unknown>>())
  const restoreExclusiveRef = useRef(false)
  const [restoreExclusive, setRestoreExclusive] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  // Records stays mounted behind Settings, so an import has to tell it that
  // the stored sessions changed.
  const [recordsRevision, setRecordsRevision] = useState(0)
  const navigationStatus = useWorkoutNavigationStatus(runtime, now, true)
  const recordsCache = useMemo(
    () => new RecordsCache(recordsLoader),
    [recordsLoader],
  )

  useEffect(() => {
    themeController.applyInitialTheme()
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

  // Read the sessions before Records is opened, and keep them current.
  useEffect(() => {
    if (!runtime) return undefined
    void recordsCache.load().catch(() => {
      // Records reads them itself and reports a failure there.
    })
    return runtime.subscribe((state) => {
      if (state.status === 'completed') recordsCache.add(state)
    })
  }, [recordsCache, runtime])

  const changeRestTarget = useCallback(
    (defaultRestDurationMs: number) => {
      const next = { ...workoutPreferences, defaultRestDurationMs }
      themeController.setWorkoutPreferences(next)
      setWorkoutPreferences(next)
    },
    [themeController, workoutPreferences],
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

  const coordinatedImportBackup = useCallback(async () => {
    const result = await runDataMutation(importBackup)
    if (result !== null) {
      setRecordsRevision((revision) => revision + 1)
      // Records is not mounted when Settings was opened from Timer.
      void recordsCache.load().catch(() => {})
    }
    return result
  }, [importBackup, recordsCache, runDataMutation])
  const coordinatedSavedSessionDeleter = useCallback(
    (sessionId: string) =>
      runDataMutation(async () => {
        await savedSessionDeleter(sessionId)
        recordsCache.remove(sessionId)
      }),
    [recordsCache, runDataMutation, savedSessionDeleter],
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

    if (next === 'timer') {
      navigate('/timer')
      return
    }

    if (savedSession) {
      // The tab leads to the top of Records, not back to a place in it.
      recordsScrollRef.current = null
      const returnState: RecordsReturnNavigationState = {
        kind: 'records-return',
        recordsReturnContext: recordsReturnDestination(
          savedSession.recordsOrigin,
          savedSession.sessionId,
        ),
      }
      navigate('/records', {
        ...(settingsOpen ? {} : { replace: true }),
        state: returnState,
      })
      return
    }

    if (recordsVisible) {
      if (settingsOpen) {
        navigate('/records', { state: navigationState })
      }
      return
    }

    navigate('/records')
  }

  const openSettings = () => {
    if (restoreExclusiveRef.current || settingsOpen) {
      return
    }

    navigate('/settings', {
      state: {
        kind: 'settings',
        backgroundPath: recordsVisible ? '/records' : '/timer',
        backgroundState: navigationState,
      } satisfies SettingsNavigationState,
    })
  }

  const returnToRecords = (
    recordsOrigin: RecordsOpenSessionContext,
    sessionId: string,
  ) => {
    const returnState: RecordsReturnNavigationState = {
      kind: 'records-return',
      recordsReturnContext: recordsReturnDestination(recordsOrigin, sessionId),
    }
    return navigateRecords({ replace: true, state: returnState })
  }

  let destinationContent
  if (recordsVisible && savedSession) {
    destinationContent = (
      <SavedSessionSurface
        deleteConfirmationRequired={
          savedSessionDeleteConfirmationRequired ?? confirmationRequired
        }
        deleteSession={coordinatedSavedSessionDeleter}
        cachedSession={recordsCache.find(savedSession.sessionId) ?? null}
        key={savedSession.sessionId}
        loadSession={savedSessionLoader}
        onDeleted={() =>
          void returnToRecords(
            savedSession.recordsOrigin,
            savedSession.sessionId,
          )
        }
        onBack={() =>
          moveSessionMarks(savedSession.sessionId, 'back', () =>
            returnToRecords(savedSession.recordsOrigin, savedSession.sessionId),
          )
        }
        sessionId={savedSession.sessionId}
        returnToCalendar={
          savedSession.recordsOrigin.representation === 'calendar'
        }
      />
    )
  } else if (recordsVisible) {
    destinationContent = (
      <RecordsDestination
        calendarReferenceTimestampMs={now()}
        {...(recordsReturnContext
          ? {
              initialRepresentation: recordsReturnContext.representation,
              ...(recordsReturnContext.representation === 'calendar'
                ? {
                    initialCalendarDateKey:
                      recordsReturnContext.selectedDateKey,
                  }
                : {}),
              restoreFocusSessionId: recordsReturnContext.restoreFocusSessionId,
              restoreScrollRef: recordsScrollRef,
            }
          : {})}
        cachedSessions={recordsCache.peek()}
        loadSessions={recordsCache.load}
        revision={recordsRevision}
        onStartWorkout={() => navigate('/timer')}
        onOpenSession={(sessionId, recordsOrigin) => {
          recordsScrollRef.current = window.scrollY
          moveSessionMarks(sessionId, 'open', () =>
            navigateRecords({
              state: {
                kind: 'saved-session',
                sessionId,
                recordsOrigin,
              } satisfies SavedSessionNavigationState,
            }),
          )
        }}
      />
    )
  } else if (runtime) {
    destinationContent = (
      <WorkoutTimer
        lowRiskConfirmationRequired={confirmationRequired}
        onRestTargetChange={changeRestTarget}
        onOpenSavedSession={(sessionId) => {
          recordsScrollRef.current = null
          moveSessionMarks(sessionId, 'open', () =>
            navigateRecords({
              state: {
                kind: 'saved-session',
                sessionId,
                recordsOrigin: { representation: 'list' },
              } satisfies SavedSessionNavigationState,
            }),
          )
        }}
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
        className="grid min-h-[548px] place-content-center gap-4 rounded-control border border-line bg-surface px-6 text-center"
      >
        <p className="text-xs font-bold uppercase tracking-[0.07em] text-muted">
          Timer
        </p>
        <h1 id="timer-loading-title">
          {loadError ? 'Timer unavailable' : 'Loading timer'}
        </h1>
        {loadError ? (
          <>
            <p className="text-sm text-muted" role="alert">
              Unable to load the active workout. Try again.
            </p>
            <Button onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
              Retry
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted">Checking for an active workout.</p>
        )}
      </section>
    )
  }

  const settingsContent = settingsOpen ? (
    <SettingsSurface
      backup={backup}
      importBackup={coordinatedImportBackup}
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
      themeController={themeController}
      activeDestination={activeDestination}
      activeWorkoutStatus={navigationStatus}
      interactionDisabled={restoreExclusive}
      onNavigate={navigatePrimary}
      onOpenSettings={openSettings}
    >
      <div className={settingsOpen ? 'hidden' : 'contents'}>
        {destinationContent}
      </div>
      {settingsContent}
    </AppShell>
  )
}
