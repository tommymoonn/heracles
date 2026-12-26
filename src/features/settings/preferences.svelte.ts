import { recolorAtOnce } from '../../shared/lib/recolorAtOnce'
import {
  DEFAULT_APP_SETTINGS,
  SettingsStorage,
  type AppSettings,
} from '../../storage/settingsStorage'

type Theme = 'light' | 'dark'

/** The user's settings: kept, applied, and read from here by the whole app. */
class Preferences {
  readonly #storage = new SettingsStorage()
  #settings: AppSettings = $state.raw(DEFAULT_APP_SETTINGS)

  readonly theme: Theme = $derived(
    this.#settings.theme === 'dark' ? 'dark' : 'light',
  )
  readonly restAlert = $derived({
    soundEnabled: this.#settings.restSoundEnabled,
    repeatEnabled: this.#settings.repeatRestAlertEnabled,
  })

  constructor() {
    let settings = DEFAULT_APP_SETTINGS
    let readable = true
    try {
      settings = this.#storage.load() ?? settings
    } catch {
      // Left as it is until the user changes a setting.
      readable = false
    }
    if (settings.theme === 'system') {
      settings = { ...settings, theme: systemTheme() }
      if (readable) {
        try {
          this.#storage.save(settings)
        } catch {
          // The theme still holds for this visit.
        }
      }
    }
    this.#settings = settings
  }

  get settings() {
    return this.#settings
  }

  /** Throws, and changes nothing, when it cannot be saved. */
  update(changes: Partial<AppSettings>) {
    const next = { ...this.#settings, ...changes }
    this.#storage.save(next)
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

function systemTheme(): Theme {
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export const preferences = new Preferences()
