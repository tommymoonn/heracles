import { test, expect } from '@playwright/test'

import {
  startWorkout,
  completeSet,
  openSetLog,
  returnFromSetLog,
  expectNoHorizontalOverflow,
} from '../fixtures'

test('Pages artifact supports navigation, live correction, and saved records', async ({
  page,
  isMobile,
}) => {
  const diagnostics: string[] = []
  const assets: string[] = []
  page.on('pageerror', (error) => diagnostics.push(error.message))
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) {
      diagnostics.push(`${message.type()}: ${message.text()}`)
    }
  })
  page.on('requestfailed', (request) => diagnostics.push(request.url()))
  page.on('response', (response) => {
    if (response.status() >= 400) diagnostics.push(response.url())
    if (
      ['script', 'stylesheet', 'font'].includes(
        response.request().resourceType(),
      )
    ) {
      assets.push(new URL(response.url()).pathname)
    }
  })
  await page.clock.install({ time: new Date('2026-01-15T10:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-15T10:00:01Z'))
  await page.goto('./#/timer')
  await startWorkout(page)
  await completeSet(page, 1)
  await page.clock.fastForward(5_000)
  await completeSet(page, 2)
  const log = await openSetLog(page, isMobile)
  await log
    .getByRole('button', { name: 'Undo Set 2 completion', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Undo completion', exact: true })
    .click()
  // Assert the corrected log before leaving it. No reload or route workaround.
  await expect(log.getByRole('listitem')).toHaveCount(1)
  await returnFromSetLog(page, isMobile)
  await expect(
    page.getByRole('heading', { name: '01:25', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await expect(page).toHaveURL(/\/heracles\/#\/records$/)
  await expect(
    page.getByRole('radio', { name: 'Calendar', exact: true }),
  ).toBeChecked()
  await expect(
    page.getByRole('heading', { name: 'Activity', exact: true }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  const indicator = page.getByRole('button', { name: /return to Timer/ })
  if (!isMobile) {
    await expect(indicator).toHaveAccessibleName(
      'Workout active · 00:05, return to Timer',
    )
  }
  await page.clock.fastForward(5_000)
  if (!isMobile) {
    await expect(indicator).toHaveAccessibleName(
      'Workout active · 00:10, return to Timer',
    )
    await indicator.click()
  } else {
    await page.getByRole('button', { name: 'Timer', exact: true }).click()
  }
  await expect(
    page
      .getByRole('group', { name: 'Session summary' })
      .getByText('00:10', { exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Finish workout', exact: true })
    .click()
  await page.getByRole('button', { name: 'Save session', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('saved')
  await page.clock.fastForward(1_400)
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  if (isMobile) {
    await page.getByLabel('Select calendar date').fill('2026-01-15')
  } else {
    await page
      .getByRole('button', { name: /Thursday, January 15, 2026,/ })
      .click()
  }
  const selectedDay = page.getByRole('region', {
    name: 'Selected day',
    exact: true,
  })
  await expect(selectedDay.getByRole('listitem')).toHaveCount(1)
  await selectedDay.getByRole('button').click()
  await expect(
    page.getByRole('heading', { name: 'Saved session', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Back to Records', exact: true })
    .click()
  await expect(
    page.getByRole('radio', { name: 'Calendar', exact: true }),
  ).toBeChecked()
  await page.getByRole('radio', { name: 'List', exact: true }).check()
  const sessions = page.getByRole('list', { name: 'Completed sessions' })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await sessions.getByRole('button').click()
  await expect(
    page.getByRole('heading', { name: 'Saved session', exact: true }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page
    .getByRole('button', { name: 'Back to Records', exact: true })
    .click()
  await expect(
    page.getByRole('radio', { name: 'List', exact: true }),
  ).toBeChecked()
  await page.reload()
  await expect(
    page.getByRole('radio', { name: 'List', exact: true }),
  ).toBeChecked()
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page).toHaveURL(/\/heracles\/#\/settings$/)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Settings', exact: true }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  expect(assets.length).toBeGreaterThan(0)
  expect(assets.every((path) => path.startsWith('/heracles/assets/'))).toBe(
    true,
  )
  expect(diagnostics).toEqual([])
})
