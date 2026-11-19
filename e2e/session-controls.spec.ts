import {
  test,
  expect,
  startWorkout,
  completeSet,
  openSetLog,
  returnFromSetLog,
  expectNoHorizontalOverflow,
} from './fixtures'

test('workout menu supports Escape and outside dismissal, and Discard Cancel is safe', async ({
  page,
}) => {
  await startWorkout(page)
  const menu = page.getByRole('button', {
    name: 'More workout actions',
    exact: true,
  })
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await expect(
    page.getByRole('menuitem', { name: 'Discard workout', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(menu).toBeFocused()
  await menu.click()
  await page.getByText('Set in progress', { exact: true }).click()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await menu.click()
  await page
    .getByRole('menuitem', { name: 'Discard workout', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Discard workout?', exact: true }),
  ).toBeVisible()
  const discard = page.getByRole('button', {
    name: 'Discard workout',
    exact: true,
  })
  await expect(discard).toBeEnabled()
  await expect(discard).toBeInViewport()
  await expect(
    page.getByRole('button', { name: 'Cancel', exact: true }),
  ).toBeInViewport()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(menu).toBeFocused()
  await expect(
    page.getByRole('button', { name: 'Complete set', exact: true }),
  ).toBeEnabled()
  await menu.click()
  await page
    .getByRole('menuitem', { name: 'Discard workout', exact: true })
    .click()
  await discard.click()
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
})

test('empty and populated mobile Set Log use the approved modal close actions', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Mobile secondary surface')
  await startWorkout(page)
  const empty = await openSetLog(page, true)
  await expect(empty).toContainText('No completed sets yet')
  await expect(
    empty.getByRole('button', { name: 'Close', exact: true }),
  ).toBeVisible()
  await expect(
    empty.getByRole('button', { name: 'Close dialog' }),
  ).toBeFocused()
  await expectNoHorizontalOverflow(page)
  await returnFromSetLog(page, true)
  await expect(
    page.getByRole('button', { name: 'Open set log', exact: true }),
  ).toBeFocused()
  await completeSet(page, 1)
  await completeSet(page, 2)
  const log = await openSetLog(page, true)
  await expect(log.getByRole('listitem')).toHaveCount(2)
  await expect(
    log.getByRole('button', { name: 'Close', exact: true }),
  ).toBeVisible()
  await expect(log.getByRole('button', { name: 'Close dialog' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await returnFromSetLog(page, true)
  await expect(page.getByText('Rest · Set 2', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('header workout status advances outside Timer and freezes while paused', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Desktop header status action')
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  })
  const navigationButtons = [
    page.getByRole('button', { name: 'Timer', exact: true }),
    page.getByRole('button', { name: 'Records', exact: true }),
    page.getByRole('button', { name: 'Settings', exact: true }),
  ]
  // Measure the same font metrics before and after the workout starts.
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const initialNavigationBounds = await Promise.all(
    navigationButtons.map((button) => button.boundingBox()),
  )

  await startWorkout(page)
  await page.clock.fastForward(5_000)
  expect(
    await Promise.all(navigationButtons.map((button) => button.boundingBox())),
  ).toEqual(initialNavigationBounds)
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  const indicator = page.getByRole('button', { name: /return to Timer/ })
  await expect(navigation).toBeVisible()
  await expect(indicator).toHaveAccessibleName(
    'Workout active · 00:05, return to Timer',
  )
  await page.clock.fastForward(3_000)
  await expect(indicator).toHaveAccessibleName(
    'Workout active · 00:08, return to Timer',
  )
  await indicator.click()
  await page.getByRole('button', { name: 'Pause workout', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Resume workout', exact: true }),
  ).toBeEnabled()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.clock.fastForward(30_000)
  await expect(indicator).toHaveAccessibleName(
    'Workout paused · 00:08, return to Timer',
  )
  await indicator.focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByText('Resume when ready', { exact: true }),
  ).toBeVisible()
})

test('Stop is truthful for repeat overtime, persists through settings sync, and permits the next alert', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Default rest duration', { exact: true }).fill('1')
  await page.getByLabel('Default rest duration', { exact: true }).press('Tab')
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await startWorkout(page)
  await completeSet(page, 1)
  const stop = page.getByRole('button', { name: 'Stop alert', exact: true })
  await expect(stop).toHaveCount(0)
  await page.clock.fastForward(2_000)
  await expect(
    page.getByRole('heading', { name: '+00:01', exact: true }),
  ).toBeVisible()
  await expect(stop).toHaveCount(0)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page
    .getByRole('switch', { name: 'Repeat rest alert', exact: true })
    .click()
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(stop).toBeVisible()
  await stop.focus()
  await page.keyboard.press('Enter')
  await expect(stop).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Complete next set', exact: true }),
  ).toBeFocused()
  await page.clock.fastForward(7_000)
  await expect(
    page.getByRole('heading', { name: '+00:08', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('switch', { name: 'Rest sound', exact: true }).click()
  await page.getByRole('switch', { name: 'Rest sound', exact: true }).click()
  await page
    .getByRole('switch', { name: 'Repeat rest alert', exact: true })
    .click()
  await page
    .getByRole('switch', { name: 'Repeat rest alert', exact: true })
    .click()
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(stop).toHaveCount(0)
  await completeSet(page, 2)
  await expect(stop).toHaveCount(0)
  await page.clock.fastForward(1_000)
  await expect(stop).toBeVisible()
})

test('mobile bottom navigation stays fixed, tracks the route, and keeps workout status compact', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Mobile navigation layout')

  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  })
  const timer = navigation.getByRole('button', { name: 'Timer', exact: true })
  const records = navigation.getByRole('button', {
    name: 'Records',
    exact: true,
  })
  const settings = navigation.getByRole('button', {
    name: 'Settings',
    exact: true,
  })

  await expect(navigation).toHaveCSS('position', 'fixed')
  await expect(navigation).toHaveCSS('bottom', '0px')
  await expect(timer).toHaveAttribute('aria-current', 'page')
  const initialNavigationBounds = await navigation.boundingBox()
  const header = page.getByRole('banner')
  const status = header.getByText('Working', { exact: true })
  const initialHeaderBounds = await header.boundingBox()

  await startWorkout(page)
  await page.clock.fastForward(5_000)
  await expect(status).toBeVisible()
  expect(await navigation.boundingBox()).toEqual(initialNavigationBounds)
  expect(await header.boundingBox()).toEqual(initialHeaderBounds)

  await records.click()
  await expect(page.getByRole('heading', { name: 'Records' })).toBeVisible()
  await expect(records).toHaveAttribute('aria-current', 'page')
  await expect(status).toBeVisible()

  await settings.click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(settings).toHaveAttribute('aria-current', 'page')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(records).toHaveAttribute('aria-current', 'page')
  await expect(settings).toBeFocused()

  await timer.click()
  await expect(timer).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Complete set' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})
