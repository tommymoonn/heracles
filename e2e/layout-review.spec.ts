import {
  test,
  expect,
  startWorkout,
  completeSet,
  expectNoHorizontalOverflow,
} from './fixtures'
import { importFixture, selectFixtureDay } from './support/backupFixture'

test('full application surfaces retain shell geometry and scroll in their intended containers', async ({
  page,
  isMobile,
}, testInfo) => {
  test.setTimeout(120_000)
  await importFixture(page, 28, 30)
  const viewports = isMobile
    ? [{ width: 390, height: 844 }]
    : [
        { width: 1440, height: 900 },
        { width: 1920, height: 1080 },
        { width: 1440, height: 700 },
      ]
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    for (const theme of ['Light', 'Dark'] as const) {
      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      await page.getByRole('radio', { name: theme, exact: true }).check()
      await page.getByRole('button', { name: 'Back', exact: true }).click()
      await page.evaluate(() => document.fonts.ready)
      const main = page.getByRole('main')
      const header = page.getByRole('banner')
      const navigation = page.getByRole('navigation', {
        name: 'Primary navigation',
      })
      const documentBounds = (locator: typeof header) =>
        locator.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect()
          return { x: x + scrollX, y: y + scrollY, width, height }
        })
      const headerBounds = await documentBounds(header)
      const navigationBounds = isMobile
        ? await navigation.boundingBox()
        : await documentBounds(navigation)
      async function capture(surface: string, verifyShell = true) {
        await expectNoHorizontalOverflow(page)
        if (verifyShell) {
          expect(await documentBounds(header)).toEqual(headerBounds)
          expect(
            isMobile
              ? await navigation.boundingBox()
              : await documentBounds(navigation),
          ).toEqual(navigationBounds)
        }
        await testInfo.attach(
          `${viewport.width}x${viewport.height}-${theme}-${surface}`,
          {
            body: await page.screenshot(),
            contentType: 'image/png',
          },
        )
      }
      async function mainScrolls(surface: string) {
        const navBefore = await navigation.boundingBox()
        const headerBefore = await header.boundingBox()
        await page.evaluate(() =>
          window.scrollTo(0, document.documentElement.scrollHeight),
        )
        expect(
          await page.evaluate(() => window.scrollY),
          `${surface} document scroll`,
        ).toBeGreaterThan(0)
        if (isMobile) {
          expect(await navigation.boundingBox()).toEqual(navBefore)
          await expect(navigation).toBeInViewport()
        } else {
          expect(await header.boundingBox()).not.toEqual(headerBefore)
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollHeight > innerHeight,
          ),
        ).toBe(true)
        await capture(`${surface}-scrolled`, false)
        await page.evaluate(() => window.scrollTo(0, 0))
      }
      async function expectScrollOwners(surface: string, owners: string[]) {
        const nested = await main.evaluate((node) =>
          Array.from(node.querySelectorAll('*'))
            .filter(
              (element) =>
                /^(auto|scroll)$/.test(getComputedStyle(element).overflowY) &&
                element.scrollHeight > element.clientHeight,
            )
            .map((element) =>
              element.parentElement?.getAttribute('aria-label'),
            ),
        )
        expect(nested, `${surface} nested vertical scroll owners`).toEqual(
          owners,
        )
      }
      await capture('idle')
      await startWorkout(page)
      await capture('active')
      await completeSet(page, 1)
      await capture('rest')
      const pause = page.getByRole('button', {
        name: 'Pause workout',
        exact: true,
      })
      const resume = page.getByRole('button', {
        name: 'Resume workout',
        exact: true,
      })
      await pause.click()
      await expect(resume).toBeEnabled()
      await capture('paused')
      await resume.click()
      await expect(pause).toBeEnabled()
      await page
        .getByRole('button', { name: 'Finish workout', exact: true })
        .click()
      const finish = page.locator('[data-timer-stage][data-phase=finishing]')
      await expect(finish).toBeVisible()
      await capture('finish')
      const finishBounds = await finish.boundingBox()
      await page
        .getByRole('button', { name: 'Save session', exact: true })
        .click()
      await expect(page.getByRole('status')).toContainText('Saved locally.')
      expect(
        await page
          .locator('[data-timer-stage][data-phase=saved]')
          .boundingBox(),
      ).toEqual(finishBounds)
      await capture('success')
      await page.clock.fastForward(1_400)
      await page.getByRole('button', { name: 'Records', exact: true }).click()
      const day = await selectFixtureDay(page)
      await capture('calendar')
      const daySessions = day.getByRole('list')
      await expect(daySessions.getByRole('listitem')).toHaveCount(28)
      await expectScrollOwners('calendar', ['Selected day'])
      if (isMobile || viewport.height <= 700) await mainScrolls('calendar')
      const scrollY = await page.evaluate(() => window.scrollY)
      const dayScroll = await daySessions.evaluate((list) => {
        const before = list.scrollTop
        list.scrollTop = list.scrollHeight
        const after = list.scrollTop
        list.scrollTop = before
        return after - before
      })
      expect(dayScroll).toBeGreaterThan(0)
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)
      await day.getByRole('button').first().click()
      await expect(
        page
          .getByRole('list', { name: 'Saved set timings' })
          .getByRole('listitem'),
      ).toHaveCount(30)
      await capture('saved-session')
      await expectScrollOwners('saved-session', [])
      await mainScrolls('saved-session')
      await page.getByRole('button', { name: 'Back to Calendar' }).click()
      await page.getByRole('radio', { name: 'Recent', exact: true }).check()
      await capture('list')
      await expectScrollOwners('list', [])
      await mainScrolls('list')
      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      await capture('settings')
      // Settings is naturally longer than these constrained content viewports.
      if (viewport.height <= 844) {
        await expectScrollOwners('settings', [])
        await mainScrolls('settings')
      }
      await page.getByRole('button', { name: 'Back', exact: true }).click()
      await page.getByRole('button', { name: 'Timer', exact: true }).click()
    }
  }
})
