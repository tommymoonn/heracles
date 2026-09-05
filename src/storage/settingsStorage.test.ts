import { beforeEach, describe, expect, it } from 'vitest'

import { PersistedDataError } from './storageErrors'
import {
  SETTINGS_STORAGE_KEY,
  SettingsStorage,
  type AppSettings,
} from './settingsStorage'

const settings: AppSettings = {
  defaultRestDurationMs: 90_000,
  restSoundEnabled: true,
  repeatRestAlertEnabled: false,
  theme: 'system',
  confirmLowRiskDestructiveActions: true,
}

beforeEach(() => {
  localStorage.clear()
})

describe('SettingsStorage', () => {
  it('round-trips small application settings through localStorage', () => {
    const storage = new SettingsStorage(localStorage)

    storage.save(settings)

    expect(
      JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? 'null'),
    ).toEqual({
      version: 1,
      settings,
    })
    expect(storage.load()).toEqual(settings)
  })

  it('returns null when settings have never been stored', () => {
    const storage = new SettingsStorage(localStorage)

    expect(storage.load()).toBeNull()
  })

  it('fails safely when persisted settings JSON or shape is corrupt', () => {
    const storage = new SettingsStorage(localStorage)

    localStorage.setItem(SETTINGS_STORAGE_KEY, '{broken-json')
    expect(() => storage.load()).toThrow(PersistedDataError)

    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        settings: { ...settings, defaultRestDurationMs: -1 },
      }),
    )
    expect(() => storage.load()).toThrow(PersistedDataError)

    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: 2, settings }),
    )
    expect(() => storage.load()).toThrow(PersistedDataError)
  })
})

describe('SettingsStorage full restore replacement', () => {
  it('replaces or clears the settings key and can restore the exact prior raw value', () => {
    const storage = new SettingsStorage(localStorage)
    const priorRaw = '{legacy-or-corrupt-settings}'
    localStorage.setItem(SETTINGS_STORAGE_KEY, priorRaw)
    const snapshot = storage.captureRollbackSnapshot()

    storage.replace(settings)
    expect(storage.load()).toEqual(settings)

    storage.restoreRollbackSnapshot(snapshot)
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toBe(priorRaw)

    storage.replace(null)
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull()
  })
})
