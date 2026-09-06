import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppTheme } from '../../../storage/settingsStorage'
import type { ThemePreferenceControllerContract } from '../themePreference'
import { SettingsSurface } from './SettingsSurface'

function controller(initial: AppTheme = 'system') {
  let preference = initial
  const contract: ThemePreferenceControllerContract = {
    applyInitialTheme: vi.fn(),
    dispose: vi.fn(),
    getPreference: () => preference,
    setPreference: vi.fn((next: AppTheme) => {
      preference = next
    }),
    start: vi.fn(),
  }
  return contract
}

beforeEach(() => {
  document.documentElement.dataset.theme = 'light'
})

describe('SettingsSurface', () => {
  it('exposes only System, Light, and Dark theme settings and moves focus into the surface', () => {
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
    expect(screen.queryByText(/rest duration/i)).toBeNull()
    expect(screen.queryByText(/sound/i)).toBeNull()
    expect(screen.queryByText(/backup|import|restore/i)).toBeNull()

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
})
