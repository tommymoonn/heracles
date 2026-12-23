import { expect, test } from './fixtures'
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
        held: 'themeSwitching' in document.documentElement.dataset,
      }
    })
    expect(switched, destination).toEqual({
      changed: true,
      fading: [],
      held: false,
    })
  }
})
