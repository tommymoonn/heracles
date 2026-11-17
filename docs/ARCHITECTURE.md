# Architecture

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles is a client-side React application built with Vite and TypeScript. It has no application
server or account system. Browser storage holds in-progress workouts, completed sessions, and
preferences.

## Application structure

`src/app/App.tsx` composes the workout timer, records, and settings. `src/app/router.tsx` uses a
hash router for the timer, records, and settings destinations, so the static site does not need
route rewrites.

Each feature owns its interface and behavior. Shared components and styles live under `src/shared/`.
Persistent data operations live under `src/storage/`.

## Workout state and effects

The workout feature separates the session model from browser effects:

| Layer                  | Responsibility                                                     | Main location                      |
| ---------------------- | ------------------------------------------------------------------ | ---------------------------------- |
| Model                  | Workout events, state transitions, timing calculations.            | `src/features/workout/model/`      |
| Persistence controller | Apply workout events and persist state changes.                    | `src/features/workout/controller/` |
| Runtime                | Expose state to the UI, schedule rest targets, manage rest alerts. | `src/features/workout/runtime/`    |
| Interface              | Render timer states and dispatch user actions.                     | `src/features/workout/components/` |

The runtime wraps the persistence controller and publishes state changes to the interface. Rest
alerts are isolated in `src/features/workout/services/`.

## Local data

Completed sessions and active workout state use IndexedDB through `src/storage/indexedDbDriver.ts`
and `src/storage/workoutStorage.ts`. `src/storage/workoutSerialization.ts` validates their
persisted format. Preferences use browser local storage through `src/storage/settingsStorage.ts`.

`src/features/records/` reads completed sessions for the calendar, list, and session detail views.
`src/features/data/` handles backup export, non-destructive session import, and full restore.
Restore replaces local sessions and settings, so its workflow is separate from import.

Browser storage is scoped to the site origin. A development server and a deployed Pages site
therefore use separate data stores, even in the same browser.

## Build and routing

`vite.config.ts` uses relative asset paths (`base: './'`) for static hosting.
`playwright.production.config.ts` checks a built site at the `/heracles/` Pages path. See
[Deployment](DEPLOYMENT.md) for publishing and verification.
