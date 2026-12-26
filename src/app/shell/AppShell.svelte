<script lang="ts">
  import { flushSync, onMount, type Snippet } from 'svelte'
  import { MediaQuery } from 'svelte/reactivity'
  import { preferences } from '../../features/settings/preferences.svelte'
  import type { WorkoutState } from '../../features/workout/model/workoutState'
  import { describeWorkoutStatus } from '../../features/workout/model/workoutStatus'
  import { createWorkoutClock } from '../../features/workout/workoutClock.svelte'
  import Icon from '../../shared/ui/Icon.svelte'
  import { tip } from '../../shared/ui/tips.svelte'
  import { navigation } from '../navigation.svelte'
  import BrandMark from './BrandMark.svelte'
  import PrimaryTabs from './PrimaryTabs.svelte'
  import WorkoutIndicator from './WorkoutIndicator.svelte'

  interface Props {
    workout: WorkoutState | undefined
    /** Nothing may be left halfway while a restore replaces the data. */
    disabled: boolean
    children: Snippet
  }

  let { workout, disabled, children }: Props = $props()

  // Below the mobile breakpoint these buttons sit in the bottom bar with their
  // names written out, so a tooltip would only repeat them.
  const bottomNavigation = new MediaQuery('(max-width: 600px)')
  const clock = createWorkoutClock(() => workout)

  let main: HTMLElement
  let tabs: PrimaryTabs
  let settingsButton: HTMLButtonElement
  let themeError = $state(false)

  const destination = $derived(navigation.destination)
  const status = $derived(
    workout ? describeWorkoutStatus(workout, clock.now) : null,
  )
  // On Timer the stage already shows the live state; the header would repeat it.
  const headerStatus = $derived(destination === 'timer' ? null : status)
  const nextTheme = $derived(preferences.theme === 'dark' ? 'light' : 'dark')

  // The Timer gives up the reserved scrollbar gutter so its clay can reach the
  // edge; the shell pads by the same width so nothing moves between pages.
  onMount(() => {
    const probe = document.createElement('div')
    probe.style.cssText =
      'position:absolute;visibility:hidden;width:50px;height:50px;overflow:scroll'
    document.body.append(probe)
    document.documentElement.style.setProperty(
      '--scrollbar-width',
      `${probe.offsetWidth - probe.clientWidth}px`,
    )
    probe.remove()
  })

  // Settings takes the focus with it when it closes, by whatever way.
  let wasSettings = false
  $effect(() => {
    const isSettings = destination === 'settings'
    if (
      wasSettings &&
      !isSettings &&
      document.activeElement === document.body
    ) {
      settingsButton.focus({ preventScroll: true })
    }
    wasSettings = isSettings
  })

  function goTo(open: () => void) {
    window.scrollTo(0, 0)
    open()
  }

  const openTimer = () => goTo(() => navigation.openTimer())

  function toggleTheme() {
    try {
      preferences.update({ theme: nextTheme })
      themeError = false
    } catch {
      themeError = true
    }
  }
</script>

<svelte:head>
  <!-- A live countdown, so rest stays visible from another tab or app. -->
  <title>{status ? `${status.text} · Heracles` : 'Heracles'}</title>
</svelte:head>

<div
  class="isolate flex min-h-dvh flex-col bg-canvas text-text antialiased"
  data-app-shell
  data-destination={destination}
