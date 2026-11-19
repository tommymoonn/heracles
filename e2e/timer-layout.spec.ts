import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
  openSetLog,
  returnFromSetLog,
} from './fixtures'

test('idle and active Timer preserve the approved outer frame and stage geometry', async ({
  page,
  isMobile,
}) => {
  const frame = page.locator('[data-timer-frame]')
  const stage = page.locator('[data-timer-stage]')
  const idleFrame = await frame.boundingBox()
  const idleStage = await stage.boundingBox()
  expect(idleFrame).not.toBeNull()
  expect(idleStage).not.toBeNull()
  if (!isMobile) {
    expect(idleFrame?.width).toBe(1144)
    expect(idleStage?.width).toBe(720)
    expect(idleStage?.height).toBe(548)
  }
  await startWorkout(page)
  expect(await frame.boundingBox()).toEqual(idleFrame)
  await expect(stage).toHaveAttribute('data-phase', 'active')
  const rail = page.getByRole('complementary', { name: 'Current session' })
  if (isMobile) {
    await expect(rail).toBeHidden()
    await expect(
      page.getByRole('button', { name: 'Open set log' }),
    ).toBeVisible()
  } else {
    await expect(rail).toBeVisible()
    expect((await rail.boundingBox())?.width).toBe(296)
  }
  await expectNoHorizontalOverflow(page)
})

test('26 completed sets remain rail-owned without moving the Timer stage or primary action', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Persistent set-log rail is desktop-only')
  await startWorkout(page)
  const frame = page.locator('[data-timer-frame]')
  const stage = page.locator('[data-timer-stage]')
  const rail = page.getByRole('complementary', { name: 'Current session' })
  const list = rail.getByRole('list', { name: 'Completed sets, scrollable' })
  const frameBefore = await frame.boundingBox()
  const stageBefore = await stage.boundingBox()
  const primary = page.getByRole('button', {
    name: 'Complete set',
    exact: true,
  })
  const primaryBefore = await primary.boundingBox()
  const railHandle = await rail.elementHandle()

  await completeSet(page, 1)
  expect(await railHandle?.evaluate((node) => node.isConnected)).toBe(true)
  await expect(list.getByRole('listitem')).toHaveCount(1)
  expect(await frame.boundingBox()).toEqual(frameBefore)
  expect(await stage.boundingBox()).toEqual(stageBefore)
  const nextPrimary = page.getByRole('button', {
    name: 'Complete next set',
    exact: true,
  })
  expect(await nextPrimary.boundingBox()).toEqual(primaryBefore)

  for (let index = 2; index <= 26; index += 1) await completeSet(page, index)
  await expect(list.getByRole('listitem')).toHaveCount(26)
  expect(
    await list.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(true)
  await list.evaluate((node) => {
    node.scrollTop = node.scrollHeight
  })
  expect(await list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect(await frame.boundingBox()).toEqual(frameBefore)
  expect(await stage.boundingBox()).toEqual(stageBefore)
  expect(await nextPrimary.boundingBox()).toEqual(primaryBefore)
  await expect(nextPrimary).toBeInViewport()
  await expectNoHorizontalOverflow(page)
})

test('set log switches from desktop rail to a secondary surface at the approved breakpoint', async ({
  page,
  isMobile,
}) => {
  if (isMobile) {
    await startWorkout(page)
    const log = await openSetLog(page, true)
    await expect(log).toContainText('No completed sets yet')
    await returnFromSetLog(page, true)
    await expectNoHorizontalOverflow(page)
    return
  }
  await startWorkout(page)
  const rail = page.getByRole('complementary', { name: 'Current session' })
  await page.setViewportSize({ width: 1100, height: 900 })
  await expect(rail).toBeVisible()
  expect((await rail.boundingBox())?.width).toBe(266)
  await page.setViewportSize({ width: 820, height: 900 })
  await expect(rail).toBeHidden()
  await expect(page.getByRole('button', { name: 'Open set log' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('short mobile viewports scroll instead of clipping the action rows', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Mobile short-viewport adaptation')
  await page.setViewportSize({ width: 390, height: 480 })
  await startWorkout(page)
  const stage = page.locator('[data-timer-stage]')
  await expect(stage).toBeVisible()
  const primary = page.getByRole('button', {
    name: 'Complete set',
    exact: true,
  })
  await primary.scrollIntoViewIfNeeded()
  await expect(primary).toBeInViewport()
  await expectNoHorizontalOverflow(page)
})
