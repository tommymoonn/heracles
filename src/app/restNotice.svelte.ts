import { untrack } from 'svelte'
import { toast } from 'svelte-sonner'
import type { WorkoutRuntime } from '../features/workout/runtime/workoutRuntime.svelte'
import { navigation } from './navigation.svelte'

const REST_NOTICE = 'rest-over'

/**
 * Calls the user back when a rest ends while they are on another page. The
 * Timer says it itself, larger. It stays until it is answered: by a press, a
 * swipe, the next set, or going to the Timer.
 */
export function noticeRestEnd(runtime: () => WorkoutRuntime | null) {
  const setsDone = $derived.by(() => {
    const state = runtime()?.state
    return navigation.destination !== 'timer' &&
      state?.status === 'resting-overtime'
      ? state.session.sets.length
      : null
  })

  $effect(() => {
    if (setsDone === null) return
    const current = untrack(runtime)
    let answered = false
    toast(`Go, set ${setsDone + 1}`, {
      id: REST_NOTICE,
      class: 'notice-rest',
      description: 'Your rest is over',
      duration: Infinity,
      action: { label: 'Open Timer', onClick: () => navigation.openTimer() },
      ...(untrack(() => current?.alertRepeating) && {
        cancel: { label: 'Stop', onClick: () => current?.stopRestAlert() },
      }),
      onDismiss: () => {
        if (!answered) current?.stopRestAlert()
      },
    })
    return () => {
      answered = true
      toast.dismiss(REST_NOTICE)
    }
  })
}
