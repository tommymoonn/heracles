import type { ReactNode } from 'react'

import './AppShell.css'

export interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="app-canvas">
      <div className="app-shell">
        <header className="app-shell__header">
          <p className="app-brand">Heracles</p>
        </header>
        <main className="app-shell__content">{children}</main>
      </div>
    </div>
  )
}
