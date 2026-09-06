import type { ReactNode, Ref } from 'react'

import { IconButton } from '../../shared/ui'

import './AppShell.css'

export type AppPrimaryDestination = 'timer' | 'records'

export interface AppShellProps {
  children: ReactNode
  activeDestination: AppPrimaryDestination
  onNavigate: (destination: AppPrimaryDestination) => void
  onOpenSettings: () => void
  settingsButtonRef?: Ref<HTMLButtonElement>
}

export function AppShell({
  children,
  activeDestination,
  onNavigate,
  onOpenSettings,
  settingsButtonRef,
}: AppShellProps) {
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
                    key={destination}
                    onClick={() => onNavigate(destination)}
                    type="button"
                  >
                    {label}
                  </button>
                )
              })}
            </nav>
            <IconButton
              label="Settings"
              onClick={onOpenSettings}
              ref={settingsButtonRef}
            >
              ⚙
            </IconButton>
          </div>
        </header>
        <main className="app-shell__content">{children}</main>
      </div>
    </div>
  )
}
