<script lang="ts">
  import { onMount } from 'svelte'
  import type { LocalData } from '../../data/localData.svelte'
  import type { AppSettings } from '../../../storage/settingsStorage'
  import Button from '../../../shared/ui/Button.svelte'
  import { BackupTasks } from '../../data/backupTasks.svelte'
  import { preferences } from '../preferences.svelte'
  import RestTargetForm from './RestTargetForm.svelte'
  import SettingsRow from './SettingsRow.svelte'
  import SwitchRow from './SwitchRow.svelte'
  import './settings.css'

  let { data }: { data: LocalData } = $props()

  // svelte-ignore state_referenced_locally
  const backups = new BackupTasks(data)
  const settings = $derived(preferences.settings)

  let title: HTMLElement
  let saveError = $state<string | null>(null)

  onMount(() => title.focus())

  function save(
    changes: Partial<AppSettings>,
    failureMessage = 'Unable to save workout settings. Try again.',
  ) {
    try {
      preferences.update(changes)
      saveError = null
      return true
    } catch {
      saveError = failureMessage
      return false
    }
  }
</script>

<section aria-labelledby="settings-title" class="min-w-0">
  <header data-page-top>
    <h1 bind:this={title} id="settings-title" tabindex="-1">Settings</h1>
  </header>

  {#if saveError}
    <p data-settings-error role="alert">{saveError}</p>
  {/if}

  <fieldset
    aria-label="Settings controls"
    data-settings
    disabled={data.replacing}
  >
    <section aria-labelledby="rest-target-title" data-rest-target>
      <RestTargetForm
        save={(defaultRestDurationMs) => save({ defaultRestDurationMs })}
      />
    </section>

    <div data-settings-groups>
      <section>
        <h2>Alerts</h2>
        <SwitchRow
          id="rest-end-alert"
          checked={settings.restSoundEnabled}
          description="Play a sound when your rest is over."
          onchange={() =>
            save({ restSoundEnabled: !settings.restSoundEnabled })}
          title="Rest-end alert"
        />
        <SwitchRow
          id="repeat-alert"
          checked={settings.repeatRestAlertEnabled}
          description={settings.restSoundEnabled
            ? 'Keep playing it until you stop it or do the next set.'
            : 'Turn on Rest-end alert to enable repeating alerts.'}
          disabled={!settings.restSoundEnabled}
          onchange={() =>
            save({ repeatRestAlertEnabled: !settings.repeatRestAlertEnabled })}
          title="Repeat alert"
        />
      </section>

      <section>
        <h2>Data and backup</h2>
        <p data-settings-note>
          Everything stays on this device, with no account and no cloud sync.
          Export a backup before you clear browser storage or switch devices.
        </p>

        {#if backups.feedback}
          {const { kind, title, message } = $derived(backups.feedback)}
          <div
            data-kind={kind}
            data-settings-feedback
            role={kind === 'error' ? 'alert' : 'status'}
          >
            <div class="min-w-0">
              <strong>{title}</strong>
              <p>{message}</p>
            </div>
            <Button
              class="flex-none"
              onclick={() => (backups.feedback = null)}
              size="small"
            >
              Dismiss
            </Button>
          </div>
        {/if}

        <SettingsRow
          id="export-backup"
          description="Download saved sessions and preferences as JSON."
          title="Export backup"
        >
          <Button
            aria-describedby="export-backup-description"
            disabled={backups.running !== null}
            onclick={() => backups.export()}
            size="small"
          >
            {backups.running === 'export' ? 'Exporting…' : 'Export'}
          </Button>
        </SettingsRow>
        <SettingsRow
          id="import-sessions"
          description="Add sessions from a backup and keep the ones you have."
          title="Import sessions"
        >
          <Button
            aria-describedby="import-sessions-description"
            disabled={backups.running !== null}
            onclick={() => backups.import()}
            size="small"
          >
            {backups.running === 'import' ? 'Importing…' : 'Import'}
          </Button>
        </SettingsRow>
      </section>

      <section>
        <h2>Safety and restore</h2>
        <SwitchRow
          id="confirm-actions"
          checked={settings.confirmLowRiskDestructiveActions}
          description="Ask before discarding a workout, undoing a set, or deleting a saved session."
          onchange={() =>
            save(
              {
                confirmLowRiskDestructiveActions:
                  !settings.confirmLowRiskDestructiveActions,
              },
              'Unable to save confirmation preference. Try again.',
            )}
          title="Confirm destructive actions"
        />
        <SettingsRow
          id="restore-backup"
          description="Replace all sessions and preferences, and any unfinished workout. It always asks first."
          title="Restore backup"
        >
          <Button
            aria-describedby="restore-backup-description"
            disabled={backups.running !== null}
            onclick={() => backups.restore()}
            size="small"
            variant="danger"
          >
            {backups.running === 'restore' ? 'Restoring…' : 'Restore'}
          </Button>
        </SettingsRow>
      </section>
    </div>
  </fieldset>
</section>
