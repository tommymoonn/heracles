import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useScreenWakeLock } from './useScreenWakeLock'

function fakeLock() {
  const lock = {
    released: false,
    release: vi.fn(async () => {
      lock.released = true
    }),
  }
  return lock
}

const settle = () => act(async () => undefined)

describe('useScreenWakeLock', () => {
  let locks: ReturnType<typeof fakeLock>[]
  const request = vi.fn(async () => {
    const lock = fakeLock()
    locks.push(lock)
    return lock
  })

  beforeEach(() => {
    locks = []
    request.mockClear()
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request },
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock')
  })

  it('holds one lock while active and releases it afterwards', async () => {
    const { rerender } = renderHook(({ active }) => useScreenWakeLock(active), {
      initialProps: { active: false },
    })
    expect(request).not.toHaveBeenCalled()

    rerender({ active: true })
    await settle()
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(request).toHaveBeenCalledExactlyOnceWith('screen')

    rerender({ active: false })
    expect(locks[0]?.release).toHaveBeenCalledOnce()
  })

  it('takes the lock again after the browser dropped it', async () => {
    renderHook(() => useScreenWakeLock(true))
    await settle()
    if (locks[0]) locks[0].released = true

    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('releases a lock that arrives after it stopped mattering', async () => {
    const { unmount } = renderHook(() => useScreenWakeLock(true))
    unmount()
    await settle()
    expect(locks[0]?.release).toHaveBeenCalledOnce()
  })

  it('carries on when the browser refuses', async () => {
    request.mockRejectedValueOnce(new Error('NotAllowedError'))
    expect(() => renderHook(() => useScreenWakeLock(true))).not.toThrow()
    await settle()
  })
})
