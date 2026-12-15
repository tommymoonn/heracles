import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
  openSetLog,
  returnFromSetLog,
} from './fixtures'

test('active Timer keeps the stage and set log reachable without horizontal overflow', async ({
  page,
  isMobile,
}) => {
  const frame = page.locator('[data-timer-frame]')
  const stage = page.locator('[data-timer-stage]')
  await expect(frame).toBeVisible()
  await expect(stage).toHaveAttribute('data-phase', 'idle')
  await startWorkout(page)
  await expect(stage).toHaveAttribute('data-phase', 'active')

  const log = page.getByRole('complementary', { name: 'Current session' })
  if (isMobile) {
    await expect(log).toBeHidden()
    await expect(
      page.getByRole('button', { name: 'Open set log' }),
    ).toBeVisible()
  } else {
    await expect(log).toBeVisible()
    const frameBounds = await frame.boundingBox()
    const stageBounds = await stage.boundingBox()
    const logBounds = await log.boundingBox()
    if (!frameBounds || !stageBounds || !logBounds)
      throw new Error('Missing Timer layout bounds')
    // The stage fills its frame. Above 1100px the set log sits beside the
    // stage at the same height; below that it follows underneath.
    expect(stageBounds.x).toBeGreaterThanOrEqual(frameBounds.x - 1)
    expect(stageBounds.x + stageBounds.width).toBeLessThanOrEqual(
      frameBounds.x + frameBounds.width + 1,
    )
    const viewport = page.viewportSize()
    if (viewport && viewport.width > 1100) {
      expect(logBounds.x).toBeGreaterThanOrEqual(
        frameBounds.x + frameBounds.width - 1,
      )
      expect(Math.abs(logBounds.y - frameBounds.y)).toBeLessThanOrEqual(1)
      expect(
        Math.abs(logBounds.height - frameBounds.height),
      ).toBeLessThanOrEqual(1)
    } else {
      expect(logBounds.y).toBeGreaterThanOrEqual(
        frameBounds.y + frameBounds.height - 1,
      )
    }
  }
  await expectNoHorizontalOverflow(page)
})

test(
  'completed sets scroll within the set log without scrolling the document',
  { tag: '@desktop-only' },
  async ({ page }) => {
    await startWorkout(page)
    const log = page.getByRole('complementary', { name: 'Current session' })
    const initialBounds = await log.boundingBox()
    if (!initialBounds) throw new Error('Set log is not rendered')
    for (let number = 1; number <= 26; number += 1) {
      await completeSet(page, number)
    }

    const stage = page.locator('[data-timer-stage]')
    const list = log.getByRole('list', { name: 'Completed sets, scrollable' })
    await expect(list.getByRole('listitem')).toHaveCount(26)
    const finalBounds = await log.boundingBox()
    if (!finalBounds) throw new Error('Set log is not rendered')
    expect(finalBounds.height).toBeLessThanOrEqual(initialBounds.height + 2)
    await expect(stage).toHaveAttribute('data-phase', 'rest')
    const before = await page.evaluate(() => ({
      pageScroll: window.scrollY,
      stageTop: document
        .querySelector('[data-timer-stage]')
        ?.getBoundingClientRect().top,
    }))
    const listScroll = await list.evaluate((node) => {
      node.scrollTop = node.scrollHeight
      return node.scrollTop
    })
    expect(listScroll).toBeGreaterThan(0)
    const after = await page.evaluate(() => ({
      pageScroll: window.scrollY,
      stageTop: document
        .querySelector('[data-timer-stage]')
        ?.getBoundingClientRect().top,
    }))
    expect(after.pageScroll).toBe(before.pageScroll)
    expect(after.stageTop).toBe(before.stageTop)
    await expectNoHorizontalOverflow(page)
  },
)

test(
  'Timer document scroll ends at the set log, not in empty page space',
  { tag: '@desktop-only' },
  async ({ page }) => {
    await startWorkout(page)
    await completeSet(page, 1)
    for (let index = 2; index <= 14; index += 1) {
      await completeSet(page, index)
    }

    const setLog = page.getByRole('complementary', { name: 'Current session' })
    const list = setLog.getByRole('list', {
      name: 'Completed sets, scrollable',
    })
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
        const contentBottom =
          log.getBoundingClientRect().bottom + window.scrollY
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
        Math.abs(geometry.documentHeight - geometry.expectedHeight),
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
  },
)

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
  await expect(setLog.getByRole('heading', { name: 'Set log' })).toBeVisible()

  await page.setViewportSize({ width: 820, height: 900 })
  await expect(setLog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Open set log' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test(
  'short mobile viewports scroll instead of clipping the action rows',
  { tag: '@mobile-only' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 480 })
    await startWorkout(page)
    const stage = page.locator('[data-timer-stage]')
    await expect(stage).toBeVisible()
    const primary = page.getByRole('button', {
      name: 'Complete set',
      exact: true,
    })
    const before = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      viewportHeight: document.documentElement.clientHeight,
    }))
    expect(before.scrollHeight).toBeGreaterThan(before.viewportHeight)
    await primary.scrollIntoViewIfNeeded()
    await expect(primary).toBeInViewport()
    // Prove that the document itself can scroll at this height. The primary
    // action might already be visible, so it need not move the viewport.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    )
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    await expectNoHorizontalOverflow(page)
  },
)
