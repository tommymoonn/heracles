import { exportBackup } from '../data/backupExport'
import type { LocalData } from '../data/localData.svelte'

type Task = 'export' | 'import' | 'restore'

interface Feedback {
  kind: 'success' | 'error'
  title: string
  message: string
}

/** Exporting, importing, and restoring: one at a time, and how it went. */
export class BackupTasks {
  readonly #data: LocalData

  running = $state<Task | null>(null)
  feedback = $state.raw<Feedback | null>(null)

  constructor(data: LocalData) {
    this.#data = data
  }

  export() {
    return this.#run(
      'export',
      async () => {
        const { filename, sessionCount } = await exportBackup()
        this.#succeed(`Backup created: ${filename} · ${sessionCount} sessions`)
      },
      () => this.#fail('Unable to create backup. Try again.'),
    )
  }

  import() {
    return this.#run(
      'import',
      async () => {
        const result = await this.#data.importBackup()
        if (!result) return
        this.#succeed(
          [
            'Import complete',
            '',
            `${result.addedSessionIds.length} sessions added`,
            `${result.duplicateSessionIds.length} duplicates skipped`,
            `${result.conflictSessionIds.length} conflicts left unchanged`,
          ].join('\n'),
        )
      },
      () => this.#fail('Unable to import backup. Try again.'),
    )
  }

  restore() {
    return this.#run(
      'restore',
      async () => {
        if (await this.#data.restoreBackup()) location.reload()
      },
      () => {
        if (this.#data.replacing) {
          // Its writers are stopped for good. The data is as it was.
          this.#fail(
            'Unable to restore backup. Reload to recover.',
            'Restore recovery required',
          )
          location.reload()
        } else {
          this.#fail(
            'Unable to restore backup. Try again.',
            'Restore could not be completed',
          )
        }
      },
    )
  }

  async #run(task: Task, work: () => Promise<void>, onfailure: () => void) {
    this.running = task
    this.feedback = null
    try {
      await work()
    } catch {
      onfailure()
    } finally {
      // A restore under way ends with a reload, never with another task.
      if (!this.#data.replacing) this.running = null
    }
  }

  #succeed(message: string) {
    this.feedback = { kind: 'success', title: 'Backup result', message }
  }

  #fail(message: string, title = 'Backup could not be processed') {
    this.feedback = { kind: 'error', title, message }
  }
}
