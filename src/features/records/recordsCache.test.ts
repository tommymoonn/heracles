import { describe, expect, it, vi } from 'vitest'

import type { CompletedWorkoutState } from '../workout'
import { RecordsCache } from './recordsCache'

function completed(id: string): CompletedWorkoutState {
  return {
    status: 'completed',
    finishedAtMs: 61_000,
    session: {
      id,
      startedAtMs: 1_000,
      accumulatedPauseMs: 0,
      liveEventFloorAtMs: 61_000,
      sets: [],
    },
  }
}

const ids = (cache: RecordsCache) =>
  cache.peek()?.map(({ session }) => session.id)

describe('RecordsCache', () => {
  it('has nothing to show until a read succeeds', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce([completed('a')])
    const cache = new RecordsCache(loader)

    await expect(cache.load()).rejects.toThrow('unavailable')
    expect(cache.peek()).toBeNull()
    // Without the rest of the history, one session would look like all of it.
    cache.add(completed('b'))
    expect(cache.peek()).toBeNull()

    await cache.load()
    expect(ids(cache)).toEqual(['a'])
    expect(cache.find('a')).toEqual(completed('a'))
  })

  it('follows sessions that are saved and deleted', async () => {
    const cache = new RecordsCache(async () => [completed('a')])
    await cache.load()

    cache.add(completed('b'))
    cache.add(completed('b'))
    expect(ids(cache)).toEqual(['a', 'b'])

    cache.remove('a')
    expect(ids(cache)).toEqual(['b'])
  })

  it('does not let a slow read bring back a deleted session', async () => {
    let finish!: (sessions: CompletedWorkoutState[]) => void
    const loader = vi
      .fn()
      .mockResolvedValueOnce([completed('a'), completed('b')])
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    const cache = new RecordsCache(loader)
    await cache.load()

    const slow = cache.load()
    cache.remove('a')
    finish([completed('a'), completed('b')])
    await slow
    expect(ids(cache)).toEqual(['b'])
  })
})
