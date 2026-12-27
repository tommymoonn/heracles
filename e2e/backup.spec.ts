import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import {
  backup,
  backupDurations,
  chooseFile,
  expectSessions,
  notices,
  openApp,
  press,
  saveWorkout,
} from './support'

test('importing adds sessions and never changes the ones already here', async ({
  page,
}) => {
  await openApp(page)
  await saveWorkout(page, 5)
  await press(page, 'Settings')
  await chooseFile(page, 'Import', backup)
  await expectSessions(page, ['5:00', ...backupDurations])

  // The same sessions again, but one of them says it took a minute longer.
  const conflicting = JSON.parse(backup)
  conflicting.sessions[0].finishedAtMs += 60_000
  await press(page, 'Settings')
  await chooseFile(page, 'Import', JSON.stringify(conflicting))
  await expect(notices(page)).toHaveCount(2)
  await expectSessions(page, ['5:00', ...backupDurations])
})

test('restoring replaces everything, once it is confirmed', async ({
  page,
}) => {
  await openApp(page)
  await saveWorkout(page, 5)
  await press(page, 'Start workout')
  await press(page, 'Settings')

  page.once('dialog', (dialog) => dialog.dismiss())
  await chooseFile(page, 'Restore', backup)
  await expect(page.getByRole('button', { name: 'Restore' })).toBeEnabled()
  await expectSessions(page, ['5:00'])
  await press(page, 'Settings')

  page.once('dialog', (dialog) => dialog.accept())
  await chooseFile(page, 'Restore', backup)
  await expect(page.getByLabel('Seconds')).toHaveValue('40')
  await expectSessions(page, backupDurations)
  await press(page, 'Timer')
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
})

test('a restore that fails halfway loses nothing', async ({ page }) => {
  await openApp(page)
  await saveWorkout(page, 5)
  await press(page, 'Settings')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    let written = 0
    IDBObjectStore.prototype.put = function (...args) {
      if (++written === 2) throw new DOMException('Full', 'QuotaExceededError')
      return put.apply(this, args)
    }
  })

  page.once('dialog', (dialog) => dialog.accept())
  await chooseFile(page, 'Restore', backup)
  await expect(notices(page)).toBeVisible()
  await expect(page.getByLabel('Seconds')).toHaveValue('30')
  await expectSessions(page, ['5:00'])
  await press(page, 'Timer')
  await press(page, 'Start workout')
})

test('an exported backup brings the sessions and settings back elsewhere', async ({
  page,
  browser,
}) => {
  await openApp(page)
  await saveWorkout(page, 5)
  await press(page, '+10 sec')
  await press(page, 'Settings')
  const download = page.waitForEvent('download')
  await press(page, 'Export')
  const exported = await readFile(await (await download).path(), 'utf8')

  const elsewhere = await browser.newPage()
  await openApp(elsewhere)
  await press(elsewhere, 'Settings')
  elsewhere.once('dialog', (dialog) => dialog.accept())
  await chooseFile(elsewhere, 'Restore', exported)
  await expect(elsewhere.getByLabel('Seconds')).toHaveValue('40')
  await expectSessions(elsewhere, ['5:00'])
  await elsewhere.close()
})
