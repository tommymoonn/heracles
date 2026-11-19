import { describe, expect, it, vi } from 'vitest'

import indexHtml from '../../../index.html?raw'

const SETTINGS_STORAGE_KEY = 'heracles.settings'

type BootstrapScenario = Readonly<{
  storedValue?: string | null
  storageError?: Error
  systemPrefersDark: boolean
  onFaviconChange?: (href: string) => void
}>

function extractThemeBootstrapScript() {
  const parsed = new DOMParser().parseFromString(indexHtml, 'text/html')
  const scripts = Array.from(parsed.head.querySelectorAll('script:not([src])'))

  if (scripts.length !== 1) {
    throw new Error('Expected exactly one blocking theme bootstrap script')
  }

  const script = scripts[0]?.textContent?.trim()
  if (!script) {
    throw new Error('Theme bootstrap script is empty')
  }

  return script
}

function runThemeBootstrap({
  storedValue = null,
  storageError,
  systemPrefersDark,
  onFaviconChange,
}: BootstrapScenario) {
  const root = { dataset: { theme: 'pending' } }
  const fakeDocument = {
    documentElement: root,
    getElementById: vi.fn((id: string) => {
      expect(id).toBe('heracles-favicon')
      return {
        setAttribute: (name: string, value: string) => {
          expect(name).toBe('href')
          onFaviconChange?.(value)
        },
      }
    }),
  }
  const fakeStorage = {
    getItem: vi.fn((key: string) => {
      expect(key).toBe(SETTINGS_STORAGE_KEY)
      if (storageError) {
        throw storageError
      }
      return storedValue
    }),
  }
  const fakeWindow = {
    matchMedia: vi.fn((query: string) => {
      expect(query).toBe('(prefers-color-scheme: dark)')
      return { matches: systemPrefersDark }
    }),
  }

  const execute = new Function(
    'document',
    'localStorage',
    'window',
    extractThemeBootstrapScript(),
  )
  execute(fakeDocument, fakeStorage, fakeWindow)

  return root.dataset.theme
}

function persistedTheme(theme: unknown) {
  return JSON.stringify({
    version: 1,
    settings: {
      defaultRestDurationMs: 90_000,
      restSoundEnabled: true,
      repeatRestAlertEnabled: false,
      theme,
      confirmLowRiskDestructiveActions: true,
    },
  })
}

describe('initial theme bootstrap', () => {
  it.each([
    { theme: 'dark', systemPrefersDark: false, expected: 'dark' },
    { theme: 'light', systemPrefersDark: true, expected: 'light' },
    { theme: 'system', systemPrefersDark: true, expected: 'dark' },
  ])(
    'selects the $expected favicon before application startup',
    ({ theme, systemPrefersDark, expected }) => {
      const faviconChanges: string[] = []
      runThemeBootstrap({
        storedValue: persistedTheme(theme),
        systemPrefersDark,
        onFaviconChange: (href) => faviconChanges.push(href),
      })
      expect(faviconChanges).toEqual([`./favicon-${expected}.svg`])
    },
  )

  it('resolves persisted Dark before normal application startup even when the OS prefers Light', () => {
    expect(
      runThemeBootstrap({
        storedValue: persistedTheme('dark'),
        systemPrefersDark: false,
      }),
    ).toBe('dark')
  })

  it('resolves persisted Light before normal application startup even when the OS prefers Dark', () => {
    expect(
      runThemeBootstrap({
        storedValue: persistedTheme('light'),
        systemPrefersDark: true,
      }),
    ).toBe('light')
  })

  it.each([
    { systemPrefersDark: true, expectedTheme: 'dark' },
    { systemPrefersDark: false, expectedTheme: 'light' },
  ])(
    'resolves System from the initial OS preference ($expectedTheme)',
    ({ systemPrefersDark, expectedTheme }) => {
      expect(
        runThemeBootstrap({
          storedValue: persistedTheme('system'),
          systemPrefersDark,
        }),
      ).toBe(expectedTheme)
    },
  )

  it.each([
    ['malformed JSON', '{not-json'],
    ['invalid persisted theme', persistedTheme('sepia')],
    [
      'unsupported settings envelope',
      JSON.stringify({ version: 2, settings: { theme: 'dark' } }),
    ],
    [
      'otherwise invalid settings record',
      JSON.stringify({
        version: 1,
        settings: {
          defaultRestDurationMs: -1,
          restSoundEnabled: true,
          repeatRestAlertEnabled: false,
          theme: 'dark',
          confirmLowRiskDestructiveActions: true,
        },
      }),
    ],
  ])('falls back safely to System for %s', (_label, storedValue) => {
    expect(runThemeBootstrap({ storedValue, systemPrefersDark: true })).toBe(
      'dark',
    )
  })

  it('falls back to a usable System theme when storage is unavailable and never leaves pending', () => {
    expect(
      runThemeBootstrap({
        storageError: new Error('storage unavailable'),
        systemPrefersDark: false,
      }),
    ).toBe('light')
  })
})
