import { recolorAtOnce } from '../../shared/lib/recolorAtOnce'
import {
  DEFAULT_APP_SETTINGS,
  SettingsStorage,
  type AppSettings,
  type AppTheme,
} from '../../storage/settingsStorage'

export type ResolvedAppTheme = 'light' | 'dark'

export type WorkoutPreferences = Readonly<
  Pick<
    AppSettings,
    'defaultRestDurationMs' | 'restSoundEnabled' | 'repeatRestAlertEnabled'
  >
>

export interface ThemePreferenceSettingsStorage {
  load: () => AppSettings | null
  save: (settings: AppSettings) => void
}

export interface ThemePreferenceControllerContract {
  applyInitialTheme: () => void
  getPreference: () => ResolvedAppTheme
  getSettings: () => AppSettings
  setPreference: (preference: ResolvedAppTheme) => void
  setConfirmationPreference: (required: boolean) => AppSettings
  setWorkoutPreferences: (preferences: WorkoutPreferences) => AppSettings
}

export interface ThemePreferenceControllerOptions {
  root: HTMLElement
  settingsStorage: ThemePreferenceSettingsStorage
  systemPrefersDark: boolean
}

export function resolveAppTheme(
  preference: AppTheme,
  systemPrefersDark: boolean,
): ResolvedAppTheme {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light'
  }

  return preference
}

export class ThemePreferenceController implements ThemePreferenceControllerContract {
  private settings: AppSettings
  private shouldSaveInitialTheme = false

  constructor(private readonly options: ThemePreferenceControllerOptions) {
    try {
      this.settings = options.settingsStorage.load() ?? DEFAULT_APP_SETTINGS
      this.shouldSaveInitialTheme = this.settings.theme === 'system'
    } catch {
      // Leave unreadable settings intact until the user makes a change.
      this.settings = DEFAULT_APP_SETTINGS
    }
    this.settings = { ...this.settings, theme: this.getPreference() }
  }

  applyInitialTheme() {
    this.applyCurrentTheme()
    if (this.shouldSaveInitialTheme) {
      this.shouldSaveInitialTheme = false
      try {
        this.options.settingsStorage.save(this.settings)
      } catch {
        // Keep the initial theme in memory when storage is unavailable.
      }
    }
  }

  getPreference() {
    return resolveAppTheme(this.settings.theme, this.options.systemPrefersDark)
  }

  getSettings() {
    return this.settings
  }

  setPreference(preference: ResolvedAppTheme) {
    const nextSettings: AppSettings = {
      ...this.settings,
      theme: preference,
    }

    this.options.settingsStorage.save(nextSettings)
    this.settings = nextSettings
    this.applyCurrentTheme()
  }

  setConfirmationPreference(required: boolean) {
    const nextSettings: AppSettings = {
      ...this.settings,
      confirmLowRiskDestructiveActions: required,
    }

    this.options.settingsStorage.save(nextSettings)
    this.settings = nextSettings
    return nextSettings
  }

  setWorkoutPreferences(preferences: WorkoutPreferences) {
    const nextSettings: AppSettings = {
      ...this.settings,
      ...preferences,
    }

    this.options.settingsStorage.save(nextSettings)
    this.settings = nextSettings
    return nextSettings
  }

  private applyCurrentTheme() {
    const theme = this.getPreference()
    const { root } = this.options
    recolorAtOnce(() => {
      root.dataset.theme = theme
    })
    root.ownerDocument
      .getElementById('heracles-favicon')
      ?.setAttribute('href', `./favicon-${theme}.svg`)
  }
}

export function createThemePreferenceController(): ThemePreferenceController {
  return new ThemePreferenceController({
    root: document.documentElement,
    settingsStorage: new SettingsStorage(),
    systemPrefersDark:
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  })
}
