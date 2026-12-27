<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { LocalData } from '../features/data/localData.svelte'
  import RecordsPage from '../features/records/components/RecordsPage.svelte'
  import SavedSession from '../features/records/components/SavedSession.svelte'
  import SettingsPage from '../features/settings/components/SettingsPage.svelte'
  import { preferences } from '../features/settings/preferences.svelte'
  import WorkoutTimer from '../features/workout/components/WorkoutTimer.svelte'
  import Tooltip from '../shared/ui/Tooltip.svelte'
  import { navigation } from './navigation.svelte'
  import AppShell from './shell/AppShell.svelte'
  import TimerPending from './TimerPending.svelte'

  const data = new LocalData()

  onMount(() => {
    data.open()
    return () => void data.close()
  })

  // A change of settings reaches an alert that is already sounding.
  $effect(() => {
    const { runtime } = data
    const { restAlert } = preferences
    untrack(() => runtime?.updateRestAlert(restAlert))
  })
</script>

<AppShell disabled={data.replacing} workout={data.runtime?.state}>
  <!-- Settings opens over the page, which keeps its place meanwhile. -->
  <div class={navigation.settingsOpen ? 'hidden' : 'contents'}>
    {#if navigation.savedSession}
      {const { sessionId, recordsOrigin } = $derived(navigation.savedSession)}
      {#key sessionId}
        <SavedSession
          cached={data.sessions.find(sessionId)}
          deleteSession={() => data.deleteSession(sessionId)}
          fromCalendar={recordsOrigin.representation === 'calendar'}
          onback={() => navigation.closeSession()}
          ondeleted={() => navigation.leaveDeletedSession()}
          {sessionId}
        />
      {/key}
    {:else if navigation.recordsOpen}
      <RecordsPage
        onopensession={(sessionId, origin) =>
          navigation.openSession(sessionId, origin)}
        onstartworkout={() => navigation.openTimer()}
        returnTo={navigation.recordsReturn}
        sessions={data.sessions}
        takeScroll={() => navigation.takeRecordsScroll()}
      />
    {:else if data.runtime}
      <WorkoutTimer
        onopensession={(sessionId) =>
          navigation.openSession(sessionId, { representation: 'list' })}
        runtime={data.runtime}
      />
    {:else}
      <TimerPending
        failed={data.failed}
        onretry={() => data.open()}
        ontakeover={() => data.open({ takeOver: true })}
        waiting={data.waiting}
      />
    {/if}
  </div>
  {#if navigation.settingsOpen}
    <SettingsPage {data} />
  {/if}
</AppShell>

<!-- Outside the shell, whose colors change with the rest clay. -->
<Tooltip />
