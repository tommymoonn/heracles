import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

function fixture(name: string) {
  return readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8')
}

/**
 * What the last React version left in a browser: three saved sessions, changed
 * settings, and a workout 30 seconds into the rest after its second set.
 * Captured from that version. Never edit it to suit new code.
 */
export const storedData = JSON.parse(fixture('stored-data.json')) as {
  takenAtMs: number
  database: { version: number; stores: Record<string, [string, unknown][]> }
  localStorage: Record<string, string>
}

/** Puts data in the browser before the app has ever run there. */
export async function seed(page: Page, data: typeof storedData) {
  // A page of the same origin that does not run the app.
  await page.route('**/seed', (route) =>
    route.fulfill({ contentType: 'text/html', body: '' }),
  )
  await page.goto('./seed')
  await page.evaluate(async ({ database, localStorage: settings }) => {
    Object.assign(localStorage, settings)
    await new Promise<void>((resolve, reject) => {
      const opening = indexedDB.open('heracles', database.version)
      opening.onerror = () => reject(opening.error)
      opening.onupgradeneeded = () => {
        for (const [name, entries] of Object.entries(database.stores)) {
          const store = opening.result.createObjectStore(name)
          for (const [key, value] of entries) store.put(value, key)
        }
      }
      opening.onsuccess = () => {
        opening.result.close()
        resolve()
      }
    })
  }, data)
}

/** A backup the same version exported, with the same sessions and settings. */
export const backup = fixture('backup.json')
/** How long its sessions took, newest first. */
export const backupDurations = ['26:45', '1:30', '4:18']

/** The browser's clock stands still unless a test moves it. */
export async function openApp(page: Page, atMs = storedData.takenAtMs) {
  await page.clock.install({ time: atMs - 1_000 })
  await page.clock.pauseAt(atMs)
  await page.goto('./')
}

export function press(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true }).click()
}

/** What the app has said so far, while the clock stands still. */
export function notices(page: Page) {
  return page
    .getByRole('region', { name: 'Notifications' })
    .getByRole('listitem')
}

/** The large time or set on the Timer. */
export function figure(page: Page, name: string) {
  return page.getByRole('heading', { name, exact: true })
}

export async function saveWorkout(page: Page, minutes: number) {
  await press(page, 'Start workout')
  await press(page, 'Set 1 done')
  await page.clock.fastForward(minutes * 60_000)
  await press(page, 'Finish workout')
  await press(page, 'Save workout')
  await press(page, 'New workout')
}

/** Exactly these saved sessions, newest first, by how long each took. */
export async function expectSessions(page: Page, durations: string[]) {
  await press(page, 'Records')
  await expect(
    page
      .getByRole('region', { name: 'Completed sessions' })
      .getByRole('listitem'),
  ).toHaveText(durations.map((duration) => new RegExp(`, ${duration}\\s*$`)))
}

export async function chooseFile(
  page: Page,
  action: 'Import' | 'Restore',
  text: string,
) {
  const chooser = page.waitForEvent('filechooser')
  await press(page, action)
  await (
    await chooser
  ).setFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  })
}
