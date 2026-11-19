import {
  test,
  expect,
  startWorkout,
  completeSet,
  openSetLog,
  returnFromSetLog,
  expectNoHorizontalOverflow,
} from './fixtures'

for (const paused of [false, true]) {
  test(`undo latest completion restores prior rest${paused ? ' while remaining paused' : ''}`, async ({
    page,
    isMobile,
  }) => {
    await startWorkout(page)
    await completeSet(page, 1)
    await page.clock.fastForward(5_000)
    await completeSet(page, 2)
    if (paused) {
      await page
        .getByRole('button', { name: 'Pause workout', exact: true })
        .click()
      await expect(
        page.getByText('Resume when ready', { exact: true }),
      ).toBeVisible()
      await page.clock.fastForward(20_000)
    }
    const log = await openSetLog(page, isMobile)
    await expect(log.getByRole('listitem')).toHaveCount(2)
    await expect(
      log.getByRole('button', { name: 'Undo Set 1 completion', exact: true }),
    ).toHaveCount(0)
    const undo = page.getByRole('button', {
      name: 'Undo Set 2 completion',
      exact: true,
    })
    await undo.click()
    await expect(
      page.getByRole('heading', { name: 'Undo set completion?', exact: true }),
    ).toBeVisible()
    // Opening the correction control must not mutate before confirmation.
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(log.getByRole('listitem')).toHaveCount(2)
    await expect(undo).toBeFocused()
    await undo.click()
    await page
      .getByRole('button', { name: 'Undo completion', exact: true })
      .click()
    await expect(log.getByRole('listitem')).toHaveCount(1)
    await expect(log.getByRole('listitem', { name: 'Set 1' })).toBeVisible()
    await expect(log.getByRole('listitem', { name: 'Set 1' })).toContainText(
      '01:30 target',
    )
    await expect(log.getByText(/(?:rest|live|paused) interval/i)).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
    await returnFromSetLog(page, isMobile)
    await expect(page.getByText('Rest · Set 1', { exact: true })).toBeVisible()
    if (paused) {
      await expect(
        page.getByText('Resume when ready', { exact: true }),
      ).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Complete next set', exact: true }),
      ).toHaveCount(0)
      await page
        .getByRole('button', { name: 'Resume workout', exact: true })
        .click()
    }
    await expect(
      page.getByRole('heading', { name: '01:25', exact: true }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('group', { name: 'Session summary' })
        .getByText('00:05', { exact: true }),
    ).toBeVisible()
    await page.reload()
    await expect(
      page.getByText('Resume when ready', { exact: true }),
    ).toBeVisible()
    const restoredLog = await openSetLog(page, isMobile)
    await expect(restoredLog.getByRole('listitem')).toHaveCount(1)
    await expect(
      restoredLog.getByRole('listitem', { name: 'Set 1' }),
    ).toBeVisible()
  })
}
