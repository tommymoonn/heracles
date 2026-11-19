import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_APP_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SettingsStorage,
  type AppSettings,
} from '../../storage/settingsStorage'
import {
  ThemePreferenceController,
  type SystemThemeMediaQuery,
} from './themePreference'

class FakeSystemThemeMediaQuery implements SystemThemeMediaQuery {
  matches: boolean
  private listeners = new Set<() => void>()

  constructor(matches: boolean) {
    this.matches = matches
  }

  addEventListener(_type: 'change', listener: () => void) {
    this.listeners.add(listener)
  }

  removeEventListener(_type: 'change', listener: () => void) {
    this.listeners.delete(listener)
  }

  setMatches(matches: boolean) {
    this.matches = matches
    for (const listener of this.listeners) {
      listener()
    }
  }
}

const savedSettings: AppSettings = {
  defaultRestDurationMs: 120_000,
  restSoundEnabled: false,
  repeatRestAlertEnabled: true,
  theme: 'system',
  confirmLowRiskDestructiveActions: false,
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.dataset.theme = 'pending'
})

describe('ThemePreferenceController', () => {
  it('updates the tab icon for explicit and system theme changes', () => {
    const favicon = document.createElement('link')
    favicon.id = 'heracles-favicon'
    favicon.rel = 'icon'
    document.head.append(favicon)

    const mediaQuery = new FakeSystemThemeMediaQuery(false)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: new SettingsStorage(localStorage),
      systemThemeMediaQuery: mediaQuery,
    })

    controller.applyInitialTheme()
    expect(favicon.getAttribute('href')).toBe('./favicon-light.svg')

    controller.setPreference('dark')
    expect(favicon.getAttribute('href')).toBe('./favicon-dark.svg')

    controller.setPreference('system')
    controller.start()
    expect(favicon.getAttribute('href')).toBe('./favicon-light.svg')

    mediaQuery.setMatches(true)
    expect(favicon.getAttribute('href')).toBe('./favicon-dark.svg')

    controller.dispose()
    favicon.remove()
  })

  it('applies the persisted theme before mounting and preserves other settings when switching themes', () => {
    const storage = new SettingsStorage(localStorage)
    storage.save({ ...savedSettings, theme: 'dark' })
    const mediaQuery = new FakeSystemThemeMediaQuery(false)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemThemeMediaQuery: mediaQuery,
    })

    expect(document.documentElement.dataset.theme).toBe('pending')
    expect(controller.getPreference()).toBe('dark')

    controller.applyInitialTheme()
    expect(document.documentElement.dataset.theme).toBe('dark')

    controller.setPreference('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(storage.load()).toEqual({ ...savedSettings, theme: 'light' })

    controller.setPreference('system')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(storage.load()).toEqual({ ...savedSettings, theme: 'system' })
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
        systemThemeMediaQuery: new FakeSystemThemeMediaQuery(systemPrefersDark),
      })

      controller.applyInitialTheme()
      expect(document.documentElement.dataset.theme).toBe(resolved)

      controller.start()
      expect(document.documentElement.dataset.theme).toBe(resolved)
    },
  )

  it('follows runtime system changes only while System is selected', () => {
    const mediaQuery = new FakeSystemThemeMediaQuery(false)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: new SettingsStorage(localStorage),
      systemThemeMediaQuery: mediaQuery,
    })

    controller.applyInitialTheme()
    controller.start()
    expect(controller.getPreference()).toBe('system')
    expect(document.documentElement.dataset.theme).toBe('light')

    mediaQuery.setMatches(true)
    expect(document.documentElement.dataset.theme).toBe('dark')

    controller.setPreference('light')
    mediaQuery.setMatches(false)
    mediaQuery.setMatches(true)
    expect(document.documentElement.dataset.theme).toBe('light')

    controller.dispose()
    controller.setPreference('system')
    mediaQuery.setMatches(false)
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
    const mediaQuery = new FakeSystemThemeMediaQuery(true)
    const storage = new SettingsStorage(localStorage)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemThemeMediaQuery: mediaQuery,
    })

    controller.applyInitialTheme()

    expect(controller.getPreference()).toBe('system')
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
      systemThemeMediaQuery: new FakeSystemThemeMediaQuery(false),
    })
    controller.applyInitialTheme()

    expect(() => controller.setPreference('dark')).toThrow(
      'storage unavailable',
    )
    expect(controller.getPreference()).toBe('system')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('persists workout preferences without changing theme or confirmation settings', () => {
    const storage = new SettingsStorage(localStorage)
    storage.save(savedSettings)
    const controller = new ThemePreferenceController({
      root: document.documentElement,
      settingsStorage: storage,
      systemThemeMediaQuery: new FakeSystemThemeMediaQuery(false),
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
      systemThemeMediaQuery: new FakeSystemThemeMediaQuery(false),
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
      systemThemeMediaQuery: new FakeSystemThemeMediaQuery(false),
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
      systemThemeMediaQuery: new FakeSystemThemeMediaQuery(false),
    })

    expect(() => controller.setConfirmationPreference(true)).toThrow(
      'storage unavailable',
    )
    expect(controller.getSettings()).toEqual(savedSettings)
  })
})
