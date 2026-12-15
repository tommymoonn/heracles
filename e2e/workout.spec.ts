import {
  test,
  expect,
  startWorkout,
  completeSet,
  openSetLog,
  returnFromSetLog,
} from './fixtures'

test('workout loop saves exactly one completed session and clears the active workout', async ({
  page,
  isMobile,
}) => {
  await startWorkout(page)
  await page.clock.fastForward(5_000)
  await completeSet(page, 1)
  await expect(
    page.getByRole('heading', { name: '01:30', exact: true }),
  ).toBeVisible()
  await page.clock.fastForward(95_000)
  await expect(
    page.getByRole('heading', { name: '+00:05', exact: true }),
  ).toBeVisible()
  const overtimeLog = await openSetLog(page)
  await expect(
    overtimeLog.getByRole('listitem', { name: 'Set 1' }),
  ).toContainText('01:30 target')
  await expect(
    overtimeLog.getByText(/(?:rest|live|paused) interval/i),
  ).toHaveCount(0)
  await returnFromSetLog(page)
  await expect(
    page.getByRole('heading', { name: '+00:05', exact: true }),
  ).toBeVisible()
  await completeSet(page, 2)
  await page.clock.fastForward(5_000)
  await page
    .getByRole('button', { name: 'Finish workout', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Save this workout?', exact: true }),
  ).toBeVisible()
  await expect(page.getByText(/rest interval/i)).toHaveCount(0)
  await page.getByRole('button', { name: 'Save session', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Saved locally.' }),
  ).toContainText('Saved locally.')
  await page.clock.fastForward(1_400)
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Records', exact: true }).click()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  const sessions = page.getByRole('region', { name: 'Completed sessions' })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByRole('button')).toHaveAccessibleName(/· 2 sets$/)
  await expect(sessions.getByText(/rest interval/i)).toHaveCount(0)
  await sessions.getByRole('button').click()
  await expect(
    page.getByRole('heading', { name: 'Saved session', exact: true }),
  ).toBeVisible()
  const timings = page.getByRole('list', { name: 'Saved set timings' })
  await expect(timings.getByText('01:30', { exact: true })).toHaveCount(2)
  await expect(
    page.getByText('Rest target', { exact: true }).filter({ visible: true }),
  ).toHaveCount(isMobile ? 2 : 1)
  await expect(page.getByText(/rest interval/i)).toHaveCount(0)
  await page
    .getByRole('button', { name: 'Back to Records', exact: true })
    .click()
  await page.reload()
  await page.getByRole('radio', { name: 'Recent', exact: true }).check()
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'Timer', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Start workout', exact: true }),
  ).toBeVisible()
  // A new workout is empty, not another copy of the saved session.
  await startWorkout(page)
  await expect(
    page.getByRole('button', { name: 'Open set log', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('group', { name: 'Session summary' }).getByText('0', {
      exact: true,
    }),
  ).toBeVisible()
})

for (const fromRest of [false, true]) {
  test(`pause ${fromRest ? 'rest' : 'active'} freezes timing and disables set logging`, async ({
    page,
  }) => {
    await startWorkout(page)
    if (fromRest) await completeSet(page, 1)
    await page.clock.fastForward(5_000)
    await page
      .getByRole('button', { name: 'Pause workout', exact: true })
      .click()
    await expect(
      page.getByText('Resume when ready', { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: /^Complete (next )?set$/ }),
    ).toHaveCount(0)
    await expect(
      page
        .getByRole('group', { name: 'Session summary' })
        .getByText('00:05', { exact: true }),
    ).toBeVisible()
    await page.clock.fastForward(30_000)
    await expect(
      page
        .getByRole('group', { name: 'Session summary' })
        .getByText('00:05', { exact: true }),
    ).toBeVisible()
    await page
      .getByRole('button', { name: 'Resume workout', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: fromRest ? '01:25' : '00:05',
        exact: true,
      }),
    ).toBeVisible()
    await page.clock.fastForward(2_000)
    await expect(
      page
        .getByRole('group', { name: 'Session summary' })
        .getByText('00:07', { exact: true }),
    ).toBeVisible()
  })

  test(`reload ${fromRest ? 'rest' : 'active'} recovers paused and resumes the preserved context`, async ({
    page,
  }) => {
    await startWorkout(page)
    if (fromRest) await completeSet(page, 1)
    // Reload directly after a durably published transition, avoiding a race
    // with a periodic snapshot or assumptions about time not yet persisted.
    await page.reload()
    await expect(
      page.getByText('Resume when ready', { exact: true }),
    ).toBeVisible()
    await expect(
      page
        .getByText(fromRest ? 'Set 1 done' : 'Set 1', { exact: true })
        .first(),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Start workout', exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /^Complete (next )?set$/ }),
    ).toHaveCount(0)
    await page
      .getByRole('button', { name: 'Resume workout', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: fromRest ? '01:30' : '00:00',
        exact: true,
      }),
    ).toBeVisible()
  })
}

test('Finish Continue restores the same rest and set context', async ({
  page,
}) => {
  await startWorkout(page)
  await completeSet(page, 1)
  await page.clock.fastForward(7_000)
  await expect(
    page.getByRole('heading', { name: '01:23', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Finish workout', exact: true })
    .click()
  await page.clock.fastForward(20_000)
  await page
    .getByRole('button', { name: 'Continue workout', exact: true })
    .click()
  await expect(page.getByText('Set 1 done', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: '01:23', exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('group', { name: 'Session summary' })
      .getByText('00:07', { exact: true }),
  ).toBeVisible()
})
