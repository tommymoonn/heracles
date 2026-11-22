import AxeBuilder from '@axe-core/playwright'
import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

test('theme preferences persist, System tracks device changes, and Repeat dependency is accessible', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const main = page.getByRole('main')
  const documentBounds = () =>
    main.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x: x + scrollX, y: y + scrollY, width, height }
    })
  const footprint = await documentBounds()
  for (const theme of ['Dark', 'Light'] as const) {
    await page.getByRole('radio', { name: theme, exact: true }).check()
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      theme.toLowerCase(),
    )
    expect(await documentBounds()).toEqual(footprint)
    await page.reload()
    await expect(
      page.getByRole('radio', { name: theme, exact: true }),
    ).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      theme.toLowerCase(),
    )
  }
  await page.getByRole('radio', { name: 'System', exact: true }).check()
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const sound = page.getByRole('switch', {
    name: 'Rest-end alert',
    exact: true,
  })
  const repeat = page.getByRole('switch', {
    name: 'Repeat alert',
    exact: true,
  })
  await sound.focus()
  await page.keyboard.press('Space')
  await expect(repeat).toBeDisabled()
  await expect(repeat).toHaveAccessibleDescription(/Turn on Rest-end alert/i)
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await expect(repeat).toBeFocused()
  await page.keyboard.press('Space')
  await expect(repeat).toBeChecked()
  await expectNoHorizontalOverflow(page)
})

test('primary navigation follows the route and restores keyboard focus after Settings', async ({
  page,
}) => {
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  })
  const timer = navigation.getByRole('button', {
    name: 'Timer',
    exact: true,
  })
  const records = navigation.getByRole('button', {
    name: 'Records',
    exact: true,
  })
  const settings = navigation.getByRole('button', {
    name: 'Settings',
    exact: true,
  })

  await expect(timer).toHaveAttribute('aria-current', 'page')
  await timer.focus()
  await page.keyboard.press('Tab')
  await expect(records).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(settings).toBeFocused()

  await records.click()
  await expect(records).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/#\/records$/)

  await settings.click()
  await expect(settings).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/#\/settings$/)
  await records.click()

  await expect(records).toHaveAttribute('aria-current', 'page')
  await expect(records).toBeFocused()
  await expect(page).toHaveURL(/#\/records$/)
})

