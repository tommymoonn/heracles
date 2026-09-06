import { PersistedDataError } from './storageErrors'

export const SETTINGS_STORAGE_KEY = 'heracles.settings'
export const SETTINGS_SCHEMA_VERSION = 1

export type AppTheme = 'system' | 'light' | 'dark'

export type AppSettings = Readonly<{
  defaultRestDurationMs: number
  restSoundEnabled: boolean
  repeatRestAlertEnabled: boolean
  theme: AppTheme
  confirmLowRiskDestructiveActions: boolean
}>

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultRestDurationMs: 90_000,
  restSoundEnabled: true,
  repeatRestAlertEnabled: false,
  theme: 'system',
  confirmLowRiskDestructiveActions: true,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateAppSettings(value: unknown): AppSettings {
  if (!isRecord(value)) {
    throw new PersistedDataError('Persisted settings must be an object')
  }

  const expectedKeys = [
    'defaultRestDurationMs',
    'restSoundEnabled',
    'repeatRestAlertEnabled',
    'theme',
    'confirmLowRiskDestructiveActions',
  ].sort()
  const actualKeys = Object.keys(value).sort()

  if (
    actualKeys.length !== expectedKeys.length ||
    actualKeys.some((key, index) => key !== expectedKeys[index])
  ) {
    throw new PersistedDataError(
      'Persisted settings contain an unexpected shape',
    )
  }

  if (
    typeof value.defaultRestDurationMs !== 'number' ||
    !Number.isFinite(value.defaultRestDurationMs) ||
    value.defaultRestDurationMs < 0
  ) {
    throw new PersistedDataError(
      'Persisted default rest duration must be a non-negative number',
    )
  }

  if (
    typeof value.restSoundEnabled !== 'boolean' ||
    typeof value.repeatRestAlertEnabled !== 'boolean' ||
    typeof value.confirmLowRiskDestructiveActions !== 'boolean'
  ) {
    throw new PersistedDataError('Persisted settings contain invalid booleans')
  }

  if (
    value.theme !== 'system' &&
    value.theme !== 'light' &&
    value.theme !== 'dark'
  ) {
    throw new PersistedDataError('Persisted settings contain an invalid theme')
  }

  return {
    defaultRestDurationMs: value.defaultRestDurationMs,
    restSoundEnabled: value.restSoundEnabled,
    repeatRestAlertEnabled: value.repeatRestAlertEnabled,
    theme: value.theme,
    confirmLowRiskDestructiveActions: value.confirmLowRiskDestructiveActions,
  }
}

export class SettingsStorage {
  constructor(private readonly storage: Storage = globalThis.localStorage) {}

  save(settings: AppSettings) {
    const validated = validateAppSettings(settings)
    this.storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: SETTINGS_SCHEMA_VERSION, settings: validated }),
    )
  }

  load(): AppSettings | null {
    const raw = this.storage.getItem(SETTINGS_STORAGE_KEY)
    if (raw === null) {
      return null
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (error) {
      throw new PersistedDataError('Persisted settings are not valid JSON', {
        cause: error,
      })
    }

    if (!isRecord(parsed)) {
      throw new PersistedDataError(
        'Persisted settings envelope must be an object',
      )
    }

    const keys = Object.keys(parsed).sort()
    if (
      keys.length !== 2 ||
      keys[0] !== 'settings' ||
      keys[1] !== 'version' ||
      parsed.version !== SETTINGS_SCHEMA_VERSION
    ) {
      throw new PersistedDataError(
        'Persisted settings use an unsupported schema version',
      )
    }

    return validateAppSettings(parsed.settings)
  }

  replace(settings: AppSettings | null) {
    if (settings === null) {
      this.clear()
      return
    }
    this.save(settings)
  }

  captureRollbackSnapshot() {
    return this.storage.getItem(SETTINGS_STORAGE_KEY)
  }

  restoreRollbackSnapshot(snapshot: string | null) {
    if (snapshot === null) {
      this.clear()
      return
    }
    this.storage.setItem(SETTINGS_STORAGE_KEY, snapshot)
  }

  clear() {
    this.storage.removeItem(SETTINGS_STORAGE_KEY)
  }
}
