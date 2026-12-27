<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { toast } from 'svelte-sonner'
  import { LocalData } from '../features/data/localData.svelte'
  import type { CompletedWorkoutState } from '../features/workout/model/workoutState'
  import RecordsPage from '../features/records/components/RecordsPage.svelte'
  import SavedSession from '../features/records/components/SavedSession.svelte'
  import SettingsPage from '../features/settings/components/SettingsPage.svelte'
  import { preferences } from '../features/settings/preferences.svelte'
  import WorkoutTimer from '../features/workout/components/WorkoutTimer.svelte'
  import Toaster from '../shared/ui/Toaster.svelte'
  import Tooltip from '../shared/ui/Tooltip.svelte'
  import { navigation } from './navigation.svelte'
  import { noticeRestEnd } from './restNotice.svelte'
  import AppShell from './shell/AppShell.svelte'
  import TimerPending from './TimerPending.svelte'

  const TIME_TO_UNDO_MS = 10_000

  const data = new LocalData()

  noticeRestEnd(() => data.runtime)

  onMount(() => {
    data.open()
    return () => void data.close()
  })

  // On a phone they would cover the Timer's buttons.
  $effect(() => {
    if (navigation.destination === 'timer') toast.dismiss()
  })

  // A change of settings reaches an alert that is already sounding.
  $effect(() => {
    const { runtime } = data
    const { restAlert } = preferences
    untrack(() => runtime?.updateRestAlert(restAlert))
  })

  async function deleteSession(session: CompletedWorkoutState) {
    await data.deleteSession(session.session.id)
    toast('Session deleted', {
      duration: TIME_TO_UNDO_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          data.undeleteSession(session).catch(() => {
            toast.error('Unable to bring the session back')
          })
        },
      },
    })
  }
</script>

<AppShell disabled={data.replacing} workout={data.runtime?.state}>
  <!-- Settings opens over the page, which keeps its place meanwhile. -->
  <div class={navigation.settingsOpen ? 'hidden' : 'contents'}>
    {#if navigation.savedSession}
      {const { sessionId, recordsOrigin } = $derived(navigation.savedSession)}
      {#key sessionId}
        <SavedSession
          cached={data.sessions.find(sessionId)}
          {deleteSession}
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
<Toaster />
