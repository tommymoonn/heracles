import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

test('Recent and Calendar retain origin, selected day, focus, and real session identity', async ({
  page,
}) => {
  await importFixture(page)
  await startWorkout(page)
  await completeSet(page, 1)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await expect(
    page.getByRole('radio', { name: 'Recent', exact: true }),
  ).toBeChecked()
  const day = await selectFixtureDay(page)
  const row = day.getByRole('button').first()
  const accessibleName = await row.getAttribute('aria-label')
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('heading', { name: 'Saved session', exact: true }),
  ).toBeFocused()
  await page
    .getByRole('button', { name: 'Back to Calendar', exact: true })
    .click()
  await expect(
    page.getByRole('radio', { name: 'Calendar', exact: true }),
  ).toBeChecked()
  await expect(day).toContainText('Wednesday, January 14')
  await expect(row).toBeFocused()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  const list = page.getByRole('region', { name: 'Completed sessions' })
  const listRow = list.getByRole('button').first()
  expect(accessibleName).not.toBeNull()
  await expect(listRow).toHaveAttribute('aria-label', accessibleName ?? '')
  // The whole row is the target, not only its text.
  const listWidth = await list
    .getByRole('list')
    .first()
    .evaluate((el) => el.clientWidth)
  expect(
    await listRow.evaluate((el) => el.getBoundingClientRect().width),
  ).toBeGreaterThanOrEqual(listWidth)
  await listRow.click()
  await page
    .getByRole('button', { name: 'Back to Records', exact: true })
    .click()
  await expect(
    page.getByRole('radio', { name: 'Recent', exact: true }),
  ).toBeChecked()
  await expect(listRow).toBeFocused()
  await page.getByRole('radio', { name: 'Calendar', exact: true }).check()
  await expect(page.getByRole('grid', { name: /January 2026/ })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.clock.fastForward(5_000)
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(page.getByRole('img', { name: '1 set done' })).toBeVisible()
  await expect(page.getByText('0:05 total', { exact: true })).toBeVisible()
})

test('saved-session deletion is keyboard safe and durable under Strict Mode', async ({
  page,
}) => {
  await importFixture(page, 1)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const list = page.getByRole('region', { name: 'Completed sessions' })
  await list.getByRole('button').click()
  const deleteAction = page.getByRole('button', {
    name: 'Delete session',
    exact: true,
  })
  await deleteAction.focus()
  await page.keyboard.press('Enter')
  const confirmation = page.getByRole('dialog', {
    name: 'Delete saved session?',
  })
  await expect(confirmation).toBeVisible()
  await expect(page.getByText('Saved session', { exact: true })).toBeAttached()
  const cancel = confirmation.getByRole('button', {
    name: 'Cancel',
    exact: true,
  })
  const confirm = confirmation.getByRole('button', {
    name: 'Delete session',
    exact: true,
  })
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(confirm).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(confirm).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(deleteAction).toBeFocused()
  await deleteAction.click()
  await confirmation
    .getByRole('button', { name: 'Delete session', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Records', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('No sessions yet.', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByText('No sessions yet.', { exact: true }),
  ).toBeVisible()
})
