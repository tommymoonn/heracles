import { toast } from 'svelte-sonner'
import { plural } from '../../shared/lib/plural'
import { exportBackup } from './backup'
import type { LocalData } from './localData.svelte'

type Task = 'export' | 'import' | 'restore'

/** Exporting, importing, and restoring: one at a time, and how it went. */
export class BackupTasks {
  readonly #data: LocalData

  running = $state<Task | null>(null)

  constructor(data: LocalData) {
    this.#data = data
  }

  export() {
    return this.#run('export', 'Unable to create a backup', async () => {
      const { filename, sessionCount, unreadable } = await exportBackup()
      toast.success(`Backup of ${plural(sessionCount, 'session')} saved`, {
        description: unreadable
          ? `${plural(unreadable, 'session')} could not be read and was left out`
          : filename,
      })
    })
  }

  import() {
    return this.#run('import', 'Unable to import that file', async () => {
      const result = await this.#data.importBackup()
      if (!result) return
      const { added, duplicates, conflicts } = result
      const kept = [
        duplicates && `${duplicates} already here`,
        conflicts && `${plural(conflicts, 'conflict')} left unchanged`,
      ].filter(Boolean)
      toast.success(`${plural(added, 'session')} added`, {
        ...(kept.length > 0 && { description: kept.join(', ') }),
      })
    })
  }

  restore() {
    return this.#run('restore', 'Unable to restore that backup', async () => {
      if (await this.#data.restoreBackup()) location.reload()
    })
  }

  async #run(task: Task, failure: string, work: () => Promise<void>) {
    this.running = task
    try {
      await work()
    } catch {
      toast.error(failure, { description: 'Your saved data has not changed' })
    } finally {
      // A restore that worked ends with a reload, never with another task.
      if (!this.#data.replacing) this.running = null
    }
  }
}
