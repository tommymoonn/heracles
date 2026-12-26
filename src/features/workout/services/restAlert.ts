import { RestAlertAudio } from './restAlertAudio'

const REPEAT_INTERVAL_MS = 3_500

export type RestAlertOptions = Readonly<{
  soundEnabled: boolean
  repeatEnabled: boolean
}>

/** Sounds when a rest is over: once per set, or until someone stops it. */
export class RestAlertService {
  readonly #audio = new RestAlertAudio()
  #activeSetId: string | null = null
  #notifiedSetId: string | null = null
  #stoppedSetId: string | null = null
  #repeat: ReturnType<typeof setInterval> | undefined

  get isRepeating() {
    return this.#repeat !== undefined
  }

  prime() {
    this.#audio.prime()
  }

  /** May be called again for the same set, when the settings change. */
  activate(setId: string, { soundEnabled, repeatEnabled }: RestAlertOptions) {
    if (this.#activeSetId !== setId) {
      this.stop()
      this.#activeSetId = setId
      if (this.#stoppedSetId !== setId) this.#stoppedSetId = null
    }

    if (this.#stoppedSetId === setId || !soundEnabled) {
      this.#silence()
      return
    }

    if (this.#notifiedSetId !== setId) {
      this.#audio.play()
      this.#notifiedSetId = setId
    }

    if (repeatEnabled) {
      this.#repeat ??= setInterval(() => this.#audio.play(), REPEAT_INTERVAL_MS)
    } else if (this.isRepeating) {
      this.#silence()
    }
  }

  stop() {
    if (this.#activeSetId === null) return
    this.#activeSetId = null
    this.#silence()
  }

  /** Stops it for good: the same set never sounds again. */
  stopManually(setId: string) {
    this.#stoppedSetId = setId
    this.#silence()
  }

  dispose() {
    this.stop()
    this.#audio.dispose()
  }

  #silence() {
    clearInterval(this.#repeat)
    this.#repeat = undefined
    this.#audio.stop()
  }
}
