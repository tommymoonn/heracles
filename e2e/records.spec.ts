import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

test('Calendar and List retain return context and share session row presentation while workout runs', async ({
  page,
  isMobile,
}) => {
  await importFixture(page)
  await startWorkout(page)
  await completeSet(page, 1)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await expect(
    page.getByRole('radio', { name: 'Calendar', exact: true }),
  ).toBeChecked()
  const day = await selectFixtureDay(page, isMobile)
  const row = day.getByRole('button').first()
  const rowName = await row.innerText()
  const metrics = await row.evaluate((node) => {
    const style = getComputedStyle(node)
    return {
      padding: style.padding,
      gap: style.gap,
      font: style.font,
      minHeight: style.minHeight,
    }
  })
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Saved session', exact: true }),
  ).toBeFocused()
  await page
    .getByRole('button', { name: 'Back to Records', exact: true })
    .click()
  await expect(
    page.getByRole('radio', { name: 'Calendar', exact: true }),
  ).toBeChecked()
  await expect(day).toContainText('Wednesday, January 14, 2026')
  await expect(row).toBeFocused()
  await page.getByRole('radio', { name: 'List', exact: true }).check()
  const listRow = page
    .getByRole('list', { name: 'Completed sessions' })
    .getByRole('button')
    .first()
  await expect(listRow).toHaveText(rowName, { useInnerText: true })
  expect(
    await listRow.evaluate((node) => {
      const style = getComputedStyle(node)
      return {
        padding: style.padding,
        gap: style.gap,
        font: style.font,
        minHeight: style.minHeight,
      }
    }),
  ).toEqual(metrics)
  await listRow.click()
  await page
    .getByRole('button', { name: 'Back to Records', exact: true })
    .click()
  await expect(
    page.getByRole('radio', { name: 'List', exact: true }),
  ).toBeChecked()
  await expect(listRow).toBeFocused()
  await page.getByRole('radio', { name: 'Calendar', exact: true }).check()
  await expect(
    page.getByRole('heading', { name: 'Activity', exact: true }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.clock.fastForward(5_000)
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(page.getByText('Rest · Set 1', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('group', { name: 'Session summary' }).getByText('00:05'),
  ).toBeVisible()
})

test('saved-session deletion is keyboard safe and durable under Strict Mode', async ({
  page,
}) => {
  await importFixture(page, 1)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'List', exact: true }).check()
  const row = page
    .getByRole('list', { name: 'Completed sessions' })
    .getByRole('button')
  await row.click()
  const menu = page.getByRole('button', { name: 'More session actions' })
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('menuitem', { name: 'Delete session' }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await page.getByRole('menuitem', { name: 'Delete session' }).click()
  const confirmation = page.getByRole('dialog', {
    name: 'Delete saved session?',
  })
  await expect(page.locator('#saved-session-title')).toBeAttached()
  await expect(
    confirmation.getByRole('button', { name: 'Cancel', exact: true }),
  ).toBeFocused()
  await expect(
    confirmation.getByRole('button', { name: 'Delete session', exact: true }),
  ).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(
    confirmation.getByRole('button', { name: 'Delete session', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    confirmation.getByRole('button', { name: 'Cancel', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(
    confirmation.getByRole('button', { name: 'Delete session', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(
    confirmation.getByRole('button', { name: 'Cancel', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await page.clock.runFor(20)
  await expect(menu).toBeFocused()
  await menu.click()
  await page.getByRole('menuitem', { name: 'Delete session' }).click()
  await page
    .getByRole('button', { name: 'Delete session', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Records', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('No completed sessions yet.', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await page.getByRole('radio', { name: 'List', exact: true }).check()
  await expect(
    page.getByText('No completed sessions yet.', { exact: true }),
  ).toBeVisible()
})
