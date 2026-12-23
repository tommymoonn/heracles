import type { Page } from '@playwright/test'

import {
  completeSet,
  expect,
  expectNoHorizontalOverflow,
  startWorkout,
  test,
} from './fixtures'
import { importFixture } from './support/backupFixture'

/** Records the marks each page change animates, or null if it did not. */
async function watchMoves(page: Page) {
  await page.evaluate(() => {
    const moves: Promise<string[]>[] = []
    Object.assign(window, { moves })
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      moves.push(
        transition.ready.then(
          () =>
            document
              .getAnimations()
              .map(({ effect }) => (effect as KeyframeEffect).pseudoElement)
              .filter((name) => name?.includes('group(session-marks'))
              .map(String),
          () => ['skipped'],
        ),
      )
      return transition
    }
  })
  return () =>
    page.evaluate(() =>
      Promise.all((window as unknown as { moves: Promise<string[]>[] }).moves),
    )
}

const group = '::view-transition-group(session-marks-0)'

test('a session carries its marks to its page and back to the same place', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await importFixture(page, 28)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const moves = await watchMoves(page)

  const row = page
    .getByRole('region', { name: 'Completed sessions' })
    .getByRole('button')
    .nth(15)
  await row.evaluate((node) => node.scrollIntoView({ block: 'center' }))
  const before = await row.boundingBox()
  await row.click()
  await expect(
    page.getByRole('heading', { name: 'Saved session' }),
  ).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(await moves()).toEqual([[group]])

  await page.getByRole('button', { name: 'Back to Records' }).click()
  await expect(row).toBeFocused()
  expect(await moves()).toEqual([[group], [group]])
  await expect
    .poll(() =>
      page.evaluate(
        () => document.querySelectorAll('[style*="view-transition"]').length,
      ),
    )
    .toBe(0)
  expect(await row.boundingBox()).toEqual(before)
  await expectNoHorizontalOverflow(page)
})

test('viewing a workout just saved carries its marks over from the clay', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await startWorkout(page)
  await completeSet(page, 1)
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('button', { name: 'Save workout' }).click()
  await expect(page.getByText(/, saved to Records$/)).toBeVisible()
  const moves = await watchMoves(page)

  await page.getByRole('button', { name: 'View workout' }).click()
  await expect(
    page.getByRole('heading', { name: 'Saved session' }),
  ).toBeFocused()
  expect(await moves()).toEqual([[group]])
  await expect(page.locator('html')).not.toHaveAttribute(
    'data-session-move',
    /.*/,
  )
  await expectNoHorizontalOverflow(page)

  // The save was seen: the Timer is ready for the next workout.
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
})

test('going back at once interrupts the marks without getting stuck', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await importFixture(page)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const row = page
    .getByRole('region', { name: 'Completed sessions' })
    .getByRole('button')
    .first()

  for (let round = 0; round < 3; round++) {
    await row.click()
    await page.getByRole('button', { name: 'Back to Records' }).click()
  }
  await expect(row).toBeFocused()
  await expect
    .poll(() =>
      page.evaluate(
        () => document.querySelectorAll('[style*="view-transition"]').length,
      ),
    )
    .toBe(0)
})

test('keyboard and reduced motion change the page without moving anything', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await importFixture(page)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const moves = await watchMoves(page)
  const row = page
    .getByRole('region', { name: 'Completed sessions' })
    .getByRole('button')
    .first()
  const title = page.getByRole('heading', { name: 'Saved session' })

  await page.keyboard.press('Tab')
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(title).toBeFocused()
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Back to Records' }).focus()
  await page.keyboard.press('Enter')
  await expect(row).toBeFocused()

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await row.click()
  await expect(title).toBeFocused()
  expect(await moves()).toEqual([])
})
