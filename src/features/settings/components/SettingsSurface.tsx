import { useEffect, useRef, useState } from 'react'

import type { AppTheme } from '../../../storage/settingsStorage'
import { Button, SegmentedControl } from '../../../shared/ui'
import type { ThemePreferenceControllerContract } from '../themePreference'

import './SettingsSurface.css'

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

export interface SettingsSurfaceProps {
  onBack: () => void
  themePreferenceController: ThemePreferenceControllerContract
}

export function SettingsSurface({
  onBack,
  themePreferenceController,
}: SettingsSurfaceProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [theme, setTheme] = useState<AppTheme>(() =>
    themePreferenceController.getPreference(),
  )
  const [saveError, setSaveError] = useState(false)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const changeTheme = (nextTheme: AppTheme) => {
    try {
      themePreferenceController.setPreference(nextTheme)
      setTheme(nextTheme)
      setSaveError(false)
    } catch {
      setSaveError(true)
    }
  }

  return (
    <section aria-labelledby="settings-title" className="settings-surface">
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
            value={theme}
          />
        </div>

        {saveError ? (
          <p className="settings-surface__error" role="alert">
            Unable to save theme preference. Try again.
          </p>
        ) : null}
      </div>
    </section>
  )
}
