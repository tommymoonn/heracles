import { describe, expect, it } from 'vitest'

import { buildRecordsListItems } from './recordsList'

function completedSession({
  id,
  startedAtMs,
  finishedAtMs,
  accumulatedPauseMs = 0,
  rests = [],
}: {
  id: string
  startedAtMs: number
  finishedAtMs: number
  accumulatedPauseMs?: number
  rests?: readonly (number | null)[]
}) {
  return {
    status: 'completed' as const,
    finishedAtMs,
    session: {
      id,
      startedAtMs,
      accumulatedPauseMs,
      liveEventFloorAtMs: finishedAtMs,
      sets: rests.map((postSetIntervalMs, index) => ({
        id: `${id}-set-${index + 1}`,
        setNumber: index + 1,
        completedAtMs: startedAtMs + (index + 1) * 1_000,
        activeElapsedAtCompletionMs: (index + 1) * 1_000,
        restTargetMs: 90_000,
        postSetIntervalMs,
      })),
    },
  }
}

describe('buildRecordsListItems', () => {
  it('sorts completed sessions newest-first without depending on storage order', () => {
    const older = completedSession({
      id: 'older',
      startedAtMs: 10_000,
      finishedAtMs: 40_000,
    })
    const newest = completedSession({
      id: 'newest',
      startedAtMs: 80_000,
      finishedAtMs: 120_000,
    })
    const middle = completedSession({
      id: 'middle',
      startedAtMs: 50_000,
      finishedAtMs: 70_000,
    })

    expect(
      buildRecordsListItems([older, newest, middle]).map((row) => row.id),
    ).toEqual(['newest', 'middle', 'older'])
  })

  it('derives the timing-only row summary from completed session data', () => {
    const [row] = buildRecordsListItems([
      completedSession({
        id: 'summary',
        startedAtMs: 10_000,
        finishedAtMs: 80_000,
        accumulatedPauseMs: 10_000,
        rests: [15_000, 20_000, null],
      }),
    ])

    expect(row).toEqual({
      id: 'summary',
      startedAtMs: 10_000,
      workoutDurationMs: 60_000,
      setCount: 3,
      totalPostSetIntervalMs: 35_000,
    })
  })
})
