import { useEffect, useRef, useState } from 'react'

import { exportBackup } from '../../data/backupExport'
import {
  formatSessionImportSummary,
  importBackupFromNativeFileInput,
} from '../../data/backupImport'
import {
  restoreBackupFromNativeFileInput,
  type BackupRestoreMutationLifecycle,
} from '../../data/backupRestore'

import type { AppSettings, AppTheme } from '../../../storage/settingsStorage'
import { formatDuration } from '../../../shared/lib/duration'
import {
  Button,
  Field,
  LucideIcon,
  SegmentedControl,
  Switch,
} from '../../../shared/ui'
import type {
  ThemePreferenceControllerContract,
  WorkoutPreferences,
} from '../themePreference'

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
] as const

const REST_PRESETS = [60, 90, 120, 180] as const

type RestDurationDraft = Readonly<{
  minutes: string
  seconds: string
}>

type RestDurationErrors = Readonly<{
  minutes: boolean
  seconds: boolean
}>

type DataFeedback = Readonly<{
  kind: 'success' | 'error'
  title: string
  message: string
}>

function workoutPreferencesFrom(settings: AppSettings): WorkoutPreferences {
  return {
    defaultRestDurationMs: settings.defaultRestDurationMs,
    restSoundEnabled: settings.restSoundEnabled,
    repeatRestAlertEnabled: settings.repeatRestAlertEnabled,
  }
}

function restDurationDraftFrom(milliseconds: number): RestDurationDraft {
  const totalSeconds = Math.floor(milliseconds / 1_000)
  return {
    minutes: String(Math.floor(totalSeconds / 60)),
    seconds: String(totalSeconds % 60).padStart(2, '0'),
  }
}

export interface SettingsSurfaceProps {
  backup?: () => ReturnType<typeof exportBackup>
  importBackup?: () => ReturnType<typeof importBackupFromNativeFileInput>
  onConfirmationPreferenceChange?: (required: boolean) => void
  onRestoreCompleted?: () => void
  onRestoreMutationStarting?: () => void | Promise<void>
  onRestoreRecoveryRequired?: () => void
  onWorkoutSettingsChange?: (preferences: WorkoutPreferences) => void
  restore?: (
    lifecycle?: BackupRestoreMutationLifecycle,
  ) => ReturnType<typeof restoreBackupFromNativeFileInput>
  themePreferenceController: ThemePreferenceControllerContract
}

