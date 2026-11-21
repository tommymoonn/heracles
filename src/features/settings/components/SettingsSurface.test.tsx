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
  it('renders the approved open-column hierarchy and focuses the Settings heading', () => {
    const themeController = controller('system')
    const { container } = render(
      <SettingsSurface themePreferenceController={themeController} />,
    )

    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus()
    expect(
      screen.getByText('Timer preferences and local data.'),
    ).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      'Timer',
      'Alerts',
      'Appearance',
      'Data and backup',
      'Safety and restore',
    ])

    const columns = container.querySelector('fieldset > div.grid')
    expect(columns).toHaveClass(
      'grid-cols-2',
      'gap-[54px]',
      'wide-down:gap-[38px]',
      'tablet-down:grid-cols-1',
    )
    expect(
      screen.getAllByRole('radio').map((radio) => radio.getAttribute('value')),
    ).toEqual(['system', 'dark', 'light'])
    expect(screen.getByLabelText('System')).toBeChecked()
    expect(screen.getByLabelText('Dark')).not.toBeChecked()
    expect(screen.getByLabelText('Light')).not.toBeChecked()
    expect(screen.getByLabelText('Minutes')).toHaveValue(1)
    expect(screen.getByLabelText('Seconds')).toHaveValue(30)

    for (const name of ['Export', 'Import', 'Restore']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  })

  it('persists the theme preference and keeps the selected option when storage fails', () => {
    const themeController = controller('light')
    render(<SettingsSurface themePreferenceController={themeController} />)

    fireEvent.click(screen.getByLabelText('Dark'))
    expect(themeController.setPreference).toHaveBeenCalledWith('dark')
    expect(screen.getByLabelText('Dark')).toBeChecked()

    vi.mocked(themeController.setPreference).mockImplementation(() => {
      throw new Error('write failed')
    })
    fireEvent.click(screen.getByLabelText('System'))

    expect(screen.getByLabelText('Dark')).toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to save theme preference. Try again.',
    )
  })

  it('saves the split rest target and preserves millisecond precision until the draft changes', () => {
    const themeController = controller('system')
    vi.mocked(themeController.getSettings).mockReturnValue({
      ...DEFAULT_APP_SETTINGS,
      defaultRestDurationMs: 90_500.5,
    })
    render(<SettingsSurface themePreferenceController={themeController} />)

    expect(screen.getByLabelText('Minutes')).toHaveValue(1)
    expect(screen.getByLabelText('Seconds')).toHaveValue(30)
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }))

    expect(themeController.setWorkoutPreferences).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Minutes'), {
      target: { value: '2' },
    })
    fireEvent.change(screen.getByLabelText('Seconds'), {
      target: { value: '15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }))

    expect(themeController.setWorkoutPreferences).toHaveBeenCalledWith({
      defaultRestDurationMs: 135_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
    })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Saved. Applies to new rest periods.',
    )
  })

  it('validates minutes and seconds independently and focuses the first invalid field', () => {
    const themeController = controller()
    render(<SettingsSurface themePreferenceController={themeController} />)

    const minutes = screen.getByLabelText('Minutes')
    const seconds = screen.getByLabelText('Seconds')
    fireEvent.change(minutes, { target: { value: '1000' } })
    fireEvent.change(seconds, { target: { value: '60' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }))

    expect(minutes).toHaveAttribute('aria-invalid', 'true')
    expect(seconds).toHaveAttribute('aria-invalid', 'true')
    expect(minutes).toHaveAttribute(
      'aria-describedby',
      expect.stringContaining('rest-minutes-error'),
    )
    expect(seconds).toHaveAttribute(
      'aria-describedby',
      expect.stringContaining('rest-seconds-error'),
    )
    expect(minutes).toHaveFocus()
    expect(
      screen.getByText('Use a whole number from 0 to 999.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Use a whole number from 0 to 59.'),
    ).toBeInTheDocument()
    expect(themeController.setWorkoutPreferences).not.toHaveBeenCalled()

    fireEvent.change(minutes, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }))
    expect(seconds).toHaveFocus()
    expect(themeController.setWorkoutPreferences).not.toHaveBeenCalled()
  })

  it('applies presets immediately and marks the persisted target as selected', () => {
    const themeController = controller()
    render(<SettingsSurface themePreferenceController={themeController} />)

    fireEvent.click(screen.getByRole('button', { name: '02:00' }))

    expect(themeController.setWorkoutPreferences).toHaveBeenCalledWith({
      defaultRestDurationMs: 120_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
    })
    expect(screen.getByLabelText('Minutes')).toHaveValue(2)
    expect(screen.getByLabelText('Seconds')).toHaveValue(0)
    expect(screen.getByRole('button', { name: '02:00' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('keeps an unsaved rest draft when another preference changes', () => {
    const themeController = controller()
    render(<SettingsSurface themePreferenceController={themeController} />)

    fireEvent.change(screen.getByLabelText('Minutes'), {
      target: { value: '2' },
    })
    fireEvent.change(screen.getByLabelText('Seconds'), {
      target: { value: '15' },
    })
    fireEvent.click(screen.getByRole('switch', { name: 'Rest-end alert' }))

    expect(screen.getByLabelText('Minutes')).toHaveValue(2)
    expect(screen.getByLabelText('Seconds')).toHaveValue(15)
    expect(themeController.setWorkoutPreferences).toHaveBeenLastCalledWith({
      defaultRestDurationMs: 90_000,
      restSoundEnabled: false,
      repeatRestAlertEnabled: false,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save target' }))
    expect(themeController.setWorkoutPreferences).toHaveBeenLastCalledWith({
      defaultRestDurationMs: 135_000,
      restSoundEnabled: false,
      repeatRestAlertEnabled: false,
    })
  })

  it('preserves the Repeat alert preference while Rest-end alert is off', () => {
    const themeController = controller()
    themeController.setWorkoutPreferences({
      defaultRestDurationMs: 90_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: true,
    })
    vi.mocked(themeController.setWorkoutPreferences).mockClear()

    render(<SettingsSurface themePreferenceController={themeController} />)

    const restSound = screen.getByRole('switch', { name: 'Rest-end alert' })
    const repeatAlert = screen.getByRole('switch', { name: 'Repeat alert' })
    expect(repeatAlert).toBeEnabled()
    expect(repeatAlert).toBeChecked()

    fireEvent.click(restSound)

    expect(repeatAlert).toBeDisabled()
    expect(repeatAlert).toHaveAccessibleDescription(
      'Turn on Rest-end alert to enable repeating alerts.',
    )
    expect(repeatAlert).toBeChecked()
    expect(themeController.setWorkoutPreferences).toHaveBeenCalledOnce()
    expect(themeController.setWorkoutPreferences).toHaveBeenLastCalledWith({
      defaultRestDurationMs: 90_000,
      restSoundEnabled: false,
      repeatRestAlertEnabled: true,
    })

    fireEvent.click(repeatAlert)
    expect(themeController.setWorkoutPreferences).toHaveBeenCalledOnce()

    fireEvent.click(restSound)
    expect(repeatAlert).toBeEnabled()
    expect(repeatAlert).toBeChecked()
    expect(themeController.setWorkoutPreferences).toHaveBeenCalledTimes(2)
  })

  it('keeps the previous workout preference and exposes a retryable error when persistence fails', () => {
    const themeController = controller()
    vi.mocked(themeController.setWorkoutPreferences).mockImplementation(() => {
      throw new Error('write failed')
    })
    render(<SettingsSurface themePreferenceController={themeController} />)

    fireEvent.click(screen.getByRole('switch', { name: 'Rest-end alert' }))

    expect(screen.getByRole('switch', { name: 'Rest-end alert' })).toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to save workout settings. Try again.',
    )
  })

  it('persists the destructive confirmation preference without changing other settings', () => {
    const themeController = controller('dark')
    const onConfirmationPreferenceChange = vi.fn()
    render(
      <SettingsSurface
        onConfirmationPreferenceChange={onConfirmationPreferenceChange}
        themePreferenceController={themeController}
      />,
    )

    fireEvent.click(
      screen.getByRole('switch', { name: 'Confirm destructive actions' }),
    )

    expect(themeController.setConfirmationPreference).toHaveBeenCalledWith(
      false,
    )
    expect(onConfirmationPreferenceChange).toHaveBeenCalledWith(false)
    expect(
      screen.getByRole('switch', { name: 'Confirm destructive actions' }),
    ).not.toBeChecked()
    expect(screen.getByLabelText('Dark')).toBeChecked()
  })

  it('routes Export, Import, and Restore through the supplied actions and reports their results', async () => {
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
        onRestoreCompleted={onRestoreCompleted}
        restore={restore}
        themePreferenceController={controller()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    const backupStatus = await screen.findByText('Backup result')
    const backupFeedback = backupStatus.closest('[role="status"]')
    expect(backupFeedback).toHaveTextContent('Backup result')
    expect(backupFeedback).toHaveTextContent(
      'Backup created: heracles-backup-20260906T050000Z.json · 4 sessions',
    )
    expect(backup).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Backup result')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    const importStatus = await screen.findByText('Backup result')
    const importFeedback = importStatus.closest('[role="status"]')
    expect(importFeedback).toHaveTextContent('2 sessions added')
    expect(importFeedback).toHaveTextContent('1 duplicates skipped')
    expect(importFeedback).toHaveTextContent('1 conflicts left unchanged')
    expect(importBackup).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1))
    expect(onRestoreCompleted).toHaveBeenCalledOnce()
  })

  it('keeps a cancelled import quiet and leaves the Import action available', async () => {
    const importBackup = vi.fn(async () => null)
    render(
      <SettingsSurface
        importBackup={importBackup}
        themePreferenceController={controller()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(importBackup).toHaveBeenCalledOnce())

    expect(screen.queryByText('Backup result')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled()
  })

  it('reports backup and import failures without showing a success result', async () => {
    const backup = vi.fn(async () => {
      throw new Error('backup failed')
    })
    const importBackup = vi.fn(async () => {
      throw new Error('invalid backup')
    })
    render(
      <SettingsSurface
        backup={backup}
        importBackup={importBackup}
        themePreferenceController={controller()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to create backup. Try again.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to import backup. Try again.',
    )
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled()
  })

  it('locks Settings during confirmed replacement under Strict Mode', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const onRestoreMutationStarting = vi.fn(() => pending)
    const onRestoreCompleted = vi.fn()
    render(
      <StrictMode>
        <SettingsSurface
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

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
    expect(onRestoreMutationStarting).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Minutes')).toBeDisabled()
    expect(screen.getByLabelText('Dark')).toBeDisabled()
    expect(
      screen.getByRole('switch', { name: 'Rest-end alert' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled()
    expect(onRestoreCompleted).not.toHaveBeenCalled()

    await act(async () => {
      release()
      await pending
    })
    expect(onRestoreCompleted).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Minutes')).toBeDisabled()
  })

  it('requires the mounted Settings surface before a pending restore can mutate data', async () => {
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
        onRestoreMutationStarting={onRestoreMutationStarting}
        onRestoreCompleted={onRestoreCompleted}
        onRestoreRecoveryRequired={onRestoreRecoveryRequired}
        restore={restore}
        themePreferenceController={controller()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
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

  it('keeps the Settings lock and exposes a recovery error after replacement has started', async () => {
    const onRestoreMutationStarting = vi.fn()
    const onRestoreRecoveryRequired = vi.fn()
    const restore = vi.fn(
      async (lifecycle?: BackupRestoreMutationLifecycle) => {
        await lifecycle?.beforeMutation?.()
        throw new Error('restore failed')
      },
    )
    render(
      <SettingsSurface
        onRestoreMutationStarting={onRestoreMutationStarting}
        onRestoreRecoveryRequired={onRestoreRecoveryRequired}
        restore={restore}
        themePreferenceController={controller()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Restore recovery required',
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to restore backup. Reload to recover.',
    )
    expect(onRestoreMutationStarting).toHaveBeenCalledOnce()
    expect(onRestoreRecoveryRequired).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Minutes')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled()
  })
})
