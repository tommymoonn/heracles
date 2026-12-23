import { readFile } from 'node:fs/promises'
import { test, expect, startWorkout, completeSet } from './fixtures'
import {
  backupFixture,
  chooseBackup,
  importFixture,
} from './support/backupFixture'

test('backup download and import distinguish duplicates, conflicts and new sessions without replacing local data', async ({
  page,
}) => {
  await importFixture(page, 1)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const path = await (await download).path()
  if (!path) throw new Error('Backup download missing')
  const document = await readFile(path, 'utf8')
  await chooseBackup(page, 'Import', document)
  await expect(
    page.getByRole('status').filter({ hasText: 'Backup result' }),
  ).toContainText('1 duplicates skipped')
  await chooseBackup(page, 'Import', backupFixture(2, 3, 1_000))
  await expect(
    page.getByRole('status').filter({ hasText: 'Backup result' }),
  ).toContainText('1 sessions added')
  await expect(
    page.getByRole('status').filter({ hasText: 'Backup result' }),
  ).toContainText('1 conflicts left unchanged')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await chooseBackup(page, 'Import', '{invalid-json')
  await expect(page.getByRole('alert')).toContainText(
    'Unable to import backup. Try again.',
  )
  await chooseBackup(page, 'Import', document)
  await expect(
    page.getByRole('status').filter({ hasText: 'Backup result' }),
  ).toContainText('1 duplicates skipped')
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  const list = page.getByRole('region', { name: 'Completed sessions' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('button').last()).toHaveAccessibleName(
    /0:40 workout/,
  )
})

test('a short workout exports v2 and edited v1 import cannot mutate sessions', async ({
  page,
}) => {
  await startWorkout(page)
  await completeSet(page, 1)
  await page
    .getByRole('button', { name: 'Finish workout', exact: true })
    .click()
  await page.getByRole('button', { name: 'Save workout', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Session saved to Records.' }),
  ).toContainText('Session saved to Records.')
  await page.getByRole('button', { name: 'New workout', exact: true }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const path = await (await download).path()
  if (!path) throw new Error('Backup download missing')
  const document = await readFile(path, 'utf8')
  const exported = JSON.parse(document) as {
    version: number
    sessions: Array<{ session: { sets: Record<string, unknown>[] } }>
  }
  expect(exported.version).toBe(2)
  expect(exported.sessions[0]?.session.sets[0]).toHaveProperty(
    'postSetIntervalMs',
  )
  expect(document).not.toContain('"restIntervalMs"')
  expect(document).not.toContain('"actualRestMs"')

  await chooseBackup(
    page,
    'Import',
    JSON.stringify({ ...exported, version: 1 }),
  )
  await expect(page.getByRole('alert')).toContainText(
    'Unable to import backup. Try again.',
  )
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  await expect(
    page
      .getByRole('region', { name: 'Completed sessions' })
      .getByRole('listitem'),
  ).toHaveCount(1)
})

test('destructive restore always confirms, Cancel is safe and accepted backup replaces data and unfinished workout', async ({
  page,
}) => {
  await importFixture(page, 1)
  await startWorkout(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page
    .getByRole('switch', {
      name: 'Confirm destructive actions',
      exact: true,
    })
    .click()
  const original = backupFixture(2)
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm')
    expect(dialog.message()).toContain('discards any unfinished workout')
    await dialog.dismiss()
  })
  await chooseBackup(page, 'Restore', original)
  await expect(
    page.getByRole('button', { name: 'Restore', exact: true }),
  ).toBeEnabled()
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Set 1 done', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  page.once('dialog', async (dialog) => {
    await dialog.accept()
  })
  await chooseBackup(page, 'Restore', original)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(
    page.getByRole('switch', {
      name: 'Confirm destructive actions',
      exact: true,
    }),
  ).toBeChecked()
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  await expect(
    page
      .getByRole('region', { name: 'Completed sessions' })
      .getByRole('listitem'),
  ).toHaveCount(2)
})
