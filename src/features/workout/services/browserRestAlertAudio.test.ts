import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrowserRestAlertAudio } from './browserRestAlertAudio'

function createContext(state = 'running') {
  const oscillators: ReturnType<typeof createOscillator>[] = []
  function createOscillator() {
    return {
      type: '',
      frequency: { value: 0 },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      addEventListener: vi.fn(),
    }
  }
  const context = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn(async (): Promise<void> => undefined),
    close: vi.fn(async () => undefined),
    createOscillator: vi.fn(() => {
      const oscillator = createOscillator()
      oscillators.push(oscillator)
      return oscillator
    }),
    createGain: vi.fn(() => ({
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
  }
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function () {
      return context
    }),
  )
  return { context, oscillators, audio: new BrowserRestAlertAudio() }
}

afterEach(() => vi.unstubAllGlobals())

describe('browser rest chime output', () => {
  it('schedules three distinct consecutive notes in less than one second and releases nodes', () => {
    const { context, oscillators, audio } = createContext()
    audio.play()
    expect(oscillators).toHaveLength(3)
    expect(new Set(oscillators.map((node) => node.frequency.value)).size).toBe(
      3,
    )
    let previousEnd = context.currentTime
    for (const [index, node] of oscillators.entries()) {
      const start: unknown = node.start.mock.calls[0]?.[0]
      const end: unknown = node.stop.mock.calls[0]?.[0]
      if (typeof start !== 'number' || typeof end !== 'number') {
        throw new Error('Expected scheduled note start and end')
      }
      expect(start).toBeGreaterThanOrEqual(previousEnd)
      expect(end).toBeGreaterThan(start)
      expect(end - context.currentTime).toBeLessThan(1)
      previousEnd = end
      const gainResult = context.createGain.mock.results[index]
      if (!gainResult) throw new Error('Expected one gain node per note')
      const gain = gainResult.value
      const peak = gain.gain.exponentialRampToValueAtTime.mock
        .calls[0]?.[0] as number
      expect(peak).toBeGreaterThan(0)
      expect(peak).toBeLessThanOrEqual(0.2)
      const ended = node.addEventListener.mock.calls[0]?.[1] as
        (() => void) | undefined
      if (!ended) throw new Error('Expected ended cleanup')
      ended()
      expect(node.disconnect).toHaveBeenCalledOnce()
      expect(gain.disconnect).toHaveBeenCalledOnce()
    }
    audio.stop()
    for (const node of oscillators) expect(node.stop).toHaveBeenCalledOnce()
  })

  it('stops every scheduled note including notes that have not started yet', () => {
    const { audio, oscillators } = createContext()
    audio.play()
    audio.stop()
    for (const node of oscillators) expect(node.stop).toHaveBeenLastCalledWith()
  })

  it.each(['stop', 'dispose'] as const)(
    'rejects delayed resume playback after %s',
    async (action) => {
      const { audio, context } = createContext('suspended')
      let resume!: () => void
      context.resume.mockReturnValue(
        new Promise<void>((resolve) => {
          resume = resolve
        }),
      )
      audio.play()
      audio[action]()
      resume()
      await Promise.resolve()
      expect(context.createOscillator).not.toHaveBeenCalled()
      if (action === 'dispose') {
        audio.play()
        audio.prime()
        audio.dispose()
        expect(context.close).toHaveBeenCalledOnce()
        expect(context.resume).toHaveBeenCalledOnce()
      }
    },
  )

  it('primes suspended audio without scheduling notes and tolerates rejected resume', async () => {
    const { audio, context } = createContext('suspended')
    context.resume.mockRejectedValue(new Error('Audio unavailable'))
    audio.prime()
    audio.play()
    await Promise.resolve()
    await Promise.resolve()
    expect(context.resume).toHaveBeenCalledTimes(2)
    expect(context.createOscillator).not.toHaveBeenCalled()
  })
})
