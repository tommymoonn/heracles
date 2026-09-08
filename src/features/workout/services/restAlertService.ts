import { BrowserRestAlertAudio } from './browserRestAlertAudio'

export const REST_ALERT_REPEAT_INTERVAL_MS = 3_500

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
  stopManually: (key: string) => void
  isRepeating: (key: string) => boolean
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

export class RestAlertService implements RestAlertServiceContract {
  private activeKey: string | null = null
  private notifiedKey: string | null = null
  private stoppedKey: string | null = null
  private repeatHandle: unknown = null
  private repeatGeneration = 0
  private disposed = false

  constructor(
    private readonly audio: RestAlertAudioOutput = new BrowserRestAlertAudio(),
    private readonly scheduler: RestAlertScheduler = intervalScheduler,
  ) {}

  prime() {
    if (!this.disposed) this.audio.prime()
  }

  activate(key: string, options: RestAlertOptions) {
    if (this.disposed) return
    if (this.activeKey !== key) {
      this.stop()
      this.activeKey = key
      if (this.stoppedKey !== key) this.stoppedKey = null
    }

    if (this.stoppedKey === key || !options.soundEnabled) {
      this.cancelRepeat()
      this.audio.stop()
      return
    }

    if (this.notifiedKey !== key) {
      this.audio.play()
      this.notifiedKey = key
    }

    if (options.repeatEnabled && this.repeatHandle === null) {
      const generation = this.repeatGeneration
      this.repeatHandle = this.scheduler.schedule(() => {
        if (generation === this.repeatGeneration && this.isRepeating(key)) {
          this.audio.play()
        }
      }, REST_ALERT_REPEAT_INTERVAL_MS)
    } else if (!options.repeatEnabled) {
      const wasRepeating = this.repeatHandle !== null
      this.cancelRepeat()
      if (wasRepeating) this.audio.stop()
    }
  }

  isRepeating(key: string) {
    return (
      !this.disposed &&
      this.activeKey === key &&
      this.stoppedKey !== key &&
      this.repeatHandle !== null
    )
  }

  stop() {
    this.activeKey = null
    this.cancelRepeat()
    this.audio.stop()
  }

  stopManually(key: string) {
    if (this.activeKey !== key || this.disposed) return
    this.stoppedKey = key
    this.stop()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stop()
    this.audio.dispose()
  }

  private cancelRepeat() {
    this.repeatGeneration++
    if (this.repeatHandle === null) return
    this.scheduler.cancel(this.repeatHandle)
    this.repeatHandle = null
  }
}
