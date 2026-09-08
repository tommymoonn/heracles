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
import { Button, Field, SegmentedControl } from '../../../shared/ui'
import type {
  ThemePreferenceControllerContract,
  WorkoutPreferences,
} from '../themePreference'

import './SettingsSurface.css'

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

function workoutPreferencesFrom(settings: AppSettings): WorkoutPreferences {
  return {
    defaultRestDurationMs: settings.defaultRestDurationMs,
    restSoundEnabled: settings.restSoundEnabled,
    repeatRestAlertEnabled: settings.repeatRestAlertEnabled,
  }
}

export interface SettingsSurfaceProps {
  backup?: () => ReturnType<typeof exportBackup>
  importBackup?: () => ReturnType<typeof importBackupFromNativeFileInput>
  onBack: () => void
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
  onBack,
  onConfirmationPreferenceChange,
  onRestoreCompleted,
  onRestoreMutationStarting,
  onRestoreRecoveryRequired,
  onWorkoutSettingsChange,
  restore = (lifecycle) => restoreBackupFromNativeFileInput(lifecycle),
  themePreferenceController,
}: SettingsSurfaceProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const mountedRef = useRef(false)
  const [restoreMutationStarted, setRestoreMutationStarted] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(() =>
    themePreferenceController.getSettings(),
  )
  const [restDurationDraft, setRestDurationDraft] = useState(() =>
    String(settings.defaultRestDurationMs / 1_000),
  )
  const [restDurationError, setRestDurationError] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [dataPending, setDataPending] = useState<
    'backup' | 'import' | 'restore' | null
  >(null)
  const [dataStatus, setDataStatus] = useState<string | null>(null)
  const [dataError, setDataError] = useState<string | null>(null)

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
      const nextPreferences = workoutPreferencesFrom(nextSettings)
      setSettings(nextSettings)
      setRestDurationDraft(
        String(nextPreferences.defaultRestDurationMs / 1_000),
      )
      setRestDurationError(false)
      setSaveError(null)
      onWorkoutSettingsChange?.(nextPreferences)
    } catch {
      setSaveError('Unable to save workout settings. Try again.')
    }
  }

  const commitRestDuration = () => {
    const seconds = Number(restDurationDraft)
    const milliseconds = seconds * 1_000
    if (
      restDurationDraft.trim() === '' ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      !Number.isFinite(milliseconds)
    ) {
      setRestDurationError(true)
      return
    }

    changeWorkoutPreferences({
      ...workoutPreferencesFrom(settings),
      defaultRestDurationMs: milliseconds,
    })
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
    setDataStatus(null)
    setDataError(null)
    try {
      const result = await backup()
      setDataStatus(
        `Backup created: ${result.filename} · ${result.sessionCount} sessions`,
      )
    } catch {
      setDataError('Unable to create backup. Try again.')
    } finally {
      setDataPending(null)
    }
  }

  const importSessions = async () => {
    setDataPending('import')
    setDataStatus(null)
    setDataError(null)
    try {
      const result = await importBackup()
      if (result !== null) {
        setDataStatus(formatSessionImportSummary(result))
      }
    } catch {
      setDataError('Unable to import backup. Try again.')
    } finally {
      setDataPending(null)
    }
  }

  const restoreInstallation = async () => {
    let mutationStarted = false
    setDataPending('restore')
    setDataStatus(null)
    setDataError(null)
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
          setDataError('Unable to restore backup. Reload to recover.')
          onRestoreRecoveryRequired?.()
        } else {
          setDataError('Unable to restore backup. Try again.')
        }
      }
    } finally {
      if (mountedRef.current && !mutationStarted) {
        setDataPending(null)
      }
    }
  }

  return (
    <section aria-labelledby="settings-title" className="settings-surface">
      <fieldset
        disabled={restoreMutationStarted}
        style={{ display: 'contents' }}
      >
        <div className="settings-surface__heading-row">
          <div>
            <p className="settings-surface__eyebrow">Configuration</p>
            <h1 id="settings-title" ref={headingRef} tabIndex={-1}>
              Settings
            </h1>
          </div>
          <Button onClick={onBack}>Back</Button>
        </div>

        <div className="settings-surface__section">
          <div className="settings-surface__section-copy">
            <h2>Appearance</h2>
            <p>Use your system appearance or choose a fixed Heracles theme.</p>
          </div>

          <div className="settings-surface__setting">
            <div>
              <p className="settings-surface__label">Theme</p>
              <p className="settings-surface__description">
                System follows your device appearance as it changes.
              </p>
            </div>
            <SegmentedControl
              label="Theme"
              name="theme"
              onChange={changeTheme}
              options={THEME_OPTIONS}
              value={settings.theme}
            />
          </div>
        </div>

        <div className="settings-surface__section">
          <div className="settings-surface__section-copy">
            <h2>Timer</h2>
            <p>Changes to the default apply when the next rest starts.</p>
          </div>

          <div className="settings-surface__setting settings-surface__setting--field">
            <Field
              description="Seconds used for each new rest target."
              error={
                restDurationError
                  ? 'Enter a duration of 0 seconds or more.'
                  : undefined
              }
              id="default-rest-duration"
              inputProps={{
                inputMode: 'decimal',
                min: 0,
                onBlur: commitRestDuration,
                onChange: (event) => {
                  setRestDurationDraft(event.currentTarget.value)
                  setRestDurationError(false)
                },
                step: 'any',
                type: 'number',
                value: restDurationDraft,
              }}
              label="Default rest duration"
            />
          </div>
        </div>

        <div className="settings-surface__section">
          <div className="settings-surface__section-copy">
            <h2>Sound</h2>
            <p>
              Sound changes apply to the current rest alert and future rests.
            </p>
          </div>

          <label className="settings-surface__native-setting">
            <span>
              <span className="settings-surface__label" id="rest-sound-label">
                Rest sound
              </span>
              <span
                className="settings-surface__description"
                id="rest-sound-description"
              >
                Play a sound when a rest reaches its target.
              </span>
            </span>
            <input
              aria-describedby="rest-sound-description"
              aria-labelledby="rest-sound-label"
              checked={settings.restSoundEnabled}
              onChange={(event) =>
                changeWorkoutPreferences({
                  ...workoutPreferencesFrom(settings),
                  restSoundEnabled: event.currentTarget.checked,
                })
              }
              type="checkbox"
            />
          </label>

          <label className="settings-surface__native-setting">
            <span>
              <span
                className="settings-surface__label"
                id="repeat-rest-alert-label"
              >
                Repeat rest alert
              </span>
              <span
                className="settings-surface__description"
                id="repeat-rest-alert-description"
              >
                Repeat the sound while the overtime alert remains active.
              </span>
            </span>
            <input
              aria-describedby="repeat-rest-alert-description"
              aria-labelledby="repeat-rest-alert-label"
              checked={settings.repeatRestAlertEnabled}
              onChange={(event) =>
                changeWorkoutPreferences({
                  ...workoutPreferencesFrom(settings),
                  repeatRestAlertEnabled: event.currentTarget.checked,
                })
              }
              type="checkbox"
            />
          </label>
        </div>

        <div className="settings-surface__section">
          <div className="settings-surface__section-copy">
            <h2>Confirmations</h2>
            <p>Choose whether lower-risk destructive actions ask first.</p>
          </div>

          <label className="settings-surface__native-setting">
            <span>
              <span
                className="settings-surface__label"
                id="low-risk-confirmation-label"
              >
                Confirm lower-risk destructive actions
              </span>
              <span
                className="settings-surface__description"
                id="low-risk-confirmation-description"
              >
                Applies to Discard workout, Undo latest set completion, and
                Delete saved session. Restore backup always asks for
                confirmation.
              </span>
            </span>
            <input
              aria-describedby="low-risk-confirmation-description"
              aria-labelledby="low-risk-confirmation-label"
              checked={settings.confirmLowRiskDestructiveActions}
              onChange={(event) =>
                changeConfirmationPreference(event.currentTarget.checked)
              }
              type="checkbox"
            />
          </label>
        </div>

        <div className="settings-surface__section">
          <div className="settings-surface__section-copy">
            <h2>Data management</h2>
            <p>
              Move or replace local Heracles data with versioned JSON backups.
            </p>
          </div>

          <div className="settings-surface__data-action">
            <div>
              <p className="settings-surface__label">Backup</p>
              <p className="settings-surface__description">
                Download completed sessions and settings.
              </p>
            </div>
            <Button
              disabled={dataPending !== null}
              onClick={() => void createBackup()}
            >
              {dataPending === 'backup' ? 'Backing up…' : 'Backup'}
            </Button>
          </div>

          <div className="settings-surface__data-action">
            <div>
              <p className="settings-surface__label">Import</p>
              <p className="settings-surface__description">
                Add new sessions without replacing local history.
              </p>
            </div>
            <Button
              disabled={dataPending !== null}
              onClick={() => void importSessions()}
            >
              {dataPending === 'import' ? 'Importing…' : 'Import'}
            </Button>
          </div>

          <div className="settings-surface__data-action">
            <div>
              <p className="settings-surface__label">Restore</p>
              <p className="settings-surface__description">
                Replace sessions and settings and discard any unfinished
                workout. Always requires confirmation.
              </p>
            </div>
            <Button
              className="settings-surface__restore-action"
              disabled={dataPending !== null}
              onClick={() => void restoreInstallation()}
            >
              {dataPending === 'restore' ? 'Restoring…' : 'Restore backup'}
            </Button>
          </div>

          {dataStatus ? (
            <p className="settings-surface__data-status" role="status">
              {dataStatus}
            </p>
          ) : null}
          {dataError ? (
            <p className="settings-surface__error" role="alert">
              {dataError}
            </p>
          ) : null}
        </div>

        {saveError ? (
          <p className="settings-surface__error" role="alert">
            {saveError}
          </p>
        ) : null}
      </fieldset>
    </section>
  )
}