export function SettingsSurface({
  backup = () => exportBackup(),
  importBackup = () => importBackupFromNativeFileInput(),
  onConfirmationPreferenceChange,
  onRestoreCompleted,
  onRestoreMutationStarting,
  onRestoreRecoveryRequired,
  onWorkoutSettingsChange,
  restore = (lifecycle) => restoreBackupFromNativeFileInput(lifecycle),
  themePreferenceController,
}: SettingsSurfaceProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const minutesInputRef = useRef<HTMLInputElement>(null)
  const secondsInputRef = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(false)
  const [restoreMutationStarted, setRestoreMutationStarted] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(() =>
    themePreferenceController.getSettings(),
  )
  const [restDraft, setRestDraft] = useState(() =>
    restDurationDraftFrom(settings.defaultRestDurationMs),
  )
  const [restDraftTouched, setRestDraftTouched] = useState(false)
  const [restErrors, setRestErrors] = useState<RestDurationErrors>({
    minutes: false,
    seconds: false,
  })
  const [restMessage, setRestMessage] = useState('')
  const [restMessageIsError, setRestMessageIsError] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [dataPending, setDataPending] = useState<
    'backup' | 'import' | 'restore' | null
  >(null)
  const [dataFeedback, setDataFeedback] = useState<DataFeedback | null>(null)

  useEffect(() => {
    mountedRef.current = true
    headingRef.current?.focus()
    return () => {
      mountedRef.current = false
    }
  }, [])

  const changeTheme = (nextTheme: AppTheme) => {
    try {
      themePreferenceController.setPreference(nextTheme)
      setSettings((current) => ({ ...current, theme: nextTheme }))
      setSaveError(null)
    } catch {
      setSaveError('Unable to save theme preference. Try again.')
    }
  }

  const changeWorkoutPreferences = (next: WorkoutPreferences) => {
    try {
      const nextSettings = themePreferenceController.setWorkoutPreferences(next)
      setSettings(nextSettings)
      setSaveError(null)
      onWorkoutSettingsChange?.(workoutPreferencesFrom(nextSettings))
      return true
    } catch {
      setSaveError('Unable to save workout settings. Try again.')
      return false
    }
  }

  const saveRestDuration = () => {
    const minutesText = restDraft.minutes.trim()
    const secondsText = restDraft.seconds.trim()
    const minutes = Number(minutesText)
    const seconds = Number(secondsText)
    const nextErrors = {
      minutes:
        !/^\d+$/.test(minutesText) ||
        !Number.isInteger(minutes) ||
        minutes > 999,
      seconds:
        !/^\d+$/.test(secondsText) ||
        !Number.isInteger(seconds) ||
        seconds > 59,
    }

    setRestErrors(nextErrors)
    if (nextErrors.minutes || nextErrors.seconds) {
      setRestMessage('Correct the marked field and try again.')
      setRestMessageIsError(true)
      if (nextErrors.minutes) minutesInputRef.current?.focus()
      else secondsInputRef.current?.focus()
      return
    }

    if (restDraftTouched) {
      const saved = changeWorkoutPreferences({
        ...workoutPreferencesFrom(settings),
        defaultRestDurationMs: (minutes * 60 + seconds) * 1_000,
      })
      if (!saved) return
      setRestDraftTouched(false)
    }

    setRestMessage('Saved. Applies to new rest periods.')
    setRestMessageIsError(false)
  }

  const applyRestPreset = (seconds: number) => {
    const saved = changeWorkoutPreferences({
      ...workoutPreferencesFrom(settings),
      defaultRestDurationMs: seconds * 1_000,
    })
    if (!saved) return

    setRestDraft({
      minutes: String(Math.floor(seconds / 60)),
      seconds: String(seconds % 60).padStart(2, '0'),
    })
    setRestDraftTouched(false)
    setRestErrors({ minutes: false, seconds: false })
    setRestMessage('Saved. Applies to new rest periods.')
    setRestMessageIsError(false)
  }

  const changeRestDraft = (field: keyof RestDurationDraft, value: string) => {
    setRestDraft((current) => ({ ...current, [field]: value }))
    setRestDraftTouched(true)
    setRestErrors((current) => ({ ...current, [field]: false }))
    setRestMessage('')
    setRestMessageIsError(false)
    setSaveError(null)
  }

  const changeConfirmationPreference = (required: boolean) => {
    try {
      const nextSettings =
        themePreferenceController.setConfirmationPreference(required)
      setSettings(nextSettings)
      setSaveError(null)
      onConfirmationPreferenceChange?.(required)
    } catch {
      setSaveError('Unable to save confirmation preference. Try again.')
    }
  }

  const createBackup = async () => {
    setDataPending('backup')
    setDataFeedback(null)
    try {
      const result = await backup()
      if (!mountedRef.current) return
      setDataFeedback({
        kind: 'success',
        title: 'Backup result',
        message: `Backup created: ${result.filename} · ${result.sessionCount} sessions`,
      })
    } catch {
      if (!mountedRef.current) return
      setDataFeedback({
        kind: 'error',
        title: 'Backup could not be processed',
        message: 'Unable to create backup. Try again.',
      })
    } finally {
      if (mountedRef.current) setDataPending(null)
    }
  }

  const importSessions = async () => {
    setDataPending('import')
    setDataFeedback(null)
    try {
      const result = await importBackup()
      if (!mountedRef.current) return
      if (result !== null) {
        setDataFeedback({
          kind: 'success',
          title: 'Backup result',
          message: formatSessionImportSummary(result),
        })
      }
    } catch {
      if (!mountedRef.current) return
      setDataFeedback({
        kind: 'error',
        title: 'Backup could not be processed',
        message: 'Unable to import backup. Try again.',
      })
    } finally {
      if (mountedRef.current) setDataPending(null)
    }
  }

  const restoreInstallation = async () => {
    let mutationStarted = false
    setDataPending('restore')
    setDataFeedback(null)
    try {
      const result = await restore({
        beforeMutation: async () => {
          if (!mountedRef.current) {
            throw new Error('Restore settings surface is no longer active')
          }
          mutationStarted = true
          setRestoreMutationStarted(true)
          await onRestoreMutationStarting?.()
        },
      })
      if (mountedRef.current && result !== null) {
        onRestoreCompleted?.()
      }
    } catch {
      if (mountedRef.current) {
        if (mutationStarted) {
          setDataFeedback({
            kind: 'error',
            title: 'Restore recovery required',
            message: 'Unable to restore backup. Reload to recover.',
          })
          onRestoreRecoveryRequired?.()
        } else {
          setDataFeedback({
            kind: 'error',
            title: 'Restore could not be completed',
            message: 'Unable to restore backup. Try again.',
          })
        }
      }
    } finally {
      if (mountedRef.current && !mutationStarted) {
        setDataPending(null)
      }
    }
  }

  const dismissDataFeedback = () => setDataFeedback(null)

  return (
    <section aria-labelledby="settings-title" className="min-w-0">
      <header className="mb-[22px] flex min-h-[66px] items-start justify-between gap-[18px] mobile-down:mb-[13px] mobile-down:min-h-[52px] mobile-down:gap-3">
        <div className="min-w-0">
          <h1
            className="m-0 text-page font-semibold text-text text-balance mobile-down:text-page-mobile"
            id="settings-title"
            ref={headingRef}
            tabIndex={-1}
          >
            Settings
          </h1>
          <p className="mt-2 mb-0 text-[14px] leading-[1.5] text-muted mobile-down:mt-[5px] mobile-down:text-[13px]">
            Timer preferences and local data.
          </p>
        </div>
      </header>

      <fieldset
        aria-label="Settings controls"
        className="m-0 min-w-0 border-0 p-0"
        disabled={restoreMutationStarted}
      >
        <div className="grid min-w-0 grid-cols-2 items-start gap-[54px] wide-down:gap-[38px] tablet-down:grid-cols-1 tablet-down:gap-0">
          <div className="min-w-0">
            <section className="border-t border-line pt-[23px] pb-7 mobile-down:pt-[21px]">
              <h2 className="mb-4 text-section font-semibold leading-[1.3] tracking-[-0.025em] text-balance">
                Timer
              </h2>
              <div className="pt-4 pb-1">
                <h3 className="m-0 text-[15px] font-semibold leading-[1.4]">
                  Default rest target
                </h3>
                <p className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted">
                  Applies to your next rest period, not one already running.
                </p>
                <div className="mt-4 flex min-w-0 flex-wrap items-start gap-[10px] compact-down:grid compact-down:grid-cols-2">
                  <div className="min-w-0">
                    <Field
                      id="rest-minutes"
                      inputRef={minutesInputRef}
                      inputProps={{
                        inputMode: 'numeric',
                        max: 999,
                        min: 0,
                        onChange: (event) =>
                          changeRestDraft('minutes', event.currentTarget.value),
                        step: 1,
                        type: 'number',
                        value: restDraft.minutes,
                        className: 'compact-down:w-[76px]',
                      }}
                      label="Minutes"
                      error={
                        restErrors.minutes
                          ? 'Use a whole number from 0 to 999.'
                          : undefined
                      }
                      description="Whole numbers only."
                      descriptionHidden
                    />
                  </div>
                  <div className="min-w-0">
                    <Field
                      id="rest-seconds"
                      inputRef={secondsInputRef}
                      inputProps={{
                        inputMode: 'numeric',
                        max: 59,
                        min: 0,
                        onChange: (event) =>
                          changeRestDraft('seconds', event.currentTarget.value),
                        step: 1,
                        type: 'number',
                        value: restDraft.seconds,
                        className: 'compact-down:w-[76px]',
                      }}
                      label="Seconds"
                      error={
                        restErrors.seconds
                          ? 'Use a whole number from 0 to 59.'
                          : undefined
                      }
                      description="Whole numbers only."
                      descriptionHidden
                    />
                  </div>
                  {/* Mirrors a Field's label row so the 44px button lines up
                      with the 44px inputs without hard-coded offsets. */}
                  <div className="grid gap-[7px] compact-down:col-span-2">
                    <span
                      aria-hidden="true"
                      className="invisible block text-compact leading-[1.4] compact-down:hidden"
                    >
                      &nbsp;
                    </span>
                    <Button
                      className="compact-down:w-full"
                      onClick={saveRestDuration}
                      variant="primary"
                    >
                      Save target
                    </Button>
                  </div>
                </div>
                <div
                  aria-label="Rest target presets"
                  className="mt-[17px] flex flex-wrap gap-2"
                  role="group"
                >
                  {REST_PRESETS.map((seconds) => (
                    <Button
                      aria-pressed={
                        !restDraftTouched &&
                        settings.defaultRestDurationMs === seconds * 1_000
                      }
                      className="font-mono tabular-nums aria-pressed:border-text aria-pressed:bg-raised"
                      key={seconds}
                      onClick={() => applyRestPreset(seconds)}
                      size="small"
                    >
                      {formatDuration(seconds * 1_000)}
                    </Button>
                  ))}
                </div>
                <p
                  className={`mt-[10px] min-h-[18px] text-xs leading-[1.4] ${restMessageIsError ? 'text-danger' : 'text-muted'}`}
                  role="status"
                >
                  {restMessage}
                </p>
              </div>
            </section>

            <section className="border-t border-line pt-[23px] pb-7 mobile-down:pt-[21px]">
              <h2 className="mb-4 text-section font-semibold leading-[1.3] tracking-[-0.025em] text-balance">
                Alerts
              </h2>
              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] compact-down:items-start">
                <div className="min-w-0 flex-1">
                  <span
                    className="block text-[15px] font-semibold leading-[1.4]"
                    id="rest-end-alert-label"
                  >
                    Rest-end alert
                  </span>
                  <p
                    className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]"
                    id="rest-end-alert-description"
                  >
                    Play a sound when your rest target is reached.
                  </p>
                </div>
                <div className="flex min-w-0 flex-none items-center gap-[9px] mobile-down:gap-[6px] compact-down:pt-0.5">
                  <Switch
                    aria-describedby="rest-end-alert-description"
                    aria-labelledby="rest-end-alert-label"
                    checked={settings.restSoundEnabled}
                    label="Rest-end alert"
                    onCheckedChange={(checked) =>
                      changeWorkoutPreferences({
                        ...workoutPreferencesFrom(settings),
                        restSoundEnabled: checked,
                      })
                    }
                  />
                </div>
              </div>
              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] compact-down:items-start">
                <div className="min-w-0 flex-1">
                  <span
                    className="block text-[15px] font-semibold leading-[1.4]"
                    id="repeat-alert-label"
                  >
                    Repeat alert
                  </span>
                  <p
                    className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]"
                    id="repeat-alert-description"
                  >
                    {settings.restSoundEnabled
                      ? 'Repeat the sound while a rest period is overtime.'
                      : 'Turn on Rest-end alert to enable repeating alerts.'}
                  </p>
                </div>
                <div className="flex min-w-0 flex-none items-center gap-[9px] mobile-down:gap-[6px] compact-down:pt-0.5">
                  <Switch
                    aria-describedby="repeat-alert-description"
                    aria-labelledby="repeat-alert-label"
                    checked={settings.repeatRestAlertEnabled}
                    disabled={!settings.restSoundEnabled}
                    label="Repeat alert"
                    onCheckedChange={(checked) =>
                      changeWorkoutPreferences({
                        ...workoutPreferencesFrom(settings),
                        repeatRestAlertEnabled: checked,
                      })
                    }
                  />
                </div>
              </div>
            </section>

            <section className="border-t border-line pt-[23px] pb-7 mobile-down:pt-[21px]">
              <h2 className="mb-4 text-section font-semibold leading-[1.3] tracking-[-0.025em] text-balance">
                Appearance
              </h2>
              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] narrow-down:flex-col narrow-down:items-stretch narrow-down:gap-3 compact-down:items-stretch">
                <div className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.4]">
                    Theme
                  </span>
                  <p className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]">
                    Choose the app&apos;s appearance.
                  </p>
                </div>
                <div className="min-w-0 flex-none narrow-down:w-full">
                  <div className="narrow-down:w-full [&>fieldset]:w-full [&>fieldset>label]:flex-1 [&>fieldset>label>span]:px-2">
                    <SegmentedControl
                      label="Theme"
                      name="theme"
                      onChange={changeTheme}
                      options={THEME_OPTIONS}
                      value={settings.theme}
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="min-w-0">
            <section className="border-t border-line pt-[23px] pb-7 mobile-down:pt-[21px]">
              <h2 className="mb-4 text-section font-semibold leading-[1.3] tracking-[-0.025em] text-balance">
                Data and backup
              </h2>
              <p className="-mt-1 mb-[18px] max-w-[62ch] text-sm leading-[1.6] text-muted text-pretty">
                Your sessions and preferences stay on this device. There is no
                account or cloud sync. Export a backup before clearing browser
                storage or switching devices.
              </p>

              {dataFeedback ? (
                <div
                  className={`mb-4 flex items-start justify-between gap-[18px] rounded-control border px-3 py-[14px] mobile-down:flex-wrap ${dataFeedback.kind === 'error' ? 'border-danger' : 'border-line'} bg-raised`}
                  role={dataFeedback.kind === 'error' ? 'alert' : 'status'}
                  tabIndex={-1}
                >
                  <div className="min-w-0">
                    <strong className="block text-[13px] font-semibold">
                      {dataFeedback.title}
                    </strong>
                    <p className="mt-1 mb-0 text-[13px] leading-[1.5] text-muted">
                      {dataFeedback.message}
                    </p>
                  </div>
                  <Button
                    className="flex-none mobile-down:ml-auto"
                    onClick={dismissDataFeedback}
                    size="small"
                  >
                    Dismiss
                  </Button>
                </div>
              ) : null}

              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] mobile-down:gap-[14px] compact-down:items-start">
                <div className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.4]">
                    Export backup
                  </span>
                  <p className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]">
                    Download saved sessions and preferences as JSON.
                  </p>
                </div>
                <div className="flex min-w-0 flex-none items-center justify-end gap-[6px] compact-down:pt-0.5">
                  <Button
                    className="min-w-[88px] flex-none"
                    disabled={dataPending !== null}
                    onClick={() => void createBackup()}
                    size="small"
                  >
                    {dataPending === 'backup' ? (
                      'Exporting…'
                    ) : (
                      <>
                        <LucideIcon name="download" size={15} />
                        Export
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] mobile-down:gap-[14px] compact-down:items-start">
                <div className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.4]">
                    Import sessions
                  </span>
                  <p className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]">
                    Add compatible sessions, keeping existing records.
                  </p>
                </div>
                <div className="flex min-w-0 flex-none items-center justify-end gap-[6px] compact-down:pt-0.5">
                  <Button
                    className="min-w-[88px] flex-none"
                    disabled={dataPending !== null}
                    onClick={() => void importSessions()}
                    size="small"
                  >
                    {dataPending === 'import' ? (
                      'Importing…'
                    ) : (
                      <>
                        <LucideIcon name="upload" size={15} />
                        Import
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </section>

            <section className="border-t border-line pt-[23px] pb-7 mobile-down:pt-[21px]">
              <h2 className="mb-4 text-section font-semibold leading-[1.3] tracking-[-0.025em] text-balance">
                Safety and restore
              </h2>
              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] compact-down:items-start">
                <div className="min-w-0 flex-1">
                  <span
                    className="block text-[15px] font-semibold leading-[1.4]"
                    id="confirm-actions-label"
                  >
                    Confirm destructive actions
                  </span>
                  <p
                    className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]"
                    id="confirm-actions-description"
                  >
                    Ask before discarding a workout, undoing a set, or deleting
                    saved sessions.
                  </p>
                </div>
                <div className="flex min-w-0 flex-none items-center gap-[9px] mobile-down:gap-[6px] compact-down:pt-0.5">
                  <Switch
                    aria-describedby="confirm-actions-description"
                    aria-labelledby="confirm-actions-label"
                    checked={settings.confirmLowRiskDestructiveActions}
                    label="Confirm destructive actions"
                    onCheckedChange={changeConfirmationPreference}
                  />
                </div>
              </div>

              <div className="flex min-h-[70px] min-w-0 items-center justify-between gap-[14px] border-b border-line py-[14px] compact-down:items-start">
                <div className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.4] text-danger">
                    Restore backup
                  </span>
                  <p className="mt-[5px] mb-0 max-w-[60ch] text-support leading-[1.55] text-muted mobile-down:text-[13px] mobile-down:leading-[1.5]">
                    Replace sessions and preferences, including an unfinished
                    workout. Requires confirmation.
                  </p>
                </div>
                <div className="flex min-w-0 flex-none items-center justify-end gap-[6px] compact-down:pt-0.5">
                  <Button
                    className="min-w-[88px] flex-none"
                    disabled={dataPending !== null}
                    onClick={() => void restoreInstallation()}
                    size="small"
                    variant="danger"
                  >
                    {dataPending === 'restore' ? 'Restoring…' : 'Restore'}
                  </Button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </fieldset>

      {saveError ? (
        <p className="mt-2 text-sm font-semibold text-danger" role="alert">
          {saveError}
        </p>
      ) : null}
    </section>
  )
}
