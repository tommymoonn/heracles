import type { Page } from '@playwright/test'
import { createBackupDocument } from '../../src/features/data/backupFormat'
import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../../src/features/workout/model/workoutState'
import { expect } from '../fixtures'

export function backupFixture(count = 2, sets = 3, durationOffset = 0) {
  const sessions = Array.from({ length: count }, (_, index) => {
    const startedAtMs = Date.parse('2026-01-14T09:00:00Z') + index * 60_000
    let state: WorkoutState = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      sessionId: `browser-session-${index}`,
      atMs: startedAtMs,
    })
    for (let set = 1; set <= sets; set++) {
      state = transitionWorkout(state, {
        type: 'setCompleted',
        setId: `set-${set}`,
        atMs: startedAtMs + set * 10_000,
        restTargetMs: 90_000,
      })
    }
    state = transitionWorkout(state, {
      type: 'finishRequested',
      atMs: startedAtMs + (sets + 1) * 10_000 + durationOffset,
    })
    state = transitionWorkout(state, { type: 'sessionSaved' })
    if (state.status !== 'completed')
      throw new Error('Expected completed fixture')
    return state
  })
  return createBackupDocument(sessions, {
    defaultRestDurationMs: 90_000,
    restSoundEnabled: true,
    repeatRestAlertEnabled: false,
    theme: 'dark',
    confirmLowRiskDestructiveActions: true,
  })
}

export async function chooseBackup(
  page: Page,
  action: 'Import' | 'Restore backup',
  text: string,
) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: action, exact: true }).click()
  await (
    await chooser
  ).setFiles({
    name: 'fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  })
}

export async function importFixture(page: Page, count = 2, sets = 3) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await chooseBackup(page, 'Import', backupFixture(count, sets))
  await expect(page.getByRole('status')).toContainText(
    `${count} sessions added`,
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
}

export async function selectFixtureDay(page: Page, mobile: boolean) {
  if (mobile) await page.getByLabel('Select calendar date').fill('2026-01-14')
  else
    await page
      .getByRole('button', { name: /Wednesday, January 14, 2026,/ })
      .click()
  return page.getByRole('region', { name: 'Selected day', exact: true })
}
