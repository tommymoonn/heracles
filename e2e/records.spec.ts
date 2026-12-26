import { expect, test } from '@playwright/test'
import { backup, chooseFile, openApp, press } from './support'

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
