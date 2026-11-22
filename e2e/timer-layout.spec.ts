import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
  openSetLog,
  returnFromSetLog,
} from './fixtures'

test('idle and active Timer use the full-width stage with the set log underneath', async ({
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
    expect(idleStage?.width).toBeGreaterThan(1100)
    expect(idleStage?.height).toBe(548)
  }

  await startWorkout(page)
  expect(await frame.boundingBox()).toEqual(idleFrame)
  await expect(stage).toHaveAttribute('data-phase', 'active')

  const setLog = page.getByRole('complementary', { name: 'Current session' })
  if (isMobile) {
    await expect(setLog).toBeHidden()
    await expect(
      page.getByRole('button', { name: 'Open set log' }),
    ).toBeVisible()
  } else {
    await expect(setLog).toBeVisible()
    const frameBounds = await frame.boundingBox()
    const logBounds = await setLog.boundingBox()
    expect(logBounds?.width).toBe(frameBounds?.width)
    expect(logBounds?.y).toBeGreaterThanOrEqual(
      (frameBounds?.y ?? 0) + (frameBounds?.height ?? 0) + 12,
    )
    expect(logBounds?.height).toBeLessThanOrEqual(320)
  }
  await expectNoHorizontalOverflow(page)
})

test('large set logs scroll inside their own bounded card without moving the Timer', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Persistent set-log card is desktop-only')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('radio', { name: 'Dark', exact: true }).check()
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await startWorkout(page)

  const frame = page.locator('[data-timer-frame]')
  const stage = page.locator('[data-timer-stage]')
  const setLog = page.getByRole('complementary', { name: 'Current session' })
  const list = setLog.getByRole('list', { name: 'Completed sets, scrollable' })
  const frameBefore = await frame.boundingBox()
  const stageBefore = await stage.boundingBox()
  const primary = page.getByRole('button', {
    name: 'Complete set',
    exact: true,
  })
  const primaryBefore = await primary.boundingBox()
  const setLogHandle = await setLog.elementHandle()

  await completeSet(page, 1)
  expect(await setLogHandle?.evaluate((node) => node.isConnected)).toBe(true)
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
  expect((await setLog.boundingBox())?.height).toBeLessThanOrEqual(320)
  await list.evaluate((node) => {
    node.scrollTop = node.scrollHeight
  })
  expect(await list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect(await frame.boundingBox()).toEqual(frameBefore)
  expect(await stage.boundingBox()).toEqual(stageBefore)
  expect(await nextPrimary.boundingBox()).toEqual(primaryBefore)

  const canvasColors = await page.evaluate(() => {
    const shell = document.querySelector('main')?.parentElement
    return {
      html: getComputedStyle(document.documentElement).backgroundColor,
      body: getComputedStyle(document.body).backgroundColor,
      shell: shell ? getComputedStyle(shell).backgroundColor : null,
    }
  })
  expect(canvasColors.body).toBe(canvasColors.shell)
  expect(canvasColors.html).toBe(canvasColors.shell)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(
    await page.evaluate(() => ({
      html: getComputedStyle(document.documentElement).backgroundColor,
      body: getComputedStyle(document.body).backgroundColor,
      shell: getComputedStyle(
        document.querySelector('main')?.parentElement ?? document.body,
      ).backgroundColor,
    })),
  ).toEqual(canvasColors)
  expect(await frame.boundingBox()).toEqual(frameBefore)
  expect(await stage.boundingBox()).toEqual(stageBefore)
  expect(await nextPrimary.boundingBox()).toEqual(primaryBefore)
  await expect(nextPrimary).toBeInViewport()
  await expectNoHorizontalOverflow(page)
})

test('Timer document scroll ends at the set log, not in empty page space', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Persistent set-log card is desktop-only')
  await startWorkout(page)
  await completeSet(page, 1)
  for (let index = 2; index <= 14; index += 1) {
    await completeSet(page, index)
  }

  const setLog = page.getByRole('complementary', { name: 'Current session' })
  const list = setLog.getByRole('list', { name: 'Completed sets, scrollable' })
  expect(
    await list.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(true)

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1579, height: 959 },
    { width: 1440, height: 700 },
  ]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready)

    const geometry = await page.evaluate(() => {
      const main = document.querySelector('main')
      const log = document.querySelector('[data-timer-set-log]')
      if (!main || !log) throw new Error('Timer layout is missing')
      const contentBottom = log.getBoundingClientRect().bottom + window.scrollY
      const bottomPadding = Number.parseFloat(
        getComputedStyle(main).paddingBottom,
      )
      return {
        documentHeight: document.documentElement.scrollHeight,
        expectedHeight: Math.max(
          window.innerHeight,
          contentBottom + bottomPadding,
        ),
      }
    })
    expect(
      geometry.documentHeight - geometry.expectedHeight,
      `${viewport.width}x${viewport.height} blank scrollable area`,
    ).toBeLessThanOrEqual(2)

    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    )
    const bottomScroll = await page.evaluate(() => window.scrollY)
    expect(bottomScroll).toBeLessThanOrEqual(
      Math.max(0, geometry.expectedHeight - viewport.height) + 2,
    )
    await page.evaluate(() => window.scrollTo(0, 0))
  }
})

test('set log switches to the mobile secondary surface at the approved breakpoint', async ({
  page,
  isMobile,
}) => {
  if (isMobile) {
    await startWorkout(page)
    const log = await openSetLog(page, true)
    await expect(log).toContainText('No sets yet')
    await returnFromSetLog(page, true)
    await expectNoHorizontalOverflow(page)
    return
  }

  await startWorkout(page)
  const setLog = page.getByRole('complementary', { name: 'Current session' })
  await page.setViewportSize({ width: 1100, height: 900 })
  await expect(setLog).toBeVisible()
  expect((await setLog.boundingBox())?.width).toBe(
    (await page.locator('[data-timer-frame]').boundingBox())?.width,
  )

  await page.setViewportSize({ width: 820, height: 900 })
  await expect(setLog).toBeHidden()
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
