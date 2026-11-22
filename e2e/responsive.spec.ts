import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

const viewportMatrix = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1440, height: 700 },
  { width: 1300, height: 900 },
  { width: 1100, height: 900 },
  { width: 820, height: 900 },
  { width: 820, height: 520 },
  { width: 720, height: 900 },
  { width: 600, height: 900 },
  { width: 600, height: 690 },
  { width: 600, height: 520 },
  { width: 420, height: 900 },
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 360, height: 800 },
  { width: 320, height: 700 },
]

for (const viewport of viewportMatrix) {
  test(`Timer, Records, and Settings remain usable at ${viewport.width}×${viewport.height}`, async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(
      isMobile,
      'The desktop project runs the full responsive viewport matrix',
    )
    test.setTimeout(90_000)

    await page.setViewportSize(viewport)
    await importFixture(page, 2, 3)
    if (viewport.width <= 820 && viewport.height <= 520) {
      await expect(page.getByRole('main')).toHaveCSS('padding-bottom', '96px')
    }
    if (
      viewport.height <= 520 ||
      (viewport.height <= 690 &&
        (viewport.width <= 600 || viewport.width >= 821))
    ) {
      expect(
        await page.evaluate(
          () => document.documentElement.scrollHeight > innerHeight,
        ),
      ).toBe(true)
    }

    const header = page.getByRole('banner')
    const expectedHeaderHeight =
      viewport.width <= 600 ? 54 : viewport.width <= 820 ? 60 : 66
    expect((await header.boundingBox())?.height).toBe(expectedHeaderHeight)
    await expectNoHorizontalOverflow(page)
    await testInfo.attach(`timer-${viewport.width}x${viewport.height}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })

    await startWorkout(page)
    const timerRail = page.getByRole('complementary', {
      name: 'Current session',
      exact: true,
    })
    const openLog = page.getByRole('button', {
      name: 'Open set log',
      exact: true,
    })
    if (viewport.width <= 820) {
      await expect(timerRail).toBeHidden()
      await expect(openLog).toBeVisible()
    } else {
      await expect(timerRail).toBeVisible()
      await expect(openLog).toBeHidden()
    }
    await expectNoHorizontalOverflow(page)

    await completeSet(page, 1)
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Pause workout' }).click()
    await expect(
      page.getByRole('button', { name: 'Resume workout' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Resume workout' }).click()
    await expect(
      page.getByRole('button', { name: 'Pause workout' }),
    ).toBeEnabled()
    await page.getByRole('button', { name: 'Finish workout' }).click()
    await expect(
      page.getByRole('button', { name: 'Save session' }),
    ).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Save session' }).click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved locally.' }),
    ).toContainText('Saved locally.')
    await page.clock.fastForward(1_400)

    await page.getByRole('button', { name: 'Records', exact: true }).click()
    await expect(
      page.getByRole('region', { name: 'Completed sessions' }),
    ).toBeVisible()
    await expectNoHorizontalOverflow(page)

    const selectedDay = await selectFixtureDay(page)
    await expect(selectedDay.getByRole('listitem')).toHaveCount(2)
    await expectNoHorizontalOverflow(page)
    await testInfo.attach(`calendar-${viewport.width}x${viewport.height}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
    await selectedDay.getByRole('button').first().click()
    await expect(
      page.getByRole('heading', { name: 'Saved session', exact: true }),
    ).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Back to Calendar' }).click()
    await expect(page.getByRole('grid')).toBeVisible()

    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expect(
      page.getByRole('radio', { name: 'System', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('switch', { name: 'Rest-end alert', exact: true }),
    ).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await testInfo.attach(`settings-${viewport.width}x${viewport.height}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  })
}

test('coarse-pointer controls meet the approved touch targets in portrait and landscape', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Touch target verification requires a coarse pointer')
  await importFixture(page, 2, 3)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'Calendar', exact: true }).check()

  const previousMonth = page.getByRole('button', { name: 'Previous month' })
  const portraitTarget = await previousMonth.boundingBox()
  expect(portraitTarget?.width).toBeGreaterThanOrEqual(44)
  expect(portraitTarget?.height).toBeGreaterThanOrEqual(44)
  await expectNoHorizontalOverflow(page)

  await page.setViewportSize({ width: 844, height: 390 })
  const settings = page.getByRole('button', { name: 'Settings', exact: true })
  const landscapeTarget = await settings.boundingBox()
  expect(landscapeTarget?.width).toBeGreaterThanOrEqual(44)
  expect(landscapeTarget?.height).toBeGreaterThanOrEqual(44)
  await expectNoHorizontalOverflow(page)
  expect((await page.getByRole('banner').boundingBox())?.height).toBe(66)
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  expect(
    (await page.locator('[data-timer-stage]').boundingBox())?.height ?? 0,
  ).toBeGreaterThanOrEqual(552)
  await startWorkout(page)
  await expect(
    page.getByRole('complementary', {
      name: 'Current session',
      exact: true,
    }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('forced colors preserve key boundaries and non-color activity indicators', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await importFixture(page, 2, 3)

  const timerFrame = page.locator('[data-timer-frame]')
  const frameBorder = await timerFrame.evaluate(
    (element) => getComputedStyle(element).borderTopColor,
  )
  expect(frameBorder).not.toBe('rgba(0, 0, 0, 0)')

  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const selectedDay = await selectFixtureDay(page)
  const selectedDate = page.getByRole('button', {
    name: /Wednesday, January 14, 2026,/,
  })
  await expect(selectedDate).toHaveCSS('border-top-style', 'solid')
  const selectedBorder = await selectedDate.evaluate(
    (element) => getComputedStyle(element).borderTopColor,
  )
  expect(selectedBorder).not.toBe('rgba(0, 0, 0, 0)')
  await expect(selectedDate.locator('[data-activity-marker]')).toHaveCSS(
    'forced-color-adjust',
    'none',
  )
  await expectNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const themeControl = page.getByRole('group', { name: 'Theme' })
  await expect(themeControl).toHaveCSS('border-top-style', 'solid')
  const switchKnob = page
    .getByRole('switch', { name: 'Rest-end alert', exact: true })
    .locator('span')
  await expect(switchKnob).toHaveCSS('forced-color-adjust', 'none')
  await expectNoHorizontalOverflow(page)
  await expect(selectedDay).toHaveCount(0)
})

test('reduced motion and text enlargement keep controls and content reachable', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await importFixture(page, 2, 3)

  const start = page.getByRole('button', { name: 'Start workout', exact: true })
  const transitionDuration = await start.evaluate((element) =>
    getComputedStyle(element)
      .transitionDuration.split(',')
      .map((duration) => {
        const value = Number.parseFloat(duration)
        return duration.trim().endsWith('ms') ? value : value * 1_000
      })
      .reduce((maximum, duration) => Math.max(maximum, duration), 0),
  )
  expect(transitionDuration).toBeLessThanOrEqual(0.01)
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe('auto')

  // Root font scaling stresses rem-based typography and spacing.
  await page.addStyleTag({
    content: 'html { font-size: 200% !important; }',
  })
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  for (const label of ['Export', 'Import', 'Restore']) {
    const button = page.getByRole('button', { name: label, exact: true })
    expect(
      await button.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
      `${label} label fits its button at 200% text size`,
    ).toBe(true)
  }
  await expectNoHorizontalOverflow(page)

  // A 720 CSS-pixel viewport is the reflow width of a 1440px display at 200% page zoom.
  await page.setViewportSize({ width: 720, height: 900 })
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
})
