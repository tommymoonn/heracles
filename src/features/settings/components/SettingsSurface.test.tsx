import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import type { BackupRestoreMutationLifecycle } from '../../data/backupRestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type AppTheme,
} from '../../../storage/settingsStorage'
import type { ThemePreferenceControllerContract } from '../themePreference'
import { SettingsSurface } from './SettingsSurface'

function controller(initial: AppTheme = 'system') {
  let settings: AppSettings = { ...DEFAULT_APP_SETTINGS, theme: initial }
  let preference = initial
  const contract: ThemePreferenceControllerContract = {
    applyInitialTheme: vi.fn(),
    dispose: vi.fn(),
    getPreference: () => preference,
    getSettings: vi.fn(() => settings),
    setPreference: vi.fn((next: AppTheme) => {
      preference = next
      settings = { ...settings, theme: next }
    }),
    setConfirmationPreference: vi.fn((required: boolean) => {
      settings = { ...settings, confirmLowRiskDestructiveActions: required }
      return settings
    }),
    setWorkoutPreferences: vi.fn((next) => {
      settings = { ...settings, ...next }
      return settings
    }),
    start: vi.fn(),
  }
  return contract
}

beforeEach(() => {
  document.documentElement.dataset.theme = 'light'
})

describe('SettingsSurface', () => {
  it('locks all settings during confirmed replacement under Strict Mode', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const onRestoreMutationStarting = vi.fn(() => pending)
    const onRestoreCompleted = vi.fn()
    render(
      <StrictMode>
        <SettingsSurface
          onBack={vi.fn()}
          onRestoreMutationStarting={onRestoreMutationStarting}
          onRestoreCompleted={onRestoreCompleted}
          restore={async (lifecycle) => {
            await lifecycle?.beforeMutation?.()
            return { sessionCount: 1 }
          }}
          themePreferenceController={controller()}
        />
      </StrictMode>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Restore backup' }))
    expect(onRestoreMutationStarting).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    expect(screen.getByLabelText('Dark')).toBeDisabled()
    expect(screen.getByLabelText('Rest sound')).toBeDisabled()
    expect(onRestoreCompleted).not.toHaveBeenCalled()
    await act(async () => {
      release()
      await pending
    })
    expect(onRestoreCompleted).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
  })

  it('rejects a pending file selection after its Settings surface has unmounted', async () => {
    let release!: () => void
    const selection = new Promise<void>((resolve) => {
      release = resolve
    })
    const replace = vi.fn()
    const onRestoreMutationStarting = vi.fn()
    const onRestoreCompleted = vi.fn()
    const onRestoreRecoveryRequired = vi.fn()
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await selection
        await lifecycle?.beforeMutation?.()
        replace()
        return { sessionCount: 1 }
      },
    )
    const view = render(
      <SettingsSurface
        onBack={vi.fn()}
        onRestoreMutationStarting={onRestoreMutationStarting}
        onRestoreCompleted={onRestoreCompleted}
        onRestoreRecoveryRequired={onRestoreRecoveryRequired}
        restore={restore}
        themePreferenceController={controller()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Restore backup' }))
    view.unmount()
    await act(async () => {
      release()
      await expect(restore.mock.results[0]?.value).rejects.toThrow(
        'no longer active',
      )
    })
    expect(replace).not.toHaveBeenCalled()
    expect(onRestoreMutationStarting).not.toHaveBeenCalled()
    expect(onRestoreCompleted).not.toHaveBeenCalled()
    expect(onRestoreRecoveryRequired).not.toHaveBeenCalled()
  })

  it('exposes the approved 0.1.0 settings scope and moves focus into the surface', () => {
    const themeController = controller('system')
    render(
      <SettingsSurface
        onBack={vi.fn()}
        themePreferenceController={themeController}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    expect(screen.getByLabelText('System')).toBeChecked()
    expect(screen.getByLabelText('Light')).not.toBeChecked()
    expect(screen.getByLabelText('Dark')).not.toBeChecked()
    expect(screen.getByLabelText('Default rest duration')).toHaveValue(90)
    expect(screen.getByLabelText('Rest sound')).toBeChecked()
    expect(screen.getByLabelText('Repeat rest alert')).not.toBeChecked()
    expect(
      screen.getByLabelText('Confirm lower-risk destructive actions'),
    ).toBeChecked()
    expect(screen.getByText(/Undo latest set completion/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Backup' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Restore backup' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Dark'))
    expect(themeController.setPreference).toHaveBeenCalledWith('dark')
    expect(screen.getByLabelText('Dark')).toBeChecked()
  })

  it('keeps the previous selection and exposes a retryable error when persistence fails', () => {
    const themeController = controller('light')
    vi.mocked(themeController.setPreference).mockImplementation(() => {
      throw new Error('write failed')
    })
    render(
      <SettingsSurface
        onBack={vi.fn()}
        themePreferenceController={themeController}
      />,
    )

    fireEvent.click(screen.getByLabelText('Dark'))

    expect(screen.getByLabelText('Light')).toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to save theme preference. Try again.',
    )
  })

  it('persists timer and sound settings through the existing settings owner', () => {
    const themeController = controller('system')
    const onWorkoutSettingsChange = vi.fn()
    render(
      <SettingsSurface
        onBack={vi.fn()}
        onWorkoutSettingsChange={onWorkoutSettingsChange}
        themePreferenceController={themeController}
      />,
    )

    const duration = screen.getByLabelText('Default rest duration')
    fireEvent.change(duration, { target: { value: '120' } })
    fireEvent.blur(duration)
    fireEvent.click(screen.getByLabelText('Rest sound'))
    fireEvent.click(screen.getByLabelText('Repeat rest alert'))

    expect(themeController.setWorkoutPreferences).toHaveBeenNthCalledWith(1, {
      defaultRestDurationMs: 120_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
    })
    expect(themeController.setWorkoutPreferences).toHaveBeenNthCalledWith(2, {
      defaultRestDurationMs: 120_000,
      restSoundEnabled: false,
      repeatRestAlertEnabled: false,
    })
    expect(themeController.setWorkoutPreferences).toHaveBeenNthCalledWith(3, {
      defaultRestDurationMs: 120_000,
      restSoundEnabled: false,
      repeatRestAlertEnabled: true,
    })
    expect(onWorkoutSettingsChange).toHaveBeenLastCalledWith({
      defaultRestDurationMs: 120_000,
      restSoundEnabled: false,
      repeatRestAlertEnabled: true,
    })
  })

  it('preserves millisecond-precision restored defaults through the seconds input', () => {
    const themeController = controller('system')
    vi.mocked(themeController.getSettings).mockReturnValue({
      ...DEFAULT_APP_SETTINGS,
      defaultRestDurationMs: 90_500.5,
    })
    render(
      <SettingsSurface
        onBack={vi.fn()}
        themePreferenceController={themeController}
      />,
    )

    const duration = screen.getByLabelText('Default rest duration')
    expect(duration).toHaveValue(90.5005)
    fireEvent.blur(duration)

    expect(themeController.setWorkoutPreferences).toHaveBeenCalledWith({
      defaultRestDurationMs: 90_500.5,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
    })
  })

  it('rejects an invalid rest-duration draft without overwriting the persisted value', () => {
    const themeController = controller('system')
    render(
      <SettingsSurface
        onBack={vi.fn()}
        themePreferenceController={themeController}
      />,
    )

    const duration = screen.getByLabelText('Default rest duration')
    fireEvent.change(duration, { target: { value: '-1' } })
    fireEvent.blur(duration)

    expect(themeController.setWorkoutPreferences).not.toHaveBeenCalled()
    expect(duration).toHaveValue(-1)
    expect(
      screen.getByText('Enter a duration of 0 seconds or more.'),
    ).toBeInTheDocument()
  })

  it('keeps previous workout settings and exposes an error when persistence fails', () => {
    const themeController = controller('system')
    vi.mocked(themeController.setWorkoutPreferences).mockImplementation(() => {
      throw new Error('write failed')
    })
    render(
      <SettingsSurface
        onBack={vi.fn()}
        themePreferenceController={themeController}
      />,
    )

    fireEvent.click(screen.getByLabelText('Rest sound'))

    expect(screen.getByLabelText('Rest sound')).toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to save workout settings. Try again.',
    )
  })

  it('persists the lower-risk destructive confirmation preference without changing other settings', () => {
    const themeController = controller('dark')
    const onConfirmationPreferenceChange = vi.fn()
    render(
      <SettingsSurface
        onBack={vi.fn()}
        onConfirmationPreferenceChange={onConfirmationPreferenceChange}
        themePreferenceController={themeController}
      />,
    )

    fireEvent.click(
      screen.getByLabelText('Confirm lower-risk destructive actions'),
    )

    expect(themeController.setConfirmationPreference).toHaveBeenCalledWith(
      false,
    )
    expect(onConfirmationPreferenceChange).toHaveBeenCalledWith(false)
    expect(
      screen.getByLabelText('Confirm lower-risk destructive actions'),
    ).not.toBeChecked()
    expect(screen.getByLabelText('Dark')).toBeChecked()
  })

  it('routes Backup, Import, and Restore through the supplied data actions and reports results', async () => {
    const backup = vi.fn(async () => ({
      filename: 'heracles-backup-20260906T050000Z.json',
      sessionCount: 4,
    }))
    const importBackup = vi.fn(async () => ({
      sessionsAdded: 2,
      duplicatesSkipped: 1,
      conflictsLeftUnchanged: 1,
      conflictSessionIds: ['conflict-session'],
    }))
    const restore = vi.fn(async () => ({ sessionCount: 3 }))
    const onRestoreCompleted = vi.fn()

    render(
      <SettingsSurface
        backup={backup}
        importBackup={importBackup}
        onBack={vi.fn()}
        onRestoreCompleted={onRestoreCompleted}
        restore={restore}
        themePreferenceController={controller()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Backup' }))
    expect(
      await screen.findByText(
        'Backup created: heracles-backup-20260906T050000Z.json · 4 sessions',
      ),
    ).toBeInTheDocument()
    expect(backup).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    const importStatus = await screen.findByRole('status')
    expect(importStatus).toHaveTextContent('Import complete')
    expect(importStatus).toHaveTextContent('2 sessions added')
    expect(importStatus).toHaveTextContent('1 duplicates skipped')
    expect(importStatus).toHaveTextContent('1 conflicts left unchanged')
    expect(importBackup).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Restore backup' }))
    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))
    expect(onRestoreCompleted).toHaveBeenCalledTimes(1)
  })

  it('keeps Restore available when lower-risk confirmations are disabled and exposes action failures without inventing partial success', async () => {
    const themeController = controller()
    themeController.setConfirmationPreference(false)
    const importBackup = vi.fn(async () => {
      throw new Error('invalid backup')
    })
    const restore = vi.fn(async () => null)

    render(
      <SettingsSurface
        importBackup={importBackup}
        onBack={vi.fn()}
        restore={restore}
        themePreferenceController={themeController}
      />,
    )

    expect(
      screen.getByLabelText('Confirm lower-risk destructive actions'),
    ).not.toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: 'Restore backup' }))
    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to import backup. Try again.',
    )
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled()
  })
})
