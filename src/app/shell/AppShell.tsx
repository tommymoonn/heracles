import { useRef, type ReactNode, type Ref } from 'react'

import {
  ActiveWorkoutIndicator,
  type ActiveWorkoutIndicatorSource,
} from './ActiveWorkoutIndicator'
import './AppShell.css'

export type AppPrimaryDestination = 'timer' | 'records'

export interface AppShellProps {
  children: ReactNode
  activeDestination: AppPrimaryDestination
  activeWorkout?: ActiveWorkoutIndicatorSource
  interactionDisabled?: boolean
  onNavigate: (destination: AppPrimaryDestination) => void
  onOpenSettings: () => void
  settingsButtonRef?: Ref<HTMLButtonElement>
}

export function AppShell({
  children,
  activeDestination,
  activeWorkout,
  interactionDisabled = false,
  onNavigate,
  onOpenSettings,
  settingsButtonRef,
}: AppShellProps) {
  const contentRef = useRef<HTMLElement>(null)

  const resetContentScroll = () => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0
    }
  }

  const navigate = (destination: AppPrimaryDestination) => {
    resetContentScroll()
    onNavigate(destination)
  }

  return (
    <div className="app-canvas">
      <div className="app-shell">
        <aside aria-label="Application" className="app-shell__chrome">
          <p className="app-brand">Heracles</p>
          <nav aria-label="Primary" className="app-shell__navigation">
            {(['timer', 'records'] as const).map((destination) => {
              const label = destination === 'timer' ? 'Timer' : 'Records'
              const selected = activeDestination === destination

              return (
                <button
                  aria-current={selected ? 'page' : undefined}
                  className="app-shell__navigation-item"
                  disabled={interactionDisabled}
                  key={destination}
                  onClick={() => navigate(destination)}
                  type="button"
                >
                  {label}
                </button>
              )
            })}
          </nav>
          {activeWorkout ? (
            <ActiveWorkoutIndicator
              {...activeWorkout}
              disabled={interactionDisabled}
              onReturnToTimer={() => navigate('timer')}
            />
          ) : null}
          <button
            aria-label="Settings"
            className="app-shell__settings-button"
            disabled={interactionDisabled}
            onClick={() => {
              resetContentScroll()
              onOpenSettings()
            }}
            ref={settingsButtonRef}
            type="button"
          >
            <span aria-hidden="true" className="app-shell__settings-glyph">
              ⚙
            </span>
            <span className="app-shell__settings-label">Settings</span>
          </button>
        </aside>
        <main className="app-shell__content" ref={contentRef}>
          {children}
        </main>
      </div>
    </div>
  )
}