test('primary surfaces have no automated WCAG A or AA violations in either theme', async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000)
  // Axe schedules browser tasks. This non-timing audit must allow them to run.
  await page.clock.resume()
  await importFixture(page)
  for (const theme of ['Light', 'Dark'] as const) {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('radio', { name: theme, exact: true }).check()
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      theme.toLowerCase(),
    )
    await expect(page.locator('#rest-end-alert-label')).toHaveCSS(
      'color',
      theme === 'Dark' ? 'rgb(240, 240, 234)' : 'rgb(27, 35, 35)',
    )
    const palette = await page.locator('html').evaluate((element) => {
      const styles = getComputedStyle(element)
      return {
        canvas: styles.getPropertyValue('--canvas').trim(),
        text: styles.getPropertyValue('--text').trim(),
      }
    })
    expect(palette).toEqual(
      theme === 'Dark'
        ? { canvas: '#101214', text: '#f0f0ea' }
        : { canvas: '#f3f2ef', text: '#1b2323' },
    )
    async function audit(surface: string) {
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
      await testInfo.attach(`${theme}-${surface}-axe`, {
        body: JSON.stringify(result),
        contentType: 'application/json',
      })
      expect.soft(result.violations, `${theme} ${surface}`).toEqual([])
    }
    await audit('settings')
    await page
      .getByRole('button', { name: 'Restore', exact: true })
      .scrollIntoViewIfNeeded()
    await audit('settings-data')

    await page.getByLabel('Minutes').fill('0')
    await page.getByLabel('Seconds').fill('30')
    await page.getByRole('button', { name: 'Save target' }).click()
    await expect(
      page.getByRole('status').filter({
        hasText: 'Saved. Applies to new rest periods.',
      }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Timer', exact: true }).click()
    await audit('timer-idle')
    await startWorkout(page)
    await audit('timer-active')
    await page.getByRole('button', { name: 'Pause workout' }).click()
    await audit('timer-paused-active')
    await page.getByRole('button', { name: 'Resume workout' }).click()
    await expect(
      page.getByRole('button', { name: 'Complete set', exact: true }),
    ).toBeEnabled()
    await completeSet(page, 1)
    await expect(
      page.getByRole('group', { name: 'Session summary' }),
    ).toContainText('00:30')
    await audit('timer-rest')
    await page.clock.runFor(30_000)
    await expect(page.locator('[data-timer-stage]')).toHaveAttribute(
      'data-phase',
      'overtime',
    )
    await page.clock.runFor(1_000)
    await expect(
      page.getByRole('heading', { name: /^\+\d{2}:\d{2}$/ }),
    ).toBeVisible()
    await audit('timer-overtime')
    await page.getByRole('button', { name: 'Pause workout' }).click()
    await audit('timer-paused-rest')
    await page.getByRole('button', { name: 'Resume workout' }).click()
    await expect(
      page.getByRole('button', { name: 'Pause workout' }),
    ).toBeEnabled()
    await page.getByRole('button', { name: 'Finish workout' }).click()
    await audit('timer-finish')
    await page.getByRole('button', { name: 'Save session' }).click()
    await audit('timer-saved')
    await page.clock.fastForward(1_400)
    await page.getByRole('button', { name: 'Records', exact: true }).click()
    const day = await selectFixtureDay(page)
    await audit('calendar')
    await day.getByRole('button').first().click()
    await audit('saved-session')
    await page.getByRole('button', { name: 'Delete session' }).click()
    await audit('confirmation')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.clock.runFor(20)
    await page.getByRole('button', { name: 'Back to Calendar' }).click()
    await page.getByRole('radio', { name: 'Recent', exact: true }).check()
    await audit('list')
    await page.getByRole('button', { name: 'Timer', exact: true }).click()
  }
})

test('heatmap exposes activity without color and supports keyboard date selection', async ({
  page,
}) => {
  await importFixture(page)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const day = await selectFixtureDay(page)
  const selected = page.getByRole('button', {
    name: /Wednesday, January 14, 2026, 2 sessions, 01:20 workout, activity level 1 of 4/,
  })
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await selected.focus()
  await page.keyboard.press('ArrowLeft')
  // Focus moves after React commits the adjacent month's grid.
  const previous = page.getByRole('button', {
    name: /Tuesday, January 13, 2026, 0 sessions, 00:00 workout, activity level 0 of 4/,
  })
  await expect(previous).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(previous).toHaveAttribute('aria-pressed', 'true')
  await expect(day).toContainText('No saved sessions on this day.')
  expect(
    await previous.evaluate((node) => getComputedStyle(node).outlineStyle),
  ).not.toBe('none')
  await expectNoHorizontalOverflow(page)
})

test('reduced-motion completion keeps outer geometry and returns focus once without stealing navigation', async ({
  page,
}) => {
  await startWorkout(page)
  await completeSet(page, 1)
  const main = page.getByRole('main')
  const before = await main.boundingBox()
  await page
    .getByRole('button', { name: 'Finish workout', exact: true })
    .click()
  const finish = page.locator('[data-timer-stage][data-phase=finishing]')
  const finishBounds = await finish.boundingBox()
  await page.getByRole('button', { name: 'Save session', exact: true }).click()
  const success = page.getByRole('status').filter({
    hasText: 'Saved locally.',
  })
  await expect(success).toContainText('Saved locally.')
  expect(
    await page.locator('[data-timer-stage][data-phase=saved]').boundingBox(),
  ).toEqual(finishBounds)
  expect(await main.boundingBox()).toEqual(before)
  await expect(success.getByRole('button')).toHaveCount(0)
  await page.clock.fastForward(1_400)
  await expect(
    page.getByRole('heading', { name: '00:00', exact: true }),
  ).toBeFocused()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.clock.fastForward(5_000)
  await expect(
    page.getByRole('heading', { name: 'Records', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: '00:00', exact: true }),
  ).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})
