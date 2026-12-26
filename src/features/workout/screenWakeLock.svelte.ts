/**
 * Keeps the screen on while `isActive`. Browsers drop the lock whenever the
 * page is hidden, so it is taken again on return. Unsupported or refused
 * (battery saver, for one) means the screen sleeps as usual.
 * Call it while a component initializes; it lets go with the component.
 */
export function keepScreenOn(isActive: () => boolean) {
  const active = $derived(isActive())

  $effect(() => {
    if (!active || !('wakeLock' in navigator)) return

    let stopped = false
    let requesting = false
    let lock: WakeLockSentinel | null = null

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      if (requesting || (lock && !lock.released)) return

      requesting = true
      try {
        const next = await navigator.wakeLock.request('screen')
        if (stopped) void next.release()
        else lock = next
      } catch {
        // The timer works without it.
      } finally {
        requesting = false
      }
    }

    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  })
}
