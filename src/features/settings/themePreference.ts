import {
  DEFAULT_APP_SETTINGS,
  SettingsStorage,
  type AppSettings,
  type AppTheme,
} from '../../storage/settingsStorage'

export type ResolvedAppTheme = 'light' | 'dark'

type SystemThemeChangeListener = () => void

export interface SystemThemeMediaQuery {
  readonly matches: boolean
  addEventListener: (
    type: 'change',
    listener: SystemThemeChangeListener,
  ) => void
  removeEventListener: (
    type: 'change',
    listener: SystemThemeChangeListener,
  ) => void
}

export interface ThemePreferenceSettingsStorage {
  load: () => AppSettings | null
  save: (settings: AppSettings) => void
}

export interface ThemePreferenceControllerContract {
  applyInitialTheme: () => void
  start: () => void
  dispose: () => void
  getPreference: () => AppTheme
  setPreference: (preference: AppTheme) => void
}

export interface ThemePreferenceControllerOptions {
  root: HTMLElement
  settingsStorage: ThemePreferenceSettingsStorage
  systemThemeMediaQuery: SystemThemeMediaQuery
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

function loadSettingsOrDefaults(
  settingsStorage: ThemePreferenceSettingsStorage,
): AppSettings {
  try {
    return settingsStorage.load() ?? DEFAULT_APP_SETTINGS
  } catch {
    return DEFAULT_APP_SETTINGS
  }
}

export class ThemePreferenceController implements ThemePreferenceControllerContract {
  private settings: AppSettings
  private started = false

  private readonly handleSystemThemeChange = () => {
    if (this.settings.theme === 'system') {
      this.applyCurrentTheme()
    }
  }

  constructor(private readonly options: ThemePreferenceControllerOptions) {
    this.settings = loadSettingsOrDefaults(options.settingsStorage)
  }

  applyInitialTheme() {
    this.applyCurrentTheme()
  }

  start() {
    if (this.started) {
      return
    }

    this.started = true
    this.options.systemThemeMediaQuery.addEventListener(
      'change',
      this.handleSystemThemeChange,
    )
    this.applyCurrentTheme()
  }

  dispose() {
    if (!this.started) {
      return
    }

    this.started = false
    this.options.systemThemeMediaQuery.removeEventListener(
      'change',
      this.handleSystemThemeChange,
    )
  }

  getPreference() {
    return this.settings.theme
  }

  setPreference(preference: AppTheme) {
    const nextSettings: AppSettings = {
      ...this.settings,
      theme: preference,
    }

    this.options.settingsStorage.save(nextSettings)
    this.settings = nextSettings
    this.applyCurrentTheme()
  }

  private applyCurrentTheme() {
    this.options.root.dataset.theme = resolveAppTheme(
      this.settings.theme,
      this.options.systemThemeMediaQuery.matches,
    )
  }
}

function createSystemThemeMediaQuery(): SystemThemeMediaQuery {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return {
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

  return {
    get matches() {
      return mediaQuery.matches
    },
    addEventListener: (_type, listener) => {
      mediaQuery.addEventListener('change', listener)
    },
    removeEventListener: (_type, listener) => {
      mediaQuery.removeEventListener('change', listener)
    },
  }
}

export function createThemePreferenceController(): ThemePreferenceController {
  return new ThemePreferenceController({
    root: document.documentElement,
    settingsStorage: new SettingsStorage(),
    systemThemeMediaQuery: createSystemThemeMediaQuery(),
  })
}
