import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react'

import { exportBackup } from '../../data/backupExport'
import {
  formatSessionImportSummary,
  importBackupFromNativeFileInput,
} from '../../data/backupImport'
import {
  restoreBackupFromNativeFileInput,
  type BackupRestoreMutationLifecycle,
} from '../../data/backupRestore'

import type { AppSettings } from '../../../storage/settingsStorage'
import { formatClock } from '../../../shared/lib/duration'
import { Button, Switch } from '../../../shared/ui'
import type {
  ThemePreferenceControllerContract,
  WorkoutPreferences,
} from '../themePreference'
import './settings.css'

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

type RestFigureInputProps = Readonly<{
  id: string
  label: string
  value: string
  max: number
  invalid: boolean
  inputRef: Ref<HTMLInputElement>
  onChange: (value: string) => void
}>

/** One half of the rest figure. It is as wide as the digits it holds. */
function RestFigureInput({
  id,
  label,
  value,
  max,
  invalid,
  inputRef,
  onChange,
}: RestFigureInputProps) {
  const digits = Math.min(String(max).length, Math.max(1, value.length))
  return (
    <div data-rest-part>
      <input
        aria-describedby={invalid ? `${id}-error` : undefined}
        aria-invalid={invalid ? true : undefined}
        id={id}
        inputMode="numeric"
        max={max}
        min={0}
        onChange={(event) => onChange(event.currentTarget.value)}
        onFocus={(event) => event.currentTarget.select()}
        ref={inputRef}
        step={1}
        style={{ '--digits': digits } as CSSProperties}
        type="number"
        value={value}
      />
      <label htmlFor={id}>{label}</label>
    </div>
  )
}

type SettingsRowProps = Readonly<{
  id: string
  title: string
  description: string
  children: ReactNode
}>

