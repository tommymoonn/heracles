export const REST_ALERT_REPEAT_INTERVAL_MS = 10_000
const ALERT_FREQUENCY_HZ = 880
const ALERT_DURATION_SECONDS = 0.16

export type RestAlertOptions = Readonly<{
  soundEnabled: boolean
  repeatEnabled: boolean
}>

export type RestAlertAudioOutput = Readonly<{
  prime: () => void
  play: () => void
  stop: () => void
  dispose: () => void
}>

export type RestAlertScheduler = Readonly<{
  schedule: (callback: () => void, intervalMs: number) => unknown
  cancel: (handle: unknown) => void
}>

export type RestAlertServiceContract = Readonly<{
  prime: () => void
  activate: (key: string, options: RestAlertOptions) => void
  stop: () => void
  dismiss: (key: string) => void
  dispose: () => void
}>

const intervalScheduler: RestAlertScheduler = {
  schedule: (callback, intervalMs) =>
    globalThis.setInterval(callback, intervalMs),
  cancel: (handle) => {
    globalThis.clearInterval(
      handle as ReturnType<typeof globalThis.setInterval>,
    )
  },
}

class BrowserRestAlertAudio implements RestAlertAudioOutput {
  private context: AudioContext | null = null
  private activeOscillators = new Set<OscillatorNode>()

  private getContext() {
    if (this.context) {
      return this.context
    }

    if (typeof AudioContext === 'undefined') {
      return null
    }

    try {
      this.context = new AudioContext()
      return this.context
    } catch {
      return null
    }
  }

  prime() {
    const context = this.getContext()
    if (!context || context.state === 'running') {
      return
    }

    void context.resume().catch(() => undefined)
  }

  play() {
    const context = this.getContext()
    if (!context) {
      return
    }

    const playTone = () => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const startAt = context.currentTime
      const stopAt = startAt + ALERT_DURATION_SECONDS

      oscillator.type = 'sine'
      oscillator.frequency.value = ALERT_FREQUENCY_HZ
      gain.gain.setValueAtTime(0.0001, startAt)
      gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt)
      oscillator.connect(gain)
      gain.connect(context.destination)
      this.activeOscillators.add(oscillator)
      oscillator.addEventListener(
        'ended',
        () => this.activeOscillators.delete(oscillator),
        { once: true },
      )
      oscillator.start(startAt)
      oscillator.stop(stopAt)
    }

    if (context.state === 'running') {
      playTone()
      return
    }

    void context
      .resume()
      .then(() => playTone())
      .catch(() => undefined)
  }

  stop() {
    for (const oscillator of this.activeOscillators) {
      try {
        oscillator.stop()
      } catch {
        // The oscillator may already have completed between iteration and stop.
      }
    }
    this.activeOscillators.clear()
  }

  dispose() {
    this.stop()
    if (this.context) {
      void this.context.close().catch(() => undefined)
      this.context = null
    }
  }
}

export class RestAlertService implements RestAlertServiceContract {
  private activeKey: string | null = null
  private notifiedKey: string | null = null
  private dismissedKey: string | null = null
  private repeatHandle: unknown = null

  constructor(
    private readonly audio: RestAlertAudioOutput = new BrowserRestAlertAudio(),
    private readonly scheduler: RestAlertScheduler = intervalScheduler,
  ) {}

  prime() {
    this.audio.prime()
  }

  activate(key: string, options: RestAlertOptions) {
    if (this.activeKey !== key) {
      this.cancelRepeat()
      this.activeKey = key
    }

    if (this.dismissedKey === key || !options.soundEnabled) {
      this.cancelRepeat()
      return
    }

    if (this.notifiedKey !== key) {
      this.audio.play()
      this.notifiedKey = key
    }

    if (options.repeatEnabled && this.repeatHandle === null) {
      this.repeatHandle = this.scheduler.schedule(() => {
        if (this.activeKey === key && this.dismissedKey !== key) {
          this.audio.play()
        }
      }, REST_ALERT_REPEAT_INTERVAL_MS)
    } else if (!options.repeatEnabled) {
      this.cancelRepeat()
    }
  }

  stop() {
    this.activeKey = null
    this.cancelRepeat()
    this.audio.stop()
  }

  dismiss(key: string) {
    this.dismissedKey = key
    if (this.activeKey === key) {
      this.stop()
    }
  }

  dispose() {
    this.stop()
    this.audio.dispose()
  }

  private cancelRepeat() {
    if (this.repeatHandle === null) {
      return
    }
    this.scheduler.cancel(this.repeatHandle)
    this.repeatHandle = null
  }
}
