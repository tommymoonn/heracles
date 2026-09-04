import { describe, expect, it } from 'vitest'

import type { CompletedWorkoutState } from '../../workout'
import {
  CALENDAR_ACTIVITY_LEVEL_BOUNDARIES_MS,
  buildCalendarActivityModel,
  getCalendarActivityLevel,
} from './calendarActivity'

const MINUTE_MS = 60_000

function localTimestamp(
  year: number,
  monthIndex: number,
  day: number,
  hour = 12,
  minute = 0,
) {
  return new Date(year, monthIndex, day, hour, minute).getTime()
}

function completedSession({
  id,
  startedAtMs,
  workoutDurationMs,
  pauseMs = 0,
}: {
  id: string
  startedAtMs: number
  workoutDurationMs: number
  pauseMs?: number
}): CompletedWorkoutState {
  const finishedAtMs = startedAtMs + workoutDurationMs + pauseMs

  return {
    status: 'completed',
    finishedAtMs,
    session: {
      id,
      startedAtMs,
      accumulatedPauseMs: pauseMs,
      liveEventFloorAtMs: finishedAtMs,
      sets: [],
    },
  }
}

function getDay(
  model: ReturnType<typeof buildCalendarActivityModel>,
  dateKey: string,
) {
  const day = model.days.find((candidate) => candidate.dateKey === dateKey)
  if (day === undefined) {
    throw new Error(`Expected calendar day ${dateKey}`)
  }
  return day
}