function SettingsRow({ id, title, description, children }: SettingsRowProps) {
  return (
    <div data-settings-row>
      <div className="min-w-0">
        <strong id={`${id}-label`}>{title}</strong>
        <p id={`${id}-description`}>{description}</p>
      </div>
      {children}
    </div>
  )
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
      setRestMessage('')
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
  }

  const changeRestDraft = (field: keyof RestDurationDraft, value: string) => {
    setRestDraft((current) => ({ ...current, [field]: value }))
    setRestDraftTouched(true)
    setRestErrors((current) => ({ ...current, [field]: false }))
    setRestMessage('')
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
      <header data-page-top>
        <h1 id="settings-title" ref={headingRef} tabIndex={-1}>
          Settings
        </h1>
      </header>

      {saveError ? (
        <p data-settings-error role="alert">
          {saveError}
        </p>
      ) : null}

      <fieldset
        aria-label="Settings controls"
        data-settings
        disabled={restoreMutationStarted}
      >
        <section aria-labelledby="rest-target-title" data-rest-target>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              saveRestDuration()
            }}
          >
            {/* The timer's own figure, typed into directly. */}
            <div data-rest-figure>
              <RestFigureInput
                id="rest-minutes"
                inputRef={minutesInputRef}
                invalid={restErrors.minutes}
                label="Minutes"
                max={999}
                onChange={(value) => changeRestDraft('minutes', value)}
                value={restDraft.minutes}
              />
              <span aria-hidden="true" data-rest-colon>
                :
              </span>
              <RestFigureInput
                id="rest-seconds"
                inputRef={secondsInputRef}
                invalid={restErrors.seconds}
                label="Seconds"
                max={59}
                onChange={(value) => changeRestDraft('seconds', value)}
                value={restDraft.seconds}
              />
            </div>

            <h2 id="rest-target-title">Rest between sets</h2>
            <div data-rest-message>
              <p className="text-muted" role="status">
                {restMessage}
              </p>
              {restErrors.minutes ? (
                <p className="text-danger" id="rest-minutes-error">
                  Minutes must be a whole number from 0 to 999.
                </p>
              ) : null}
              {restErrors.seconds ? (
                <p className="text-danger" id="rest-seconds-error">
                  Seconds must be a whole number from 0 to 59.
                </p>
              ) : null}
            </div>

            <div
              aria-label="Rest target presets"
              data-rest-presets
              role="group"
            >
              {REST_PRESETS.map((seconds) => (
                <Button
                  aria-pressed={
                    !restDraftTouched &&
                    settings.defaultRestDurationMs === seconds * 1_000
                  }
                  className="px-0 tabular-nums aria-pressed:bg-clay aria-pressed:text-canvas aria-pressed:enabled:hover:bg-clay"
                  key={seconds}
                  onClick={() => applyRestPreset(seconds)}
                >
                  {formatClock(seconds * 1_000)}
                </Button>
              ))}
            </div>
            <Button
              fullWidth
              type="submit"
              variant={restDraftTouched ? 'primary' : 'standard'}
            >
              Save target
            </Button>
          </form>
        </section>

        <div data-settings-groups>
          <section>
            <h2>Alerts</h2>
            <SettingsRow
              description="Play a sound when your rest is over."
              id="rest-end-alert"
              title="Rest-end alert"
            >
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
            </SettingsRow>
            <SettingsRow
              description={
                settings.restSoundEnabled
                  ? 'Keep playing it until you stop it or do the next set.'
                  : 'Turn on Rest-end alert to enable repeating alerts.'
              }
              id="repeat-alert"
              title="Repeat alert"
            >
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
            </SettingsRow>
          </section>

          <section>
            <h2>Data and backup</h2>
            <p data-settings-note>
              Everything stays on this device, with no account and no cloud
              sync. Export a backup before you clear browser storage or switch
              devices.
            </p>

            {dataFeedback ? (
              <div
                data-kind={dataFeedback.kind}
                data-settings-feedback
                role={dataFeedback.kind === 'error' ? 'alert' : 'status'}
              >
                <div className="min-w-0">
                  <strong>{dataFeedback.title}</strong>
                  <p>{dataFeedback.message}</p>
                </div>
                <Button
                  className="flex-none"
                  onClick={dismissDataFeedback}
                  size="small"
                >
                  Dismiss
                </Button>
              </div>
            ) : null}

            <SettingsRow
              description="Download saved sessions and preferences as JSON."
              id="export-backup"
              title="Export backup"
            >
              <Button
                aria-describedby="export-backup-description"
                disabled={dataPending !== null}
                onClick={() => void createBackup()}
                size="small"
              >
                {dataPending === 'backup' ? 'Exporting…' : 'Export'}
              </Button>
            </SettingsRow>
            <SettingsRow
              description="Add sessions from a backup and keep the ones you have."
              id="import-sessions"
              title="Import sessions"
            >
              <Button
                aria-describedby="import-sessions-description"
                disabled={dataPending !== null}
                onClick={() => void importSessions()}
                size="small"
              >
                {dataPending === 'import' ? 'Importing…' : 'Import'}
              </Button>
            </SettingsRow>
          </section>

          <section>
            <h2>Safety and restore</h2>
            <SettingsRow
              description="Ask before discarding a workout, undoing a set, or deleting a saved session."
              id="confirm-actions"
              title="Confirm destructive actions"
            >
              <Switch
                aria-describedby="confirm-actions-description"
                aria-labelledby="confirm-actions-label"
                checked={settings.confirmLowRiskDestructiveActions}
                label="Confirm destructive actions"
                onCheckedChange={changeConfirmationPreference}
              />
            </SettingsRow>
            <SettingsRow
              description="Replace all sessions and preferences, and any unfinished workout. It always asks first."
              id="restore-backup"
              title="Restore backup"
            >
              <Button
                aria-describedby="restore-backup-description"
                disabled={dataPending !== null}
                onClick={() => void restoreInstallation()}
                size="small"
                variant="danger"
              >
                {dataPending === 'restore' ? 'Restoring…' : 'Restore'}
              </Button>
            </SettingsRow>
          </section>
        </div>
      </fieldset>
    </section>
  )
}
