import { fireEvent, render, screen } from '@testing-library/react'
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
  it('exposes only the approved Appearance, Timer, and Sound settings and moves focus into the surface', () => {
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
    expect(screen.queryByText(/backup|import|restore/i)).toBeNull()
    expect(screen.queryByText(/confirmation/i)).toBeNull()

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
})
