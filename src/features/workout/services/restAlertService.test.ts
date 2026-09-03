import { describe, expect, it, vi } from 'vitest'

import {
  RestAlertService,
  REST_ALERT_REPEAT_INTERVAL_MS,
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
    expect(scheduler.schedule).toHaveBeenCalledWith(
      expect.any(Function),
      REST_ALERT_REPEAT_INTERVAL_MS,
    )

    repeat()
    expect(audio.play).toHaveBeenCalledTimes(2)

    service.stop()
    repeat()
    expect(audio.play).toHaveBeenCalledTimes(2)
    expect(scheduler.cancel).toHaveBeenCalledWith('repeat-handle')
  })

  it('stays dismissed for the current alert but permits the next rest to alert', () => {
    const { audio, service } = createHarness()

    service.activate('set-1', { soundEnabled: true, repeatEnabled: true })
    service.dismiss('set-1')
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
