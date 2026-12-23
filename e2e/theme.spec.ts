import { expect, startWorkout, test } from './fixtures'
import { importFixture } from './support/backupFixture'

test('switching themes changes every control at once', async ({ page }) => {
  await importFixture(page)

  for (const destination of ['Records', 'Settings', 'Timer']) {
    await page.getByRole('button', { name: destination, exact: true }).click()
    const toggle = page.getByRole('button', { name: /^Switch to/ })
    // Let hover and selection fades from getting here finish first.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map(({ finished }) => finished)),
    )

    const switched = await toggle.evaluate((button: HTMLElement) => {
      const before = document.documentElement.dataset.theme
      button.click()
      const fading = document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((transition) => transition.transitionProperty)
      return {
        changed: document.documentElement.dataset.theme !== before,
        fading,
        // Left behind, it would switch off every hover fade in the app.
        held: 'recoloring' in document.documentElement.dataset,
      }
    })
    expect(switched, destination).toEqual({
      changed: true,
      fading: [],
      held: false,
    })
  }
})

test('the rest clay recolors every control at once', async ({ page }) => {
  await startWorkout(page)
  // By key, with the pointer away: hovering has fades of its own.
  await page.mouse.move(0, 0)
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map(({ finished }) => finished)),
  )
  await page.evaluate(() => {
    const fading: string[] = []
    Object.assign(window, { fading })
    document.addEventListener('transitionstart', ({ propertyName }) => {
      if (/color|fill|stroke/.test(propertyName)) fading.push(propertyName)
    })
  })
  await page.keyboard.press('Space')
  await expect(page.locator('[data-rest-clay][data-showing]')).toBeAttached()
  await expect(
    page.getByRole('button', { name: 'Set 2 done', exact: true }),
  ).toBeEnabled()
  await page.clock.runFor(100)
  expect(
    await page.evaluate(
      () => (window as unknown as { fading: string[] }).fading,
    ),
  ).toEqual([])
})
