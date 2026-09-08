import { describe, expect, it, vi } from 'vitest'

import {
  RestAlertService,
  type RestAlertAudioOutput,
  type RestAlertScheduler,
} from './restAlertService'

function createHarness() {
  const audio: RestAlertAudioOutput = {
    prime: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
    dispose: vi.fn(),
  }
  let scheduled: (() => void) | null = null
  const scheduler: RestAlertScheduler = {
    schedule: vi.fn((callback) => {
      scheduled = callback
      return 'repeat-handle'
    }),
    cancel: vi.fn(),
  }
  const service = new RestAlertService(audio, scheduler)

  return { audio, scheduler, service, repeat: () => scheduled?.() }
}

describe('RestAlertService', () => {
  it('fires one sound when a rest alert becomes active and does not duplicate it on resync', () => {
    const { audio, service } = createHarness()

    service.activate('set-1', { soundEnabled: true, repeatEnabled: false })
    service.activate('set-1', { soundEnabled: true, repeatEnabled: false })

    expect(audio.play).toHaveBeenCalledTimes(1)
  })

  it('stays silent when sound is disabled even if repeat is enabled', () => {
    const { audio, scheduler, service } = createHarness()

    service.activate('set-1', { soundEnabled: false, repeatEnabled: true })

    expect(audio.play).not.toHaveBeenCalled()
    expect(scheduler.schedule).not.toHaveBeenCalled()
  })

  it('repeats only while the same rest alert remains active', () => {
    const { audio, scheduler, service, repeat } = createHarness()

    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    expect(scheduler.schedule).toHaveBeenCalledWith(expect.any(Function), 3_500)

    repeat()
    expect(audio.play).toHaveBeenCalledTimes(2)

    service.stop()
    repeat()
    expect(audio.play).toHaveBeenCalledTimes(2)
    expect(scheduler.cancel).toHaveBeenCalledWith('repeat-handle')
  })

  it('cancels immediately and keeps a manually stopped set silent across settings changes', () => {
    const { audio, scheduler, service, repeat } = createHarness()
    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    expect(service.isRepeating('set-1')).toBe(true)
    service.stopManually('set-1')
    expect(service.isRepeating('set-1')).toBe(false)
    expect(scheduler.cancel).toHaveBeenCalledWith('repeat-handle')
    expect(audio.stop).toHaveBeenCalled()
    repeat()
    for (const soundEnabled of [false, true]) {
      for (const repeatEnabled of [false, true]) {
        service.activate('set-1', { soundEnabled, repeatEnabled })
        expect(service.isRepeating('set-1')).toBe(false)
      }
    }
    expect(audio.play).toHaveBeenCalledTimes(1)
    service.activate('set-2', { soundEnabled: true, repeatEnabled: true })
    expect(service.isRepeating('set-2')).toBe(true)
    repeat()
    expect(audio.play).toHaveBeenCalledTimes(3)
  })

  it('does not report a persistent alert for a one-shot chime', () => {
    const { service, audio, scheduler } = createHarness()
    service.activate('set-1', { soundEnabled: true, repeatEnabled: false })
    expect(audio.play).toHaveBeenCalledOnce()
    expect(service.isRepeating('set-1')).toBe(false)
    expect(scheduler.schedule).not.toHaveBeenCalled()
  })

  it('rejects a cancelled callback even after the same set starts repeating again', () => {
    const { service, scheduler, audio } = createHarness()
    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    const staleRepeat = vi.mocked(scheduler.schedule).mock.calls[0]?.[0]
    if (!staleRepeat) throw new Error('Expected a scheduled repeat')
    service.activate('set-1', { soundEnabled: false, repeatEnabled: true })
    expect(audio.stop).toHaveBeenCalled()
    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    staleRepeat()
    expect(audio.play).toHaveBeenCalledTimes(1)
  })

  it('disposes audio and scheduling permanently', () => {
    const { service, scheduler, audio, repeat } = createHarness()
    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    service.dispose()
    repeat()
    service.activate('set-2', { soundEnabled: true, repeatEnabled: true })
    service.prime()
    service.dispose()
    expect(service.isRepeating('set-1')).toBe(false)
    expect(audio.play).toHaveBeenCalledTimes(1)
    expect(audio.dispose).toHaveBeenCalledOnce()
    expect(audio.prime).not.toHaveBeenCalled()
    expect(scheduler.cancel).toHaveBeenCalledOnce()
  })

  it('stays dismissed for the current alert but permits the next rest to alert', () => {
    const { audio, service } = createHarness()

    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    service.stopManually('set-1')
    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    expect(audio.play).toHaveBeenCalledTimes(1)

    service.activate('set-2', { soundEnabled: true, repeatEnabled: false })
    expect(audio.play).toHaveBeenCalledTimes(2)
  })

  it('primes browser audio separately from target playback', () => {
    const { audio, service } = createHarness()

    service.prime()

    expect(audio.prime).toHaveBeenCalledTimes(1)
    expect(audio.play).not.toHaveBeenCalled()
  })
})
