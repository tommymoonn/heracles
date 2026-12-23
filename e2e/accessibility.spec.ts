import AxeBuilder from '@axe-core/playwright'
import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

test('theme toggle persists independently of device changes and Repeat dependency is accessible', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  for (const theme of ['dark', 'light'] as const) {
    await page.getByRole('button', { name: `Switch to ${theme} theme` }).click()
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(page.locator('#heracles-favicon')).toHaveAttribute(
        'href',
        `./favicon-${theme}.svg`,
      )
      await expect(
        page.locator(`[data-lucide="${theme === 'dark' ? 'sun' : 'moon'}"]`),
      ).toBeVisible()
    }
  }
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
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
  const theme = navigation.getByRole('button', {
    name: /^Switch to (light|dark) theme$/,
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
  await expect(theme).toBeFocused()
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

// Audit stable, representative UI states. Timer transitions, alert timing,
// saving, and restoration have their own behavioral tests; coupling every
// transition to Axe made this audit slow and sensitive to the clock.
for (const theme of ['Light', 'Dark'] as const) {
  test(`primary surfaces meet WCAG A and AA checks in ${theme} theme`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000)
    // Axe uses browser scheduling; the fixed workout clock is not required
    // for these static accessibility snapshots.
    await page.clock.resume()
    await importFixture(page, 1, 2)

    async function audit(surface: string) {
      // Surfaces fade in (dialogs, menus). Measure contrast on the settled
      // state, not mid-entrance at partial opacity.
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .map((animation) => animation.finished.catch(() => undefined)),
        ),
      )
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
      if (result.violations.length > 0) {
        await testInfo.attach(`${theme}-${surface}-axe`, {
          body: JSON.stringify(result),
          contentType: 'application/json',
        })
      }
      // Keep CI output readable; full node-level evidence is attached above.
      expect
        .soft(
          result.violations.map(({ id, nodes }) => ({
            rule: id,
            affectedElements: nodes.length,
          })),
          `${theme} ${surface}`,
        )
        .toEqual([])
    }

    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    if (theme === 'Dark')
      await page.getByRole('button', { name: 'Switch to dark theme' }).click()
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      theme.toLowerCase(),
    )
    await audit('settings')

    await page.getByRole('button', { name: 'Timer', exact: true }).click()
    await audit('timer-idle')
    await startWorkout(page)
    await completeSet(page, 1)
    // Keep the timer from updating the DOM while Axe inspects this state.
    await page.getByRole('button', { name: 'Pause workout' }).click()
    await expect(
      page.getByRole('region', { name: 'Workout timer' }).getByText('Paused'),
    ).toBeVisible()
    await audit('timer-paused-rest')
    await page.getByRole('button', { name: 'Finish workout' }).click()
    await page.getByRole('button', { name: 'Save workout' }).click()
    await expect(
      page.getByRole('heading', { name: '1 set done' }),
    ).toBeFocused()
    await audit('timer-saved')

    await page.getByRole('button', { name: 'Records', exact: true }).click()
    const day = await selectFixtureDay(page)
    await audit('calendar')
    await day.getByRole('button').first().click()
    await audit('saved-session')
    await page.getByRole('button', { name: 'Delete session' }).click()
    await audit('delete-confirmation')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.getByRole('button', { name: 'Back to Calendar' }).click()
    await page.getByRole('radio', { name: 'Recent', exact: true }).check()
    await audit('list')
  })
}

test('heatmap exposes activity without color and supports keyboard date selection', async ({
  page,
}) => {
  await importFixture(page)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const day = await selectFixtureDay(page)
  const selected = page.getByRole('button', {
    name: /Wednesday, January 14, 2026, 2 sessions, 1:20 workout, activity level 1 of 4/,
  })
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await selected.focus()
  await page.keyboard.press('ArrowLeft')
  // Focus moves after React commits the adjacent month's grid.
  const previous = page.getByRole('button', {
    name: /Tuesday, January 13, 2026, 0 sessions, 0:00 workout, activity level 0 of 4/,
  })
  await expect(previous).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(previous).toHaveAttribute('aria-pressed', 'true')
  await expect(day).toContainText('No saved sessions on this day.')
  const focusOutline = await previous.evaluate((node) => {
    const style = getComputedStyle(node)
    return {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
    }
  })
  expect(focusOutline.style).not.toBe('none')
  expect(focusOutline.width).toBeGreaterThan(0)
  await expectNoHorizontalOverflow(page)
})

test('completion restores focus without stealing subsequent navigation', async ({
  page,
}) => {
  await startWorkout(page)
  await completeSet(page, 1)
  await page
    .getByRole('button', { name: 'Finish workout', exact: true })
    .click()
  await expect(
    page.locator('[data-timer-stage][data-phase=finishing]'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Save workout', exact: true }).click()
  const success = page.getByRole('status').filter({
    hasText: 'Session saved to Records.',
  })
  await expect(success).toContainText('Session saved to Records.')
  await expect(
    page.locator('[data-timer-stage][data-phase=saved]'),
  ).toBeVisible()
  await expect(success.getByRole('button')).toHaveCount(0)
  await expect(
    page.getByRole('heading', { name: '1 set done', exact: true }),
  ).toBeFocused()
  // The saved screen has no timer of its own: it waits for an answer.
  await page.clock.fastForward(60_000)
  await page.getByRole('button', { name: 'New workout', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '1:30', exact: true }),
  ).toBeFocused()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.clock.fastForward(5_000)
  await expect(
    page.getByRole('heading', { name: 'Records', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: '1:30', exact: true }),
  ).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})
