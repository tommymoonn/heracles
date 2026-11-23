import { test, expect, expectNoHorizontalOverflow } from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

// Long histories should use their intended scroll containers without moving
// the document when only the selected-day list is scrolled.
test('long history scrolls inside the selected-day list and through saved records', async ({
  page,
  isMobile,
}) => {
  await importFixture(page, 28, 30)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const day = await selectFixtureDay(page)
  const list = day.getByRole('list', { name: 'Saved sessions on selected day' })
  await expect(list.getByRole('listitem')).toHaveCount(28)

  const originalPageScroll = await page.evaluate(() => window.scrollY)
  const listScroll = await list.evaluate((node) => {
    node.scrollTop = node.scrollHeight
    return node.scrollTop
  })
  expect(listScroll).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(originalPageScroll)
  await expectNoHorizontalOverflow(page)

  await list.getByRole('button').last().click()
  await expect(
    page.getByRole('heading', { name: 'Saved session' }),
  ).toBeVisible()
  const savedSets = page
    .getByRole('list', { name: 'Saved set timings' })
    .getByRole('listitem')
  await expect(savedSets).toHaveCount(30)
  await savedSets.last().scrollIntoViewIfNeeded()
  await expect(savedSets.last()).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  if (isMobile) {
    await expect(
      page.getByRole('navigation', { name: 'Primary navigation' }),
    ).toBeInViewport()
  }
  await expectNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Back to Calendar' }).click()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  const recent = page.getByRole('region', { name: 'Completed sessions' })
  await expect(recent.getByRole('listitem')).toHaveCount(28)
  await recent.getByRole('listitem').last().scrollIntoViewIfNeeded()
  await expect(recent.getByRole('listitem').last()).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await expectNoHorizontalOverflow(page)
})
