const SETTINGS_KEY = 'heracles.settings'
const SETTINGS_VERSION = 1

export type AppSettings = Readonly<{
  defaultRestDurationMs: number
  restSoundEnabled: boolean
  repeatRestAlertEnabled: boolean
  theme: 'system' | 'light' | 'dark'
  confirmLowRiskDestructiveActions: boolean
}>

export function parseSettings(value: unknown): AppSettings {
  const {
    defaultRestDurationMs,
    restSoundEnabled,
    repeatRestAlertEnabled,
    theme,
    confirmLowRiskDestructiveActions,
  } = (value ?? {}) as Record<string, unknown>
  if (
    typeof defaultRestDurationMs !== 'number' ||
    !Number.isFinite(defaultRestDurationMs) ||
    defaultRestDurationMs < 0 ||
    typeof restSoundEnabled !== 'boolean' ||
    typeof repeatRestAlertEnabled !== 'boolean' ||
    (theme !== 'system' && theme !== 'light' && theme !== 'dark') ||
    typeof confirmLowRiskDestructiveActions !== 'boolean'
  ) {
    throw new Error('The settings cannot be read')
  }
  return {
    defaultRestDurationMs,
    restSoundEnabled,
    repeatRestAlertEnabled,
    theme,
    confirmLowRiskDestructiveActions,
  }
}

/** Null when none were ever saved. */
export function loadSettings() {
  const stored = localStorage.getItem(SETTINGS_KEY)
  if (stored === null) return null
  const { version, settings } = JSON.parse(stored)
  if (version !== SETTINGS_VERSION) {
    throw new Error('The settings are of an unknown version')
  }
  return parseSettings(settings)
}

function write(stored: string | null) {
  if (stored === null) localStorage.removeItem(SETTINGS_KEY)
  else localStorage.setItem(SETTINGS_KEY, stored)
}

/** Null goes back to the defaults. Returns a way to undo it. */
export function saveSettings(settings: AppSettings | null) {
  const before = localStorage.getItem(SETTINGS_KEY)
  write(settings && JSON.stringify({ version: SETTINGS_VERSION, settings }))
  return () => write(before)
}
