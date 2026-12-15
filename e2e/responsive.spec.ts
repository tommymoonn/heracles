import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

// Each boundary gets a focused Timer check. Repeating import, Calendar, and
// Settings workflows at every width made failures slower and harder to locate.
const timerViewports = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 690 }, // constrained desktop height
  { width: 1101, height: 900 },
  { width: 1100, height: 900 },
  { width: 821, height: 900 },
  { width: 820, height: 520 },
  { width: 601, height: 900 },
  { width: 600, height: 690 },
  { width: 421, height: 900 },
  { width: 420, height: 900 },
  { width: 361, height: 800 },
  { width: 360, height: 800 },
  { width: 320, height: 700 },
]

for (const viewport of timerViewports) {
  test(
    `Timer controls remain usable at ${viewport.width}×${viewport.height}`,
    { tag: '@desktop-only' },
    async ({ page }) => {
      await page.setViewportSize(viewport)
      await startWorkout(page)
      await completeSet(page, 1)

      const log = page.getByRole('complementary', { name: 'Current session' })
      const openLog = page.getByRole('button', { name: 'Open set log' })
      if (viewport.width <= 820) {
        await expect(log).toBeHidden()
        await openLog.click()
        const dialog = page.getByRole('dialog', { name: 'Set log' })
        await expect(
          dialog.getByRole('listitem', { name: 'Set 1' }),
        ).toBeVisible()
        await dialog.getByRole('button', { name: 'Close', exact: true }).click()
      } else {
        await expect(log.getByRole('listitem', { name: 'Set 1' })).toBeVisible()
        await expect(openLog).toBeHidden()
      }
      await expectNoHorizontalOverflow(page)
    },
  )
}

// Verify the secondary routes at representative layouts instead of invoking
// the same navigation, import, and Calendar workflow at every breakpoint.
for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 820, height: 520 },
  { width: 320, height: 700 },
]) {
  test(
    `Records and Settings remain usable at ${viewport.width}×${viewport.height}`,
    { tag: '@desktop-only' },
    async ({ page }) => {
      await page.setViewportSize(viewport)
      await importFixture(page, 2, 3)
      await page.getByRole('button', { name: 'Records', exact: true }).click()
      await expect(
        page.getByRole('region', { name: 'Completed sessions' }),
      ).toBeVisible()
      const day = await selectFixtureDay(page)
      await expect(day.getByRole('listitem')).toHaveCount(2)
      await expectNoHorizontalOverflow(page)

      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      await expect(
        page.getByRole('heading', { name: 'Settings' }),
      ).toBeVisible()
      await expect(
        page.getByRole('switch', { name: 'Rest-end alert' }),
      ).toBeVisible()
      await expectNoHorizontalOverflow(page)
    },
  )
}

test(
  'coarse-pointer controls stay usable in portrait and landscape',
  { tag: '@mobile-only' },
  async ({ page }) => {
    await importFixture(page, 2, 3)
    await page.getByRole('button', { name: 'Records', exact: true }).click()
    await page.getByRole('radio', { name: 'Calendar', exact: true }).check()

    const previousMonth = page.getByRole('button', { name: 'Previous month' })
    const portrait = await previousMonth.boundingBox()
    expect(portrait?.width).toBeGreaterThanOrEqual(44)
    expect(portrait?.height).toBeGreaterThanOrEqual(44)
    await previousMonth.click()
    await expectNoHorizontalOverflow(page)

    await page.setViewportSize({ width: 844, height: 390 })
    const settings = page.getByRole('button', { name: 'Settings', exact: true })
    const landscape = await settings.boundingBox()
    expect(landscape?.width).toBeGreaterThanOrEqual(44)
    expect(landscape?.height).toBeGreaterThanOrEqual(44)
    await settings.click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  },
)

test('forced colors preserve non-color activity indicators and usable controls', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await importFixture(page, 2, 3)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await selectFixtureDay(page)
  const selectedDate = page.getByRole('button', {
    name: /Wednesday, January 14, 2026,/,
  })
  await expect(selectedDate).toHaveAttribute('aria-pressed', 'true')
  await expect(selectedDate.locator('[data-activity-marker]')).toHaveCSS(
    'forced-color-adjust',
    'none',
  )
  await selectedDate.focus()
  await expect(selectedDate).toBeFocused()
  await expectNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const sound = page.getByRole('switch', {
    name: 'Rest-end alert',
    exact: true,
  })
  await expect(sound.locator('span')).toHaveCSS('forced-color-adjust', 'none')
  await sound.click()
  await expect(sound).toHaveAttribute('aria-checked', 'false')
  await expectNoHorizontalOverflow(page)
})

test('reduced motion and text enlargement keep controls reachable', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await importFixture(page, 2, 3)
  const start = page.getByRole('button', { name: 'Start workout', exact: true })
  // Reduced motion removes movement (press scale, slides) but keeps colour
  // and opacity fades, which aid comprehension.
  const motionTokens = await start.evaluate((element) => {
    const style = getComputedStyle(element)
    return Object.fromEntries(
      ['--press-scale', '--pop-scale', '--dialog-scale', '--sheet-offset'].map(
        (token) => [token, style.getPropertyValue(token).trim()],
      ),
    )
  })
  expect(motionTokens).toEqual({
    '--press-scale': '1',
    '--pop-scale': '1',
    '--dialog-scale': '1',
    '--sheet-offset': '0',
  })
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' })
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  for (const label of ['Export', 'Import', 'Restore']) {
    const button = page.getByRole('button', { name: label, exact: true })
    await button.scrollIntoViewIfNeeded()
    await expect(button).toBeInViewport()
    expect(
      await button.evaluate((node) => node.scrollWidth <= node.clientWidth),
      `${label} button text must fit at 200% size`,
    ).toBe(true)
  }
  await expectNoHorizontalOverflow(page)
  await page.setViewportSize({ width: 720, height: 900 })
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
})
