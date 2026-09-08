import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'

test('first and overflowing sets keep the existing desktop workspace bounded', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Desktop Current Session scroll owner')
  await startWorkout(page)
  const session = page.getByRole('complementary', { name: 'Current session' })
  await expect(session).toContainText('No sets yet')
  const originalRegion = await session.elementHandle()
  const surface = page.getByRole('region', { name: 'Ready', exact: true })
  const before = await surface.boundingBox()
  const workspaceBefore = await page.getByRole('main').boundingBox()
  await completeSet(page, 1)
  await expect(session.getByRole('listitem')).toHaveCount(1)
  expect(await originalRegion?.evaluate((node) => node.isConnected)).toBe(true)
  const rest = page.getByRole('region', { name: '01:30', exact: true })
  expect(await rest.boundingBox()).toEqual(before)
  for (let number = 2; number <= 25; number++) await completeSet(page, number)
  await expect(session.getByRole('listitem')).toHaveCount(25)
  expect(await rest.boundingBox()).toEqual(before)
  expect(await page.getByRole('main').boundingBox()).toEqual(workspaceBefore)
  const list = session.getByRole('list')
  expect(
    await list.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(true)
  await list.evaluate((node) => {
    node.scrollTop = node.scrollHeight
  })
  expect(await list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect(await rest.boundingBox()).toEqual(before)
  expect(
    await page
      .getByRole('main')
      .evaluate((node) => node.scrollHeight <= node.clientHeight),
  ).toBe(true)
  await expect(
    page.getByRole('button', { name: 'Complete next set', exact: true }),
  ).toBeInViewport()
  await expectNoHorizontalOverflow(page)
})
