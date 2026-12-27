import { recolorAtOnce } from '../../shared/lib/recolorAtOnce'
import {
  loadSettings,
  saveSettings,
  type AppSettings,
} from '../../storage/settingsStorage'

const DEFAULT_SETTINGS: AppSettings = {
  defaultRestDurationMs: 90_000,
  restSoundEnabled: true,
  repeatRestAlertEnabled: false,
  theme: 'system',
  confirmLowRiskDestructiveActions: true,
}

function readSettings() {
  try {
    return loadSettings() ?? DEFAULT_SETTINGS
  } catch {
    // Left as it is until the user changes a setting.
    return DEFAULT_SETTINGS
  }
}

const systemDark = matchMedia('(prefers-color-scheme: dark)')

/** The user's settings: kept, applied, and read from here by the whole app. */
class Preferences {
  #settings = $state.raw(readSettings())
  #systemTheme = $state(systemDark.matches ? 'dark' : 'light')

  /** The system's, until the user picks one. */
  readonly theme = $derived(
    this.#settings.theme === 'system'
      ? this.#systemTheme
      : this.#settings.theme,
  )
  readonly restAlert = $derived({
    soundEnabled: this.#settings.restSoundEnabled,
    repeatEnabled: this.#settings.repeatRestAlertEnabled,
  })

  constructor() {
    systemDark.addEventListener('change', ({ matches }) => {
      this.#systemTheme = matches ? 'dark' : 'light'
      this.applyTheme()
    })
  }

  get settings() {
    return this.#settings
  }

  /** Throws, and changes nothing, when it cannot be saved. */
  update(changes: Partial<AppSettings>) {
    const next = { ...this.#settings, ...changes }
    saveSettings(next)
    this.#settings = next
    if (changes.theme) this.applyTheme()
  }

  applyTheme() {
    const { theme } = this
    recolorAtOnce(() => {
      document.documentElement.dataset.theme = theme
    })
    document
      .getElementById('heracles-favicon')
      ?.setAttribute('href', `./favicon-${theme}.svg`)
  }
}

export const preferences = new Preferences()
