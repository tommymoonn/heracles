import type { RestAlertAudioOutput } from './restAlertService'

const CHIME_FREQUENCIES_HZ = [660, 880, 1100]
const NOTE_SPACING_SECONDS = 0.22
const NOTE_DURATION_SECONDS = 0.18

export class BrowserRestAlertAudio implements RestAlertAudioOutput {
  private context: AudioContext | null = null
  private activeOscillators = new Set<OscillatorNode>()
  private generation = 0
  private disposed = false

  private getContext() {
    if (this.disposed || typeof AudioContext === 'undefined') return null
    if (this.context) return this.context
    try {
      this.context = new AudioContext()
      return this.context
    } catch {
      return null
    }
  }

  prime() {
    const context = this.getContext()
    if (context && context.state !== 'running') {
      void context.resume().catch(() => undefined)
    }
  }

  play() {
    this.stop()
    const context = this.getContext()
    if (!context) return
    const generation = this.generation
    const playChime = () => {
      if (this.disposed || generation !== this.generation) return
      const startAt = context.currentTime
      CHIME_FREQUENCIES_HZ.forEach((frequency, index) => {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        const noteStart = startAt + index * NOTE_SPACING_SECONDS
        const noteEnd = noteStart + NOTE_DURATION_SECONDS
        oscillator.type = 'sine'
        oscillator.frequency.value = frequency
        gain.gain.setValueAtTime(0.0001, noteStart)
        gain.gain.exponentialRampToValueAtTime(0.12, noteStart + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd)
        oscillator.connect(gain)
        gain.connect(context.destination)
        this.activeOscillators.add(oscillator)
        oscillator.addEventListener(
          'ended',
          () => {
            this.activeOscillators.delete(oscillator)
            oscillator.disconnect()
            gain.disconnect()
          },
          { once: true },
        )
        oscillator.start(noteStart)
        oscillator.stop(noteEnd)
      })
    }
    if (context.state === 'running') {
      playChime()
    } else {
      void context
        .resume()
        .then(playChime)
        .catch(() => undefined)
    }
  }

  stop() {
    this.generation++
    for (const oscillator of this.activeOscillators) {
      try {
        oscillator.stop()
      } catch {
        // A node can finish before its ended event is delivered.
      }
    }
    this.activeOscillators.clear()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stop()
    if (this.context) {
      void this.context.close().catch(() => undefined)
      this.context = null
    }
  }
}
