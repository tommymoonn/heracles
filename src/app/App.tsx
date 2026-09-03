import { AppShell } from './shell/AppShell'

export function App() {
  return (
    <AppShell>
      <section aria-labelledby="app-title" className="app-intro">
        <p className="app-intro__eyebrow">Workout timer</p>
        <h1 id="app-title">Heracles</h1>
        <p className="app-intro__copy">
          Local-only workout timing, built around the current session.
        </p>
      </section>
    </AppShell>
  )
}
