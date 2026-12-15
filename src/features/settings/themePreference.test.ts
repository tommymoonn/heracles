import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_APP_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SettingsStorage,
  type AppSettings,
} from '../../storage/settingsStorage'
import { ThemePreferenceController } from './themePreference'

const savedSettings: AppSettings = {
  defaultRestDurationMs: 120_000,
  restSoundEnabled: false,
  repeatRestAlertEnabled: true,
  theme: 'light',
  confirmLowRiskDestructiveActions: false,
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.dataset.theme = 'pending'
})

describe('ThemePreferenceController', () => {
  it('updates the tab icon for the initial theme and explicit changes', () => {
    const favicon = document.createElement('link')
    favicon.id = 'heracles-favicon'
    favicon.rel = 'icon'
    document.head.append(favicon)

    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: new SettingsStorage(localStorage),
      systemPrefersDark: false,
    })

    controller.applyInitialTheme()
    expect(favicon.getAttribute('href')).toBe('./favicon-light.svg')

    controller.setPreference('dark')
    expect(favicon.getAttribute('href')).toBe('./favicon-dark.svg')

    favicon.remove()
  })

  it('applies the persisted theme before mounting and preserves other settings when switching themes', () => {
    const storage = new SettingsStorage(localStorage)
    storage.save({ ...savedSettings, theme: 'dark' })
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemPrefersDark: false,
    })

    expect(document.documentElement.dataset.theme).toBe('pending')
    expect(controller.getPreference()).toBe('dark')

    controller.applyInitialTheme()
    expect(document.documentElement.dataset.theme).toBe('dark')

    controller.setPreference('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(storage.load()).toEqual({ ...savedSettings, theme: 'light' })
  })

  it.each([
    { theme: 'dark' as const, systemPrefersDark: false, resolved: 'dark' },
    { theme: 'light' as const, systemPrefersDark: true, resolved: 'light' },
    { theme: 'system' as const, systemPrefersDark: true, resolved: 'dark' },
  ])(
    'keeps the pre-paint $resolved theme stable when runtime ownership starts',
    ({ theme, systemPrefersDark, resolved }) => {
      const storage = new SettingsStorage(localStorage)
      storage.save({ ...savedSettings, theme })
      document.documentElement.dataset.theme = resolved
      const controller = new ThemePreferenceController({
        root: document.documentElement,
        settingsStorage: storage,
        systemPrefersDark,
      })

      controller.applyInitialTheme()
      expect(document.documentElement.dataset.theme).toBe(resolved)
      expect(storage.load()).toEqual({ ...savedSettings, theme: resolved })
    },
  )

  it('saves the first system theme and keeps it on later visits', () => {
    const settingsStorage = new SettingsStorage(localStorage)
    const options = {
      root: document.documentElement,
      settingsStorage,
      systemPrefersDark: true,
    }
    new ThemePreferenceController(options).applyInitialTheme()
    expect(settingsStorage.load()?.theme).toBe('dark')
    new ThemePreferenceController({
      ...options,
      systemPrefersDark: false,
    }).applyInitialTheme()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('falls back safely to System for invalid stored settings and can recover on the next explicit choice', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        settings: { ...savedSettings, theme: 'sepia' },
      }),
    )
    const storage = new SettingsStorage(localStorage)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemPrefersDark: true,
    })

    controller.applyInitialTheme()

    expect(controller.getPreference()).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')

    controller.setPreference('light')
    expect(storage.load()).toEqual({ ...DEFAULT_APP_SETTINGS, theme: 'light' })
  })

  it('does not apply an unpersisted preference when storage rejects the write', () => {
    const backingStorage = new SettingsStorage(localStorage)
    const settingsStorage = {
      load: () => backingStorage.load(),
      save: vi.fn(() => {
        throw new Error('storage unavailable')
      }),
    }
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage,
      systemPrefersDark: false,
    })
    controller.applyInitialTheme()

    expect(() => controller.setPreference('dark')).toThrow(
      'storage unavailable',
    )
    expect(controller.getPreference()).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('persists workout preferences without changing theme or confirmation settings', () => {
    const storage = new SettingsStorage(localStorage)
    storage.save(savedSettings)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemPrefersDark: false,
    })

    expect(controller.getSettings()).toEqual(savedSettings)

    const nextSettings = controller.setWorkoutPreferences({
      defaultRestDurationMs: 75_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
    })

    expect(nextSettings).toEqual({
      ...savedSettings,
      defaultRestDurationMs: 75_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
    })
    expect(storage.load()).toEqual(nextSettings)
  })

  it('keeps the previous workout preferences when persistence rejects the write', () => {
    const backingStorage = new SettingsStorage(localStorage)
    backingStorage.save(savedSettings)
    const settingsStorage = {
      load: () => backingStorage.load(),
      save: vi.fn(() => {
        throw new Error('storage unavailable')
      }),
    }
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage,
      systemPrefersDark: false,
    })

    expect(() =>
      controller.setWorkoutPreferences({
        defaultRestDurationMs: 60_000,
        restSoundEnabled: true,
        repeatRestAlertEnabled: false,
      }),
    ).toThrow('storage unavailable')
    expect(controller.getSettings()).toEqual(savedSettings)
  })

  it('persists the lower-risk destructive confirmation preference without changing other settings', () => {
    const storage = new SettingsStorage(localStorage)
    storage.save({ ...savedSettings, confirmLowRiskDestructiveActions: true })
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemPrefersDark: false,
    })

    const nextSettings = controller.setConfirmationPreference(false)

    expect(nextSettings).toEqual({
      ...savedSettings,
      confirmLowRiskDestructiveActions: false,
    })
    expect(storage.load()).toEqual(nextSettings)
  })

  it('keeps the previous confirmation preference when persistence rejects the write', () => {
    const backingStorage = new SettingsStorage(localStorage)
    backingStorage.save(savedSettings)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: {
        load: () => backingStorage.load(),
        save: vi.fn(() => {
          throw new Error('storage unavailable')
        }),
      },
      systemPrefersDark: false,
    })

    expect(() => controller.setConfirmationPreference(true)).toThrow(
      'storage unavailable',
    )
    expect(controller.getSettings()).toEqual(savedSettings)
  })
})
