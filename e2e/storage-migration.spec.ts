import { test, expect } from '@playwright/test'

test(
  'version 2 resets workout IndexedDB while preserving local settings',
  { tag: '@desktop-only' },
  async ({ page }) => {
    const diagnostics: string[] = []
    page.on('pageerror', (error) => diagnostics.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        diagnostics.push(`${message.type()}: ${message.text()}`)
      }
    })

    await page.route('**/migration-setup', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    )
    await page.goto('/migration-setup')
    await page.unroute('**/migration-setup')

    const settings = JSON.stringify({
      version: 1,
      settings: {
        defaultRestDurationMs: 45_000,
        restSoundEnabled: true,
        repeatRestAlertEnabled: false,
        theme: 'dark',
        confirmLowRiskDestructiveActions: true,
      },
    })
    await page.evaluate(async (persistedSettings) => {
      await new Promise<void>((resolve, reject) => {
        const deletion = indexedDB.deleteDatabase('heracles')
        deletion.onsuccess = () => resolve()
        deletion.onerror = () => reject(deletion.error)
      })
      await new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open('heracles', 1)
        opening.onupgradeneeded = () => {
          opening.result
            .createObjectStore('active-workout')
            .put({ restIntervalMs: 30_000 }, 'current')
          opening.result
            .createObjectStore('completed-sessions')
            .put({ restIntervalMs: 30_000 }, 'legacy-session')
        }
        opening.onsuccess = () => {
          opening.result.close()
          resolve()
        }
        opening.onerror = () => reject(opening.error)
      })
      localStorage.setItem('heracles.settings', persistedSettings)
    }, settings)

    await page.goto('/#/timer')
    await expect(
      page.getByRole('button', { name: 'Start workout', exact: true }),
    ).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const migrated = await page.evaluate(
      () =>
        new Promise<{ version: number; active: number; completed: number }>(
          (resolve, reject) => {
            const opening = indexedDB.open('heracles')
            opening.onsuccess = () => {
              const database = opening.result
              const transaction = database.transaction(
                ['active-workout', 'completed-sessions'],
                'readonly',
              )
              const active = transaction.objectStore('active-workout').count()
              const completed = transaction
                .objectStore('completed-sessions')
                .count()
              transaction.oncomplete = () => {
                resolve({
                  version: database.version,
                  active: active.result,
                  completed: completed.result,
                })
                database.close()
              }
              transaction.onerror = () => reject(transaction.error)
            }
            opening.onerror = () => reject(opening.error)
          },
        ),
    )
    expect(migrated).toEqual({ version: 2, active: 0, completed: 0 })
    expect(
      await page.evaluate(() => localStorage.getItem('heracles.settings')),
    ).toBe(settings)
    expect(diagnostics).toEqual([])
  },
)
