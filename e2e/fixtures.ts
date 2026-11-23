import { test as base, expect, type Page } from '@playwright/test'

export const test = base.extend({
  page: async ({ page }, runTest, testInfo) => {
    const errors: string[] = []
    const diagnostics: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        diagnostics.push(`${message.type()}: ${message.text()}`)
      }
    })
    await page.clock.install({ time: new Date('2026-01-15T10:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-15T10:00:01Z'))
    await page.goto('/#/timer')
    await expect(
      page.getByRole('button', { name: 'Start workout', exact: true }),
    ).toBeVisible()
    try {
      await runTest(page)
      expect(errors, 'uncaught browser exceptions').toEqual([])
    } finally {
      if (diagnostics.length > 0) {
        await testInfo.attach('browser-diagnostics', {
          body: diagnostics.join('\n'),
          contentType: 'text/plain',
        })
      }
    }
  },
})
export { expect }

export async function startWorkout(page: Page) {
  await page.getByRole('button', { name: 'Start workout', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Complete set', exact: true }),
  ).toBeEnabled()
}

export async function completeSet(page: Page, number: number) {
  await page
    .getByRole('button', {
      name: number === 1 ? 'Complete set' : 'Complete next set',
      exact: true,
    })
    .click()
  await expect(
    page.getByText(`Rest · Set ${number}`, { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Complete next set', exact: true }),
  ).toBeEnabled()
}

export async function openSetLog(page: Page, mobile: boolean) {
  if (mobile) {
    await page
      .getByRole('button', { name: 'Open set log', exact: true })
      .click()
    return page.getByRole('dialog', { name: 'Set log', exact: true })
  }
  return page.getByRole('complementary', {
    name: 'Current session',
    exact: true,
  })
}

export async function returnFromSetLog(page: Page, mobile: boolean) {
  if (mobile)
    await page.getByRole('button', { name: 'Close', exact: true }).click()
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')
    if (!main) throw new Error('Main content landmark is missing')
    return {
      page:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
      main: main.scrollWidth > main.clientWidth + 1,
    }
  })
  expect(overflow).toEqual({ page: false, main: false })
}
