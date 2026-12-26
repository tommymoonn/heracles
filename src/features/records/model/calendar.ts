import type { RecordsListItem } from './recordsList'

const MINUTE_MS = 60_000
/** A day's workout time from which each tint starts, lightest first. */
const LEVELS_FROM_MS = [1, 40 * MINUTE_MS, 60 * MINUTE_MS, 80 * MINUTE_MS]

export type CalendarDay = Readonly<{
  rows: readonly RecordsListItem[]
  workoutDurationMs: number
  /** 0 to 4: how strongly the day is tinted. */
  level: number
}>

export const EMPTY_DAY: CalendarDay = {
  rows: [],
  workoutDurationMs: 0,
  level: 0,
}

/** A local day as `2026-01-15`: it sorts, and history entries hold on to it. */
export function dateKeyOf(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Noon, so that no change of clocks can move it to another day. */
export function dateFromKey(dateKey: string) {
  const [year = 0, month = 1, day = 1] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

/** Months counted from year 0, so that they can be added to and compared. */
export function monthOf(date: Date) {
  return date.getFullYear() * 12 + date.getMonth()
}

export function firstDayOf(month: number) {
  return new Date(Math.floor(month / 12), month % 12, 1, 12)
}

export function groupByDay(rows: readonly RecordsListItem[]) {
  const days = new Map<string, CalendarDay>()
  for (const row of rows) {
    const key = dateKeyOf(new Date(row.startedAtMs))
    const day = days.get(key) ?? EMPTY_DAY
    const workoutDurationMs = day.workoutDurationMs + row.workoutDurationMs
    days.set(key, {
      rows: [...day.rows, row],
      workoutDurationMs,
      level: LEVELS_FROM_MS.filter((from) => workoutDurationMs >= from).length,
    })
  }
  return days
}

/** Six weeks from the Monday on or before the 1st, whatever the month. */
export function weeksOf(month: number) {
  const first = firstDayOf(month)
  const daysBefore = (first.getDay() + 6) % 7
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = new Date(first)
      date.setDate(1 - daysBefore + week * 7 + weekday)
      return date
    }),
  )
}
