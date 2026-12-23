import type { ReactNode } from 'react'

import type { RecordsListItem } from '../model/recordsList'

const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' })
const monthAndYear = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
})

/** "9h 40m" / "48m": a month's total at a glance. */
function formatTotal(durationMs: number) {
  const minutes = Math.round(durationMs / 60_000)
  const hours = Math.floor(minutes / 60)
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function summarize(rows: readonly RecordsListItem[], year: number | null) {
  const count =
    rows.length === 0
      ? 'No sessions'
      : `${rows.length} ${rows.length === 1 ? 'session' : 'sessions'}`
  const total = rows.reduce((sum, row) => sum + row.workoutDurationMs, 0)
  return [
    year === null ? count : `${count} in ${year}`,
    ...(rows.length > 0 ? [formatTotal(total)] : []),
  ].join(', ')
}

export type MonthHeadingProps = Readonly<{
  /** Any moment in the month. */
  month: number | Date
  /** Now: the year is only written out when it is not this one. */
  referenceTimestampMs: number
  rows: readonly RecordsListItem[]
  controls?: ReactNode
}>

/** The month as the one large figure on Records, and what it adds up to. */
export function MonthHeading({
  month,
  referenceTimestampMs,
  rows,
  controls,
}: MonthHeadingProps) {
  const year = new Date(month).getFullYear()
  const thisYear = new Date(referenceTimestampMs).getFullYear()

  return (
    <div data-month-heading>
      <h2 data-month-name>
        <span className="sr-only">{monthAndYear.format(month)}</span>
        <span aria-hidden="true">{monthName.format(month)}</span>
      </h2>
      <div data-month-line>
        <p>{summarize(rows, year === thisYear ? null : year)}</p>
        {controls}
      </div>
    </div>
  )
}
