import { expect, test } from '@playwright/test'
import { openApp, press } from './support'

test('the theme follows the system until the user picks one', async ({
  page,
}) => {
  const switchTo = (theme: string) =>
    page.getByRole('button', { name: `Switch to ${theme} theme` })
  await openApp(page)
  await expect(switchTo('dark')).toBeVisible()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(switchTo('light')).toBeVisible()
  await page.reload()
  await expect(switchTo('light')).toBeVisible()

  await press(page, 'Switch to light theme')
  await page.reload()
  await expect(switchTo('dark')).toBeVisible()
})