describe('calendar activity model', () => {
  it('aggregates total workout duration across multiple sessions on one local date', () => {
    const referenceAtMs = localTimestamp(2026, 8, 4)
    const morning = completedSession({
      id: 'morning',
      startedAtMs: localTimestamp(2026, 8, 3, 7, 30),
      workoutDurationMs: 25 * MINUTE_MS,
      pauseMs: 5 * MINUTE_MS,
    })
    const evening = completedSession({
      id: 'evening',
      startedAtMs: localTimestamp(2026, 8, 3, 18, 45),
      workoutDurationMs: 35 * MINUTE_MS,
      pauseMs: 10 * MINUTE_MS,
    })

    const day = getDay(
      buildCalendarActivityModel([evening, morning], referenceAtMs),
      '2026-09-03',
    )

    expect(day.totalWorkoutDurationMs).toBe(60 * MINUTE_MS)
    expect(day.level).toBe(3)
  })

  it('groups sessions by their local start date across a midnight boundary', () => {
    const referenceAtMs = localTimestamp(2026, 8, 4)
    const beforeMidnight = completedSession({
      id: 'before-midnight',
      startedAtMs: localTimestamp(2026, 8, 3, 23, 59),
      workoutDurationMs: 10 * MINUTE_MS,
    })
    const afterMidnight = completedSession({
      id: 'after-midnight',
      startedAtMs: localTimestamp(2026, 8, 4, 0, 1),
      workoutDurationMs: 20 * MINUTE_MS,
    })

    const model = buildCalendarActivityModel(
      [afterMidnight, beforeMidnight],
      referenceAtMs,
    )

    expect(
      getDay(model, '2026-09-03').sessions.map(({ session }) => session.id),
    ).toEqual(['before-midnight'])
    expect(
      getDay(model, '2026-09-04').sessions.map(({ session }) => session.id),
    ).toEqual(['after-midnight'])
  })

  it('uses a deterministic inclusive rolling 12-month local-date window', () => {
    const referenceAtMs = localTimestamp(2026, 8, 4, 21, 15)
    const justOutside = completedSession({
      id: 'outside',
      startedAtMs: localTimestamp(2025, 8, 4, 12),
      workoutDurationMs: 20 * MINUTE_MS,
    })
    const firstDay = completedSession({
      id: 'first-day',
      startedAtMs: localTimestamp(2025, 8, 5, 8),
      workoutDurationMs: 20 * MINUTE_MS,
    })
    const lastDay = completedSession({
      id: 'last-day',
      startedAtMs: localTimestamp(2026, 8, 4, 8),
      workoutDurationMs: 20 * MINUTE_MS,
    })

    const model = buildCalendarActivityModel(
      [justOutside, lastDay, firstDay],
      referenceAtMs,
    )

    expect(model.startDateKey).toBe('2025-09-05')
    expect(model.endDateKey).toBe('2026-09-04')
    expect(model.days).toHaveLength(365)
    expect(model.days[0]?.dateKey).toBe('2025-09-05')
    expect(model.days.at(-1)?.dateKey).toBe('2026-09-04')
    expect(getDay(model, '2025-09-05').sessions).toEqual([firstDay])
    expect(getDay(model, '2026-09-04').sessions).toEqual([lastDay])
    expect(
      model.days.some((day) =>
        day.sessions.some(({ session }) => session.id === 'outside'),
      ),
    ).toBe(false)
  })

  it('handles leap-day rolling boundaries by local calendar date rather than fixed milliseconds', () => {
    const model = buildCalendarActivityModel([], localTimestamp(2025, 1, 28))

    expect(model.startDateKey).toBe('2024-02-29')
    expect(model.endDateKey).toBe('2025-02-28')
    expect(model.days).toHaveLength(366)
  })

  it('uses fixed duration levels that do not renormalize against visible history', () => {
    expect(CALENDAR_ACTIVITY_LEVEL_BOUNDARIES_MS).toEqual({
      level2: 40 * MINUTE_MS,
      level3: 60 * MINUTE_MS,
      level4: 80 * MINUTE_MS,
    })

    expect(getCalendarActivityLevel(0)).toBe(0)
    expect(getCalendarActivityLevel(1)).toBe(1)
    expect(getCalendarActivityLevel(39 * MINUTE_MS + 59_999)).toBe(1)
    expect(getCalendarActivityLevel(40 * MINUTE_MS)).toBe(2)
    expect(getCalendarActivityLevel(60 * MINUTE_MS)).toBe(3)
    expect(getCalendarActivityLevel(80 * MINUTE_MS)).toBe(4)
    expect(getCalendarActivityLevel(5 * 60 * MINUTE_MS)).toBe(4)

    const referenceAtMs = localTimestamp(2026, 8, 4)
    const target = completedSession({
      id: 'target',
      startedAtMs: localTimestamp(2026, 8, 3),
      workoutDurationMs: 35 * MINUTE_MS,
    })
    const outlier = completedSession({
      id: 'outlier',
      startedAtMs: localTimestamp(2026, 8, 2),
      workoutDurationMs: 5 * 60 * MINUTE_MS,
    })

    const targetLevel = getDay(
      buildCalendarActivityModel([target], referenceAtMs),
      '2026-09-03',
    ).level
    const targetLevelWithOutlier = getDay(
      buildCalendarActivityModel([outlier, target], referenceAtMs),
      '2026-09-03',
    ).level

    expect(targetLevel).toBe(1)
    expect(targetLevelWithOutlier).toBe(targetLevel)
  })

  it('exposes each day underlying sessions in deterministic newest-first order', () => {
    const referenceAtMs = localTimestamp(2026, 8, 4)
    const early = completedSession({
      id: 'early',
      startedAtMs: localTimestamp(2026, 8, 4, 7),
      workoutDurationMs: 20 * MINUTE_MS,
    })
    const late = completedSession({
      id: 'late',
      startedAtMs: localTimestamp(2026, 8, 4, 18),
      workoutDurationMs: 20 * MINUTE_MS,
    })

    const day = getDay(
      buildCalendarActivityModel([early, late], referenceAtMs),
      '2026-09-04',
    )

    expect(day.sessions.map(({ session }) => session.id)).toEqual([
      'late',
      'early',
    ])
  })
})