>
  <a
    class="sr-only fixed top-2 left-2 z-[90] bg-action px-3 py-2 text-on-action focus:not-sr-only focus:outline-2 focus:outline-focus focus:outline-offset-2"
    href="#main"
    onclick={(event) => {
      // Followed, it would be an address, and lead to the Timer.
      event.preventDefault()
      main.focus()
    }}
  >
    Skip to content
  </a>

  <header
    class="relative z-10 h-[66px] shrink-0 border-b border-line bg-top tablet-down:h-[60px] mobile-down:h-[54px]"
  >
    <div
      class="mx-auto flex h-full w-[calc(100%-48px)] max-w-[1144px] items-center gap-[40px] wide-down:gap-[28px] tablet-down:w-[calc(100%-40px)] tablet-down:gap-4 mobile-down:w-[calc(100%-32px)] mobile-down:gap-[10px]"
    >
      <button
        aria-label="Heracles, Timer"
        class="inline-flex h-9 flex-none items-center rounded-control border-0 bg-transparent p-0 text-[14px] font-semibold tracking-[0.08em] text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[2px] pointer-coarse:h-11"
        data-brand
        {disabled}
        onclick={openTimer}
        type="button"
      >
        <span class="inline-flex items-center gap-[11px]" data-brand-lockup>
          <BrandMark />
          <span>HERACLES</span>
        </span>
      </button>

      <PrimaryTabs
        bind:this={tabs}
        {destination}
        {disabled}
        onopenrecords={() => goTo(() => navigation.openRecords())}
        onopentimer={openTimer}
        workoutUnderWay={status !== null}
      >
        <div class="contents" data-tip-group="bottom">
          <WorkoutIndicator
            {disabled}
            onreturn={() => {
              flushSync(openTimer)
              tabs.focusTimer()
            }}
            status={headerStatus}
          />

          <div class="flex items-center gap-1 mobile-down:contents">
            <button
              aria-label="Switch to {nextTheme} theme"
              class="press inline-flex size-[40px] flex-none items-center justify-center rounded-control text-muted hover:bg-raised hover:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:opacity-[0.48] motion-reduce:transition-none pointer-coarse:size-[44px] mobile-down:h-full mobile-down:min-w-0 mobile-down:flex-1 mobile-down:flex-col mobile-down:gap-1 mobile-down:rounded-none mobile-down:text-[12px] mobile-down:font-semibold"
              {disabled}
              onclick={toggleTheme}
              type="button"
              {@attach tip(() =>
                bottomNavigation.current
                  ? null
                  : { label: `Switch to ${nextTheme} theme` },
              )}
            >
              <Icon name={nextTheme === 'light' ? 'sun' : 'moon'} size={18} />
              <span class="hidden mobile-down:inline">Theme</span>
            </button>
            <button
              bind:this={settingsButton}
              aria-current={destination === 'settings' ? 'page' : undefined}
              aria-label="Settings"
              class="press inline-flex size-[40px] min-w-[40px] flex-none items-center justify-center self-center rounded-control border border-transparent bg-transparent text-muted hover:bg-raised hover:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48] aria-[current=page]:bg-raised aria-[current=page]:text-text motion-reduce:transition-none mobile-down:h-full mobile-down:min-w-0 mobile-down:flex-1 mobile-down:flex-col mobile-down:gap-1 mobile-down:rounded-none mobile-down:text-[12px] mobile-down:font-semibold mobile-down:aria-[current=page]:bg-transparent [@media(hover:none)_and_(pointer:coarse)_and_(min-width:601px)]:size-[44px]"
              {disabled}
              onclick={() => goTo(() => navigation.openSettings())}
              type="button"
              {@attach tip(() =>
                bottomNavigation.current || destination === 'settings'
                  ? null
                  : { label: 'Settings' },
              )}
            >
              <Icon class="size-[18px] flex-none" name="settings" size={18} />
              <span class="hidden mobile-down:inline">Settings</span>
            </button>
          </div>
        </div>
      </PrimaryTabs>

      <span
        aria-hidden={!headerStatus}
        class={[
          'ml-auto hidden w-[90px] min-w-[90px] flex-none overflow-hidden text-right font-mono text-[12px] font-semibold text-warn tabular-nums mobile-down:block',
          { invisible: !headerStatus },
        ]}
      >
        {headerStatus?.shortText}
      </span>
    </div>
    {#if themeError}
      <p
        class="absolute top-full right-4 rounded-control border border-line bg-surface p-3 text-sm"
        role="alert"
      >
        Unable to save theme preference. Try again.
      </p>
    {/if}
  </header>

  <main
    bind:this={main}
    class="mx-auto w-[calc(100%-48px)] max-w-[1144px] min-w-0 flex-1 pt-[38px] pb-[72px] tablet-down:w-[calc(100%-40px)] tablet-down:pt-[28px] mobile-down:w-[calc(100%-32px)] mobile-down:pt-5 mobile-down:pb-[calc(90px+env(safe-area-inset-bottom))] short-tablet:pb-[calc(96px+env(safe-area-inset-bottom))]"
    id="main"
    tabindex="-1"
  >
    {@render children()}
  </main>
</div>
