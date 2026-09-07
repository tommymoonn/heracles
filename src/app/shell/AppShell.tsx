import { useRef, type ReactNode, type Ref } from 'react'

import { IconButton } from '../../shared/ui'

import './AppShell.css'

export type AppPrimaryDestination = 'timer' | 'records'

export interface AppShellProps {
  children: ReactNode
  activeDestination: AppPrimaryDestination
  interactionDisabled?: boolean
  onNavigate: (destination: AppPrimaryDestination) => void
  onOpenSettings: () => void
  settingsButtonRef?: Ref<HTMLButtonElement>
}

export function AppShell({
  children,
  activeDestination,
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

  return (
    <div className="app-canvas">
      <div className="app-shell">
        <header className="app-shell__header">
          <p className="app-brand">Heracles</p>
          <div className="app-shell__header-actions">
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
                    onClick={() => {
                      resetContentScroll()
                      onNavigate(destination)
                    }}
                    type="button"
                  >
                    {label}
                  </button>
                )
              })}
            </nav>
            <IconButton
              disabled={interactionDisabled}
              label="Settings"
              onClick={() => {
                resetContentScroll()
                onOpenSettings()
              }}
              ref={settingsButtonRef}
            >
              ⚙
            </IconButton>
          </div>
        </header>
        <main className="app-shell__content" ref={contentRef}>
          {children}
        </main>
      </div>
    </div>
  )
}
