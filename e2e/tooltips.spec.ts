import type { Page } from '@playwright/test'

import { test, expect, startWorkout, completeSet, openSetLog } from './fixtures'
import { importFixture } from './support/backupFixture'

// The fixture pauses the page clock, so every delay below runs only when the
// test advances it: timings are exact rather than racing real time.
const OPEN_DELAY_MS = 500

function tooltip(page: Page) {
  // Open only: a closing popup lingers until its exit timer runs.
  return page.locator('[data-slot="tooltip-content"][data-open]')
}

async function openCalendar(page: Page) {
  // The calendar needs saved sessions to render.
  await importFixture(page)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'Calendar', exact: true }).check()
}

test('the first tooltip waits, then neighbours share one popup @desktop-only', async ({
  page,
}) => {
  const theme = page.getByRole('button', { name: 'Switch to dark theme' })
  const settings = page.getByRole('button', { name: 'Settings', exact: true })

  await theme.hover()
  await page.clock.runFor(OPEN_DELAY_MS - 1)
  await expect(tooltip(page)).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(tooltip(page)).toHaveText('Switch to dark theme')

  // Same group: the open popup moves to the next trigger at once.
  await settings.hover()
  await expect(tooltip(page)).toHaveText('Settings')
  await expect(tooltip(page)).toHaveCount(1)
})

test('another tooltip opens instantly within the grace period, and waits after it @desktop-only', async ({
  page,
}) => {
  await openCalendar(page)
  const previous = page.getByRole('button', { name: 'Previous month' })
  const today = page.getByRole('button', { name: /Thursday, January 15, 2026/ })

  await previous.hover()
  await page.clock.runFor(OPEN_DELAY_MS)
  await expect(tooltip(page)).toHaveText('Previous month')

  // A different tooltip (the day grid): no delay and no entrance animation.
  await today.hover()
  await expect(tooltip(page)).toHaveText('Thu, Jan 15 · No sessions')
  await expect(tooltip(page)).toHaveAttribute('data-instant', 'delay')

  // Once the grace period has passed, the next one waits again.
  await page.mouse.move(10, 600)
  await page.clock.runFor(1_000)
  await expect(tooltip(page)).toHaveCount(0)
  await previous.hover()
  await page.clock.runFor(OPEN_DELAY_MS - 1)
  await expect(tooltip(page)).toHaveCount(0)
  await page.clock.runFor(1)
  await expect(tooltip(page)).toHaveText('Previous month')
  await expect(tooltip(page)).not.toHaveAttribute('data-instant', 'delay')
})

test('keyboard focus shows a tooltip at once, without animation @desktop-only', async ({
  page,
}) => {
  await openCalendar(page)
  await page.getByRole('button', { name: 'Previous month' }).focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(tooltip(page)).toHaveText('Previous month')
  await expect(tooltip(page)).toHaveAttribute('data-instant', 'focus')
})

test('pressing a control dismisses its tooltip @desktop-only', async ({
  page,
}) => {
  const theme = page.getByRole('button', { name: 'Switch to dark theme' })
  await theme.hover()
  await page.clock.runFor(OPEN_DELAY_MS)
  await expect(tooltip(page)).toBeVisible()
  await theme.click()
  // Base UI unmounts after the exit transition, timed on the paused clock.
  await page.clock.runFor(200)
  await expect(tooltip(page)).toHaveCount(0)
})

test('tooltips inside a modal dialog render in the dialog @desktop-only', async ({
  page,
}) => {
  await startWorkout(page)
  await completeSet(page, 1)
  const log = await openSetLog(page)
  const close = log.getByRole('button', { name: 'Close dialog' })
  await close.hover()
  await page.clock.runFor(OPEN_DELAY_MS)
  // Inside the top-layer dialog, not behind it on <body>.
  const dialogTooltip = log.locator('[data-slot="tooltip-content"]')
  await expect(dialogTooltip).toHaveText('Close dialogEsc')
  await expect(dialogTooltip).toBeVisible()
})

test('touch never opens a tooltip @mobile-only', async ({ page }) => {
  await openCalendar(page)
  await page.getByRole('button', { name: 'Previous month' }).tap()
  await page.clock.runFor(OPEN_DELAY_MS * 2)
  await expect(tooltip(page)).toHaveCount(0)
})
