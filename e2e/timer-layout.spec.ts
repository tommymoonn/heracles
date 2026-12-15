import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
  openSetLog,
  returnFromSetLog,
} from './fixtures'

test('Timer is one full-width stage that never moves when a workout starts or a set is logged', async ({
  page,
  isMobile,
}) => {
  const frame = page.locator('[data-timer-frame]')
  const stage = page.locator('[data-timer-stage]')
  await expect(frame).toBeVisible()
  await expect(stage).toHaveAttribute('data-phase', 'idle')
  await expect(page.getByRole('complementary')).toHaveCount(0)
  const idleBounds = await frame.boundingBox()
  if (!idleBounds) throw new Error('Missing Timer frame bounds')
  if (!isMobile) {
    // The stage spans the content column, aligned with the header edges.
    const mainBounds = await page.locator('main').boundingBox()
    if (!mainBounds) throw new Error('Missing main bounds')
    expect(Math.abs(idleBounds.width - mainBounds.width)).toBeLessThanOrEqual(1)
  }

  await startWorkout(page)
  await expect(stage).toHaveAttribute('data-phase', 'active')
  await expect(
    page.getByRole('button', { name: 'Open set log', exact: true }),
  ).toHaveCount(0)
  await completeSet(page, 1)
  await expect(
    page.getByRole('button', { name: 'Open set log', exact: true }),
  ).toBeVisible()

  const restBounds = await frame.boundingBox()
  if (!restBounds) throw new Error('Missing Timer frame bounds')
  expect(Math.abs(restBounds.x - idleBounds.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(restBounds.width - idleBounds.width)).toBeLessThanOrEqual(1)
  await expectNoHorizontalOverflow(page)
})

test(
  'completed sets scroll within the set log sheet without scrolling the document',
  { tag: '@desktop-only' },
  async ({ page }) => {
    await startWorkout(page)
    for (let number = 1; number <= 26; number += 1) {
      await completeSet(page, number)
    }
    const before = await page.evaluate(() => window.scrollY)

    const log = await openSetLog(page)
    const list = log.getByRole('list', { name: 'Completed sets, scrollable' })
    await expect(list.getByRole('listitem')).toHaveCount(26)
    const listScroll = await list.evaluate((node) => {
      node.scrollTop = node.scrollHeight
      return node.scrollTop
    })
    expect(listScroll).toBeGreaterThan(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(before)
    await returnFromSetLog(page)
    await expectNoHorizontalOverflow(page)
  },
)

test(
  'Timer document scroll ends at the stage, not in empty page space',
  { tag: '@desktop-only' },
  async ({ page }) => {
    await startWorkout(page)
    await completeSet(page, 1)
    for (let index = 2; index <= 14; index += 1) {
      await completeSet(page, index)
    }

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1579, height: 959 },
      { width: 1440, height: 700 },
    ]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready)

      const geometry = await page.evaluate(() => {
        const main = document.querySelector('main')
        const frame = document.querySelector('[data-timer-frame]')
        if (!main || !frame) throw new Error('Timer layout is missing')
        const contentBottom =
          frame.getBoundingClientRect().bottom + window.scrollY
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
