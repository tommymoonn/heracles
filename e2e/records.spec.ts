import { expect, test } from '@playwright/test'
import {
  backup,
  backupDurations,
  chooseFile,
  expectSessions,
  openApp,
  press,
  seed,
  storedData,
} from './support'

test('closing a session returns to where it was opened, even after a refresh', async ({
  page,
}) => {
  await openApp(page)
  await press(page, 'Settings')
  await chooseFile(page, 'Import', backup)
  await press(page, 'Records')
  await page.getByRole('radio', { name: 'Calendar' }).check()
  await page.getByRole('button', { name: /January 15, 2026/ }).click()
  const session = page
    .getByRole('region', { name: 'Selected day' })
    .getByRole('button')
  await session.click()
  await expect(
    page.getByRole('heading', { name: 'Saved session' }),
  ).toBeFocused()

  await press(page, 'Settings')
  await page.goBack()
  await expect(
    page.getByRole('heading', { name: 'Saved session' }),
  ).toBeVisible()

  await page.reload()
  await press(page, 'Back to Calendar')
  await expect(session).toHaveAccessibleName(/4:18/)
  await expect(session).toBeFocused()
})

test('a session that cannot be read does not take the others with it', async ({
  page,
}) => {
  const data = structuredClone(storedData)
  data.database.stores['completed-sessions']?.push(['broken', { id: 'broken' }])
  await seed(page, data)
  await openApp(page)
  await expectSessions(page, backupDurations)

  // Nor does it keep new ones from being added.
  const { sessions, ...rest } = JSON.parse(backup)
  const added = structuredClone(sessions[0])
  added.session.id = 'added'
  await press(page, 'Settings')
  await chooseFile(
    page,
    'Import',
    JSON.stringify({ ...rest, sessions: [added] }),
  )
  await press(page, 'Records')
  await expect(
    page
      .getByRole('region', { name: 'Completed sessions' })
      .getByRole('listitem'),
  ).toHaveCount(backupDurations.length + 1)
})
