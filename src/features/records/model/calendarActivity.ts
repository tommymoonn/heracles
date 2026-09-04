import {
  calculateActiveDurationMs,
  type CompletedWorkoutState,
} from '../../workout'

const MINUTE_MS = 60_000

export const CALENDAR_ACTIVITY_LEVEL_BOUNDARIES_MS = Object.freeze({
  level2: 40 * MINUTE_MS,
  level3: 60 * MINUTE_MS,
  level4: 80 * MINUTE_MS,
})

export type CalendarActivityLevel = 0 | 1 | 2 | 3 | 4

export type CalendarActivityDay = Readonly<{
  dateKey: string
  totalWorkoutDurationMs: number
  level: CalendarActivityLevel
  sessions: readonly CompletedWorkoutState[]
}>

export type CalendarActivityModel = Readonly<{
  startDateKey: string
  endDateKey: string
  days: readonly CalendarActivityDay[]
}>

type CivilDate = Readonly<{
  year: number
  month: number
  day: number
}>

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function addCivilDays(date: CivilDate, days: number): CivilDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days))

  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

function oneYearEarlierClamped(date: CivilDate): CivilDate {
  const year = date.year - 1

  return {
    year,
    month: date.month,
    day: Math.min(date.day, daysInMonth(year, date.month)),
  }
}

function localCivilDate(timestampMs: number): CivilDate {
  if (!Number.isFinite(timestampMs)) {
    throw new RangeError('Calendar reference timestamp must be finite')
  }

  const date = new Date(timestampMs)

  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  }
}

function formatDateKey(date: CivilDate) {
  const year = String(date.year).padStart(4, '0')
  const month = String(date.month).padStart(2, '0')
  const day = String(date.day).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function compareSessionsNewestFirst(
  left: CompletedWorkoutState,
  right: CompletedWorkoutState,
) {
  return (
    right.finishedAtMs - left.finishedAtMs ||
    right.session.startedAtMs - left.session.startedAtMs ||
    right.session.id.localeCompare(left.session.id)
  )
}

export function getCalendarActivityLevel(
  totalWorkoutDurationMs: number,
): CalendarActivityLevel {
  if (!Number.isFinite(totalWorkoutDurationMs) || totalWorkoutDurationMs < 0) {
    throw new RangeError(
      'Calendar workout duration must be finite and non-negative',
    )
  }

  if (totalWorkoutDurationMs === 0) {
    return 0
  }

  if (totalWorkoutDurationMs < CALENDAR_ACTIVITY_LEVEL_BOUNDARIES_MS.level2) {
    return 1
  }

  if (totalWorkoutDurationMs < CALENDAR_ACTIVITY_LEVEL_BOUNDARIES_MS.level3) {
    return 2
  }

  if (totalWorkoutDurationMs < CALENDAR_ACTIVITY_LEVEL_BOUNDARIES_MS.level4) {
    return 3
  }

  return 4
}

export function buildCalendarActivityModel(
  sessions: readonly CompletedWorkoutState[],
  referenceTimestampMs: number,
): CalendarActivityModel {
  const endDate = localCivilDate(referenceTimestampMs)
  const startDate = addCivilDays(oneYearEarlierClamped(endDate), 1)
  const startDateKey = formatDateKey(startDate)
  const endDateKey = formatDateKey(endDate)
  const sessionsByDate = new Map<string, CompletedWorkoutState[]>()

  for (const completed of sessions) {
    const dateKey = formatDateKey(localCivilDate(completed.session.startedAtMs))
    if (dateKey < startDateKey || dateKey > endDateKey) {
      continue
    }

    const grouped = sessionsByDate.get(dateKey)
    if (grouped) {
      grouped.push(completed)
    } else {
      sessionsByDate.set(dateKey, [completed])
    }
  }

  const days: CalendarActivityDay[] = []
  for (
    let date = startDate;
    formatDateKey(date) <= endDateKey;
    date = addCivilDays(date, 1)
  ) {
    const dateKey = formatDateKey(date)
    const daySessions = [...(sessionsByDate.get(dateKey) ?? [])].sort(
      compareSessionsNewestFirst,
    )
    const totalWorkoutDurationMs = daySessions.reduce(
      (total, completed) =>
        total +
        calculateActiveDurationMs(completed.session, completed.finishedAtMs),
      0,
    )

    days.push({
      dateKey,
      totalWorkoutDurationMs,
      level: getCalendarActivityLevel(totalWorkoutDurationMs),
      sessions: daySessions,
    })
  }

  return {
    startDateKey,
    endDateKey,
    days,
  }
}
