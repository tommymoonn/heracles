import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type { ThemePreferenceControllerContract } from '../../features/settings/themePreference'
import { LucideIcon } from '../../shared/ui'

import {
  ActiveWorkoutIndicator,
  type ActiveWorkoutPresentation,
} from './ActiveWorkoutIndicator'

export type AppPrimaryDestination = 'timer' | 'records'
export type AppShellDestination = AppPrimaryDestination | 'settings'

export interface AppShellProps {
  themeController: Pick<
    ThemePreferenceControllerContract,
    'getPreference' | 'setPreference'
  >
  children: ReactNode
  activeDestination: AppShellDestination
  activeWorkoutStatus?: ActiveWorkoutPresentation | null
  interactionDisabled?: boolean
  onNavigate: (destination: AppPrimaryDestination) => void
  onOpenSettings: () => void
}

export function AppShell({
  themeController,
  children,
  activeDestination,
  activeWorkoutStatus = null,
  interactionDisabled = false,
  onNavigate,
  onOpenSettings,
}: AppShellProps) {
  const [theme, setTheme] = useState(() => themeController.getPreference())
  const [themeError, setThemeError] = useState(false)
  const nextTheme = theme === 'dark' ? 'light' : 'dark'
  const toggleTheme = () => {
    try {
      themeController.setPreference(nextTheme)
      setTheme(nextTheme)
      setThemeError(false)
    } catch {
      setThemeError(true)
    }
  }
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null)
  const timerButtonRef = useRef<HTMLButtonElement | null>(null)
  const returnToTimerFocusRef = useRef(false)
  const previousDestinationRef = useRef(activeDestination)

  useLayoutEffect(() => {
    if (returnToTimerFocusRef.current && activeDestination === 'timer') {
      returnToTimerFocusRef.current = false
      settingsTriggerRef.current = null
      timerButtonRef.current?.focus({ preventScroll: true })
    } else if (
      previousDestinationRef.current === 'settings' &&
      activeDestination !== 'settings'
    ) {
      if (document.activeElement === document.body) {
        settingsTriggerRef.current?.focus({ preventScroll: true })
      }
      settingsTriggerRef.current = null
    }

    previousDestinationRef.current = activeDestination
  }, [activeDestination])

  // A live countdown in the tab title, so rest stays visible from another
  // tab or app switcher.
  const liveTitle = activeWorkoutStatus?.desktopText ?? null
  useEffect(() => {
    document.title = liveTitle ? `${liveTitle} · Heracles` : 'Heracles'
  }, [liveTitle])
  useEffect(
    () => () => {
      document.title = 'Heracles'
    },
    [],
  )

  // On Timer the stage already shows the live state; the header copy would
  // repeat it. It keeps its reserved width so the header never shifts.
  const showHeaderStatus =
    activeWorkoutStatus !== null && activeDestination !== 'timer'

  const resetPageScroll = () => {
    window.scrollTo(0, 0)
  }

  const navigate = (destination: AppPrimaryDestination) => {
    resetPageScroll()
    onNavigate(destination)
  }

  const openSettings = (trigger: HTMLButtonElement) => {
    settingsTriggerRef.current = trigger
    resetPageScroll()
    onOpenSettings()
  }

  const returnToTimer = () => {
    returnToTimerFocusRef.current = true
    navigate('timer')
  }

  const navigationItems = [
    { destination: 'timer', label: 'Timer', icon: 'timer' },
    { destination: 'records', label: 'Records', icon: 'list' },
  ] as const

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-text antialiased">
      <a
        className="sr-only fixed left-2 top-2 z-[90] bg-action px-3 py-2 text-on-action focus:not-sr-only focus:outline-2 focus:outline-focus focus:outline-offset-2"
        href="#main"
      >
        Skip to content
      </a>

      <header className="relative z-10 h-[66px] shrink-0 border-b border-line bg-top tablet-down:h-[60px] mobile-down:h-[54px]">
        <div className="mx-auto flex h-full w-[calc(100%-48px)] max-w-[1144px] items-center gap-[40px] wide-down:gap-[28px] tablet-down:gap-4 tablet-down:w-[calc(100%-40px)] mobile-down:w-[calc(100%-32px)] mobile-down:gap-[10px]">
          <button
            aria-label="Heracles, Timer"
            className="press inline-flex flex-none items-center gap-[11px] rounded-control border-0 bg-transparent p-0 text-[14px] font-semibold tracking-[0.08em] text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[4px]"
            disabled={interactionDisabled}
            onClick={() => navigate('timer')}
            type="button"
          >
            <img
              alt=""
              className="size-7 flex-none"
              src={`./favicon-${theme}.svg`}
            />
            <span>HERACLES</span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="flex h-full min-w-0 flex-1 items-stretch gap-[28px] tablet-down:gap-3 mobile-down:fixed mobile-down:inset-x-0 mobile-down:bottom-0 mobile-down:z-20 mobile-down:h-[calc(62px+env(safe-area-inset-bottom))] mobile-down:w-full mobile-down:flex-none mobile-down:items-stretch mobile-down:justify-center mobile-down:gap-0 mobile-down:border-t mobile-down:border-line mobile-down:bg-top mobile-down:pb-[env(safe-area-inset-bottom)]"
          >
            {navigationItems.map(({ destination, label, icon }) => {
              const selected = activeDestination === destination
              const hasWorkout = activeWorkoutStatus !== null

              return (
                <button
                  aria-current={selected ? 'page' : undefined}
                  className="relative inline-flex h-full items-center whitespace-nowrap border-b-2 border-transparent bg-transparent px-0 pt-[2px] text-[14px] font-medium text-muted press hover:text-text aria-[current=page]:border-text aria-[current=page]:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-3px] disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none mobile-down:flex-1 mobile-down:min-w-0 mobile-down:flex-col mobile-down:justify-center mobile-down:gap-1 mobile-down:border-0 mobile-down:px-2 mobile-down:pt-0 mobile-down:text-[12px] mobile-down:font-semibold"
                  disabled={interactionDisabled}
                  key={destination}
                  onClick={() => navigate(destination)}
                  ref={destination === 'timer' ? timerButtonRef : undefined}
                  type="button"
                >
                  <LucideIcon
                    className="hidden flex-none mobile-down:block"
                    name={icon}
                    size={19}
                  />
                  <span>{label}</span>
                  {destination === 'timer' && hasWorkout ? (
                    <span
                      aria-hidden="true"
                      className="absolute hidden size-[6px] rounded-full bg-warn mobile-down:block mobile-down:left-[calc(50%+14px)] mobile-down:top-[9px] forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]"
                    />
                  ) : null}
                </button>
              )
            })}

            <div className="flex-1 mobile-down:hidden" />

            <ActiveWorkoutIndicator
              disabled={interactionDisabled}
              onReturnToTimer={returnToTimer}
              returnToTimerEnabled={activeDestination !== 'timer'}
              status={showHeaderStatus ? activeWorkoutStatus : null}
            />

            <div className="flex items-center gap-1 mobile-down:contents">
              <button
                aria-label={`Switch to ${nextTheme} theme`}
                title={`Switch to ${nextTheme} theme`}
                className="press inline-flex size-10 flex-none items-center justify-center rounded-control text-muted hover:bg-raised hover:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:opacity-[0.48] motion-reduce:transition-none pointer-coarse:size-11 mobile-down:h-full mobile-down:min-w-0 mobile-down:flex-1 mobile-down:flex-col mobile-down:gap-1 mobile-down:rounded-none mobile-down:text-[12px] mobile-down:font-semibold"
                disabled={interactionDisabled}
                onClick={toggleTheme}
                type="button"
              >
                <LucideIcon
                  name={theme === 'dark' ? 'sun' : 'moon'}
                  size={18}
                />
                <span className="hidden mobile-down:inline">Theme</span>
              </button>
              <button
                aria-current={
                  activeDestination === 'settings' ? 'page' : undefined
                }
                aria-label="Settings"
                className="inline-flex size-[40px] min-w-[40px] flex-none self-center items-center justify-center rounded-control border border-transparent bg-transparent text-muted press hover:bg-raised hover:text-text aria-[current=page]:bg-raised aria-[current=page]:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none [@media(hover:none)_and_(pointer:coarse)_and_(min-width:601px)]:size-11 mobile-down:h-full mobile-down:min-w-0 mobile-down:flex-1 mobile-down:flex-col mobile-down:gap-1 mobile-down:rounded-none mobile-down:text-[12px] mobile-down:font-semibold"
                disabled={interactionDisabled}
                onClick={(event) => openSettings(event.currentTarget)}
                type="button"
              >
                <LucideIcon
                  className="size-[18px] flex-none"
                  name="settings"
                  size={18}
                />
                <span className="hidden mobile-down:inline">Settings</span>
              </button>
            </div>
          </nav>

          <span
            aria-hidden={!showHeaderStatus}
            className={`ml-auto hidden w-[90px] min-w-[90px] flex-none overflow-hidden text-right font-mono text-[12px] font-semibold tabular-nums text-warn mobile-down:block ${
              showHeaderStatus ? '' : 'invisible'
            }`}
          >
            {activeWorkoutStatus?.mobileText ?? 'Working'}
          </span>
        </div>
        {themeError ? (
          <p
            role="alert"
            className="absolute top-full right-4 rounded-control border border-line bg-surface p-3 text-sm"
          >
            Unable to save theme preference. Try again.
          </p>
        ) : null}
      </header>

      <main
        className="mx-auto w-[calc(100%-48px)] max-w-[1144px] min-w-0 flex-1 pb-[72px] pt-[38px] tablet-down:w-[calc(100%-40px)] tablet-down:pt-[28px] mobile-down:w-[calc(100%-32px)] mobile-down:pb-[calc(90px+env(safe-area-inset-bottom))] mobile-down:pt-5 short-tablet:pb-[calc(96px+env(safe-area-inset-bottom))]"
        id="main"
        tabIndex={-1}
      >
        {children}
      </main>
    </div>
  )
}
