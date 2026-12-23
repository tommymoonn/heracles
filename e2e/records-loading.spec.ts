import { completeSet, expect, startWorkout, test } from './fixtures'
import { importFixture } from './support/backupFixture'

test('Records never flashes a loading state between pages', async ({
  page,
}) => {
  await importFixture(page)
  // Every loading state that is ever inserted, however briefly.
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { loadingSeen: seen })
    new MutationObserver((changes) => {
      for (const node of changes.flatMap(({ addedNodes }) => [...addedNodes])) {
        if (!(node instanceof HTMLElement)) continue
        const loading = node.matches('[data-loading]')
          ? node
          : node.querySelector('[data-loading]')
        if (loading) seen.push(loading.textContent)
      }
    }).observe(document.body, { childList: true, subtree: true })
  })
  const rows = page
    .getByRole('region', { name: 'Completed sessions' })
    .getByRole('button')

  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await expect(rows).toHaveCount(2)
  await rows.first().click()
  await expect(page.getByText('3 sets', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back to Records' }).click()
  await expect(rows.first()).toBeFocused()

  // A workout saved a moment ago is already in the list.
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await startWorkout(page)
  await completeSet(page, 1)
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('button', { name: 'Save workout' }).click()
  await expect(page.getByRole('button', { name: 'View workout' })).toBeVisible()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await expect(rows).toHaveCount(3)

  expect(
    await page.evaluate(
      () => (window as unknown as { loadingSeen: string[] }).loadingSeen,
    ),
  ).toEqual([])
})
