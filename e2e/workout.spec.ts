import { expect, test } from '@playwright/test'
import {
  expectSessions,
  figure,
  openApp,
  press,
  saveWorkout,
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

test('a discarded workout and a deleted session stay gone', async ({
  page,
}) => {
  await openApp(page)
  await saveWorkout(page, 5)
  await saveWorkout(page, 7)
  await press(page, 'Start workout')
  await press(page, 'Set 1 done')
  await press(page, 'More workout actions')
  await page.getByRole('menuitem', { name: 'Discard workout' }).click()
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

  await page.reload()
  await expectSessions(page, ['5:00'])
  await press(page, 'Timer')
  await expect(
    page.getByRole('button', { name: 'Start workout' }),
  ).toBeVisible()
})

test('data from the React version still loads, unfinished workout included', async ({
  page,
}) => {
  // A page of the same origin that does not run the app.
  await page.route('**/seed', (route) =>
    route.fulfill({ contentType: 'text/html', body: '' }),
  )
  await page.goto('./seed')
  await page.evaluate(async ({ database, localStorage: settings }) => {
    Object.assign(localStorage, settings)
    await new Promise<void>((resolve, reject) => {
      const opening = indexedDB.open('heracles', database.version)
      opening.onerror = () => reject(opening.error)
      opening.onupgradeneeded = () => {
        for (const [name, entries] of Object.entries(database.stores)) {
          const store = opening.result.createObjectStore(name)
          for (const [key, value] of entries) store.put(value, key)
        }
      }
      opening.onsuccess = () => {
        opening.result.close()
        resolve()
      }
    })
  }, storedData)

  await openApp(page)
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
