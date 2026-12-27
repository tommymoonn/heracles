import { expect, test } from '@playwright/test'
import {
  expectSessions,
  figure,
  notices,
  openApp,
  press,
  saveWorkout,
  seed,
  storedData,
} from './support'

test('a workout survives a reload, and is kept once it is saved', async ({
  page,
}) => {
  const problems: string[] = []
  page.on('pageerror', ({ message }) => problems.push(message))
  page.on('response', (response) => {
    if (response.status() >= 400)
      problems.push(`${response.status()} ${response.url()}`)
  })

  await openApp(page)
  await press(page, 'Start workout')
  await page.clock.fastForward(60_000)
  await press(page, 'Set 1 done')
  await expect(figure(page, '1:30')).toBeVisible()
  await page.clock.fastForward(20_000)

  await page.reload()
  await expect(figure(page, '1:10')).toBeVisible()
  await press(page, 'Resume workout')
  await page.clock.fastForward(70_000)
  await press(page, 'Set 2 done')
  await press(page, 'Finish workout')
  await press(page, 'Save workout')

  await expectSessions(page, ['2:30'])
  await page.reload()
  await expectSessions(page, ['2:30'])
  await press(page, 'Timer')
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
  expect(problems).toEqual([])
})

test('a rest counts down, and calls the user back when it is over', async ({
  page,
}) => {
  await openApp(page)
  await press(page, 'Settings')
  await page.getByRole('switch', { name: 'Repeat alert' }).click()
  await press(page, 'Timer')
  await press(page, 'Start workout')
  await press(page, 'Set 1 done')
  await expect(figure(page, '1:30')).toBeVisible()

  await page.clock.runFor(10_000)
  await expect(figure(page, '1:20')).toBeVisible()
  const stopAlert = page.getByRole('button', { name: 'Stop alert' })
  await expect(stopAlert).toBeHidden()
  await page.clock.runFor(80_000)
  await stopAlert.click()
  await expect(stopAlert).toBeHidden()
})

test('a rest that ends on another page calls the user back', async ({
  page,
}) => {
  await openApp(page)
  await press(page, 'Start workout')
  await press(page, 'Set 1 done')
  await press(page, 'Records')
  await page.clock.runFor(80_000)
  await expect(notices(page)).toBeHidden()
  await page.clock.runFor(10_000)
  await notices(page).getByRole('button', { name: 'Open Timer' }).click()
  await expect(figure(page, 'Set 2')).toBeVisible()
})

test('a discarded workout stays gone, and a deleted session can come back', async ({
  page,
}) => {
  await openApp(page)
  await saveWorkout(page, 5)
  await saveWorkout(page, 7)
  await press(page, 'Start workout')
  await press(page, 'Set 1 done')
  await press(page, 'Discard workout')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Discard workout' })
    .click()
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()

  await press(page, 'Records')
  await page.getByRole('button', { name: /, 7:00/ }).click()
  await press(page, 'Delete session')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete session' })
    .click()
  await expectSessions(page, ['5:00'])
  await press(page, 'Undo')
  await expectSessions(page, ['7:00', '5:00'])

  await page.reload()
  await expectSessions(page, ['7:00', '5:00'])
  await press(page, 'Timer')
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
})

test('data from the React version still loads, unfinished workout included', async ({
  page,
}) => {
  await seed(page, storedData)

  await openApp(page)
  // Even for someone who turned questions off, as this data has.
  await press(page, 'Discard workout')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  // 30 of 100 seconds of rest are over, and it waits to go on.
  await expect(figure(page, '1:10')).toBeVisible()
  await press(page, 'Resume workout')
  await press(page, 'Set 3 done')
  await expect(page.getByRole('img', { name: '3 sets done' })).toBeVisible()

  await expectSessions(page, ['26:45', '1:30', '4:18'])
  await press(page, 'Settings')
  await expect(page.getByLabel('Minutes')).toHaveValue('1')
  await expect(page.getByLabel('Seconds')).toHaveValue('40')
  await expect(page.getByRole('switch', { name: 'Repeat alert' })).toBeChecked()
  await expect(
    page.getByRole('switch', { name: 'Confirm destructive actions' }),
  ).not.toBeChecked()
  await expect(
    page.getByRole('button', { name: 'Switch to light theme' }),
  ).toBeVisible()
})

test('only one tab runs the workout, and it can move to another', async ({
  page,
  context,
}) => {
  const useHere = (tab: typeof page) =>
    tab.getByRole('button', { name: 'Use it here' })
  await openApp(page)
  await press(page, 'Start workout')
  await press(page, 'Set 1 done')

  const other = await context.newPage()
  await openApp(other)
  await useHere(other).click()
  await press(other, 'Resume workout')
  await press(other, 'Set 2 done')
  // On screen once it is saved. A tab that closes sooner takes it along.
  await expect(other.getByRole('img', { name: '2 sets done' })).toBeVisible()

  // The first tab lets go, and gets the workout back with both sets.
  await expect(useHere(page)).toBeVisible()
  await other.close()
  await press(page, 'Resume workout')
  await expect(page.getByRole('img', { name: '2 sets done' })).toBeVisible()
})
