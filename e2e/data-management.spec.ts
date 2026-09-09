import { readFile } from 'node:fs/promises'
import { test, expect, startWorkout } from './fixtures'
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
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  const path = await (await download).path()
  if (!path) throw new Error('Backup download missing')
  const document = await readFile(path, 'utf8')
  await chooseBackup(page, 'Import', document)
  await expect(page.getByRole('status')).toContainText('1 duplicates skipped')
  await chooseBackup(page, 'Import', backupFixture(2, 3, 1_000))
  await expect(page.getByRole('status')).toContainText('1 sessions added')
  await expect(page.getByRole('status')).toContainText(
    '1 conflicts left unchanged',
  )
  await expect(
    page.getByRole('radio', { name: 'System', exact: true }),
  ).toBeChecked()
  await chooseBackup(page, 'Import', '{invalid-json')
  await expect(page.getByRole('alert')).toContainText(
    'Unable to import backup. Try again.',
  )
  await chooseBackup(page, 'Import', document)
  await expect(page.getByRole('status')).toContainText('1 duplicates skipped')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'List', exact: true }).check()
  const list = page.getByRole('list', { name: 'Completed sessions' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('button').last()).toContainText('00:40 workout')
})

test('destructive restore always confirms, Cancel is safe and accepted backup replaces data and unfinished workout', async ({
  page,
}) => {
  await importFixture(page, 1)
  await startWorkout(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page
    .getByRole('checkbox', {
      name: 'Confirm lower-risk destructive actions',
      exact: true,
    })
    .uncheck()
  const original = backupFixture(2)
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm')
    expect(dialog.message()).toContain('discards any unfinished workout')
    await dialog.dismiss()
  })
  await chooseBackup(page, 'Restore backup', original)
  await expect(
    page.getByRole('button', { name: 'Restore backup', exact: true }),
  ).toBeEnabled()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Complete set', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  page.once('dialog', async (dialog) => {
    await dialog.accept()
  })
  await chooseBackup(page, 'Restore backup', original)
  await expect(
    page.getByRole('radio', { name: 'Dark', exact: true }),
  ).toBeChecked()
  await expect(
    page.getByRole('checkbox', {
      name: 'Confirm lower-risk destructive actions',
      exact: true,
    }),
  ).toBeChecked()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'List', exact: true }).check()
  await expect(
    page
      .getByRole('list', { name: 'Completed sessions' })
      .getByRole('listitem'),
  ).toHaveCount(2)
})
