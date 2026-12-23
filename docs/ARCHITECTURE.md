# Architecture

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles is a client-side React application built with Vite and TypeScript. It has no application server or account system. Browser storage holds in-progress workouts, completed sessions, and preferences.

## Application structure

`src/app/router.tsx` uses React Router's hash router for the Timer, Records, and Settings destinations. `src/app/App.tsx` creates the workout runtime and coordinates navigation, settings, records, and data-management operations.

Each feature owns its interface and behavior. Shared controls and styles live under `src/shared/`. Persistent data operations live under `src/storage/`.

| Area            | Responsibility                                                         | Main location            |
| --------------- | ---------------------------------------------------------------------- | ------------------------ |
| Application     | Routing, runtime lifecycle, and cross-feature coordination             | `src/app/`               |
| Workout         | Timer UI, workout model, persistence coordination, runtime, and alerts | `src/features/workout/`  |
| Records         | Session list, calendar, saved-session detail, and records data access  | `src/features/records/`  |
| Settings        | Preferences and data-management controls                               | `src/features/settings/` |
| Data management | Backup export, session import, and full restore                        | `src/features/data/`     |
| Shared UI       | Reusable controls and interaction behavior                             | `src/shared/ui/`         |
| Storage         | IndexedDB and local-storage adapters                                   | `src/storage/`           |

## Workout state and effects

The workout feature separates domain transitions from browser effects.

| Layer                  | Responsibility                                               | Main location                      |
| ---------------------- | ------------------------------------------------------------ | ---------------------------------- |
| Model                  | Workout events, state transitions, and timing calculations   | `src/features/workout/model/`      |
| Persistence controller | Apply workout events and persist state changes               | `src/features/workout/controller/` |
| Runtime                | Publish state, schedule rest targets, and manage rest alerts | `src/features/workout/runtime/`    |
| Interface              | Render timer states and dispatch user actions                | `src/features/workout/components/` |

`WorkoutRuntime` wraps the persistence controller and publishes state changes to the interface. `WorkoutTimer` subscribes to the runtime and dispatches typed workout events. Rest alerts are isolated in `src/features/workout/services/`.

The `WorkoutState` model owns the workout lifecycle. React components must not keep a second copy of its phase, elapsed time, rest target, or completed sets.

## Records, settings, and local data

`src/features/records/recordsData.ts` loads completed sessions, individual sessions, and deletes sessions through `WorkoutStorage`. `RecordsDestination` owns its loading state and list or calendar selection. `App` keeps the last read in a `RecordsCache`, so Records and saved sessions draw on their first frame; they still read storage on every visit, and that result wins. Anything that changes stored sessions must update the cache too. `CalendarHeatmapSurface` owns the selected and focused dates.

`ThemePreferenceController` applies the selected theme and coordinates preference updates. `SettingsStorage` persists preferences in browser local storage. Settings components own temporary field drafts and submit changes through the controller.

Completed sessions and active workout state use IndexedDB through `src/storage/workoutStorage.ts` and `src/storage/indexedDbDriver.ts`. `src/storage/workoutSerialization.ts` validates persisted workout data. Preferences use browser local storage through `src/storage/settingsStorage.ts`.

`src/features/data/` handles backup export, non-destructive session import, and full restore. Restore replaces local sessions and settings, so its workflow is separate from import.

Browser storage is scoped to the site origin. A development server and a deployed Pages site therefore use separate data stores, even in the same browser.

## Timer stage

The Timer follows its own design, which supersedes V10 for that screen. `TimerStage` renders every phase: one large figure, one sentence, the set tally, and the controls. The figure is the time left while rest remains and the set to do otherwise. Past the rest target the screen moves on to the next set; `resting-overtime` is a model state, not something the interface counts at the user.

| Part                    | Location                  | Notes                                                                                                                                       |
| ----------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout and figure sizes | `timerStage.css`          | Stacked on phones and tablets, side by side on wide or short viewports.                                                                     |
| Rest clay               | `RestClay.tsx`            | Fixed layers blended over the whole page. They move by transform, as a single animation per rest, and re-sync if they drift from the clock. |
| Set tally               | `SetTally.tsx`            | One stroke per set, twelve to a row, spaced by the active time between sets.                                                                |
| Page chrome             | `app.css`, "Timer chrome" | On Timer the header and navigation share the stage's ground. While clay shows, text and controls take a single color.                       |
| Screen wake lock        | `useScreenWakeLock.ts`    | Held while a workout runs and Timer is open. It ends ten minutes into an unattended set.                                                    |

The clay depends on exact colors: it swaps ground and figure only while these hold, channel by channel. Change them together.

- **Dark:** one `difference` layer, where `--clay-wash` equals `--canvas` plus `--clay`.
- **Light:** that sum is brighter than white, so a white `difference` layer inverts the page and a `plus-lighter` layer adds `--clay-lift`, which equals `--canvas` plus `--clay` minus white. The two must always move together.

Under the clay, draw only with the ground and figure colors. Anything with colors of its own, such as an image, comes out wrong.

Saving turns the whole page to clay (`fired` on `RestClay`) and `SaveSuccess` cuts the workout's marks into it. The screen stays until the user leaves it; unmounting the Timer acknowledges the save, so coming back shows the start.

Anything that recolors the page, a theme or the clay, goes through `recolorAtOnce`, or controls fade through the old colors.

Anything that opens over the stage must sit above the clay and restate the palette, as dialogs and menus do.

## Records and Settings views

Records shares the Timer's language and also supersedes V10. Recent, Calendar, and the saved session are styled in `records.css`.

- **Month:** the one large figure in both views, drawn by `MonthHeading` with the month's session count and total time. On wide viewports it sits in the same column in Recent and Calendar, so switching between them leaves it in place.
- **Sessions:** each row is the `SetTally` the workout left on the Timer. Every row draws strokes at one size, so workouts can be compared down the page. On the Timer and the saved session, strokes shrink as a workout grows.
- **Calendar:** a day's tint is its workout time and its strokes are its sessions, up to four.
- **Saved session:** the duration and marks lie on a panel of the clay the workout was saved on. Beside it, `buildSetGaps` draws each set's gap: clay for the rest that was planned, ink for everything after it. Only completions are recorded, so lifting and extra rest cannot be told apart. `describeSetPace` puts the same gaps into words.

Pages change instantly, without fades. The one exception is a session: its clay and marks travel between its row, or the saved screen, and its page (`moveSessionMarks.ts`, a view transition). Keyboard navigation and reduced motion skip it. Going back also restores the exact scroll position.

Settings follows the same layout: `settings.css` puts the default rest target first, as the large figure, and lists everything else beside or below it. The figure is two number inputs, so it is edited in place. The line above the figure on both pages is `data-page-top` in `app.css`.

The month name and the duration ignore pointer events. Their text boxes are taller than their glyphs and would cover the controls above.

## Controls

Controls are cut from the same shapes as the marks: tight corners, solid fills instead of outlines, and the tally's stroke (the `mark` utility) as the switch's thumb. Clay means on or chosen. Only the stage's one primary action is set in the numeral face, and clay rises in it while it is held down.

Every timer action disables the controls while it is written. That usually takes a frame or two, so disabled styling waits 150ms before it shows.

## Approved redesign and migration contract

### V10 is the approved design

`.project/experiments/ui-redesign/heracles-redesign-v10.html` is the design the app started from. The Timer, Records, Settings, and the shared controls have moved on from it (see [Timer stage](#timer-stage), [Records and Settings views](#records-and-settings-views), and [Controls](#controls)); it still describes dialogs and menus. Earlier V1 to V9 files are historical iterations, not alternative implementation authorities.

Use `.project/experiments/ui-redesign/DESIGN.md` as the supporting design-system specification. V10 takes precedence if the two disagree. Existing workout, storage, routing, records, settings, and backup contracts remain authoritative for real product behavior. The implementation plan defines the migration sequence and engineering constraints.

V10 defines the screen composition, typography, colors, spacing, borders, responsive behavior, visible states, and interaction patterns. Translate its HTML into semantic React components, its layout and responsive rules into shared tokens and feature-owned styles, and its interactions into typed React handlers connected to the existing models and services.

Do not ship V10 as an iframe or parallel interface. Do not port its mutable global `app` object, whole-root `innerHTML` rendering, direct DOM event delegation, sample data, or simulated timers.

The Preview dock, Preview dialog and selector, fixture records, fixed timestamps, stress-set generators, simulated loading and retry delays, and `heracles-preview` backup format exist for design inspection only. They are not production features or product requirements.

### V10 screen and state ownership

| V10 preview state or surface   | Production owner                             | Production state or data                                                                                            |
| ------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `idle`                         | `WorkoutTimer`                               | `WorkoutState.status === 'idle'`                                                                                    |
| `returning`                    | `WorkoutTimer`                               | The same idle state with real completed records. The first-use guide is shown only when no completed records exist. |
| `active`                       | `WorkoutTimer`                               | `WorkoutState.status === 'active-set'`                                                                              |
| `rest`                         | `WorkoutTimer`                               | `WorkoutState.status === 'resting'`                                                                                 |
| `overtime`                     | `WorkoutTimer`                               | `WorkoutState.status === 'resting-overtime'`                                                                        |
| `paused-active`, `paused-rest` | `WorkoutTimer`                               | `WorkoutState.status === 'paused'`, with the previous live state determining the paused context                     |
| `finish`                       | `FinishReview` within `WorkoutTimer`         | `WorkoutState.status === 'finishing'`                                                                               |
| `saved`                        | `SaveSuccess` within `WorkoutTimer`          | The `completed` state, until the user starts a new workout or leaves                                                |
| `recent`                       | `RecordsDestination` and `SessionSummaryRow` | Sessions returned by the real records loader                                                                        |
| `calendar`                     | `CalendarHeatmapSurface`                     | Real completed sessions and component-owned date selection                                                          |
| `detail`                       | `SavedSessionSurface`                        | The selected session loaded by `loadSavedRecordsSession`                                                            |
| `empty`                        | `RecordsDestination`                         | A successful load with no completed sessions in the Recent view                                                     |
| `loading`                      | `RecordsDestination`                         | The real records loader is pending                                                                                  |
| `error`                        | `RecordsDestination`                         | The real records loader rejected; retry calls the loader again                                                      |
| `settings`                     | `SettingsSurface`                            | Persisted preferences from `ThemePreferenceController` and `SettingsStorage`                                        |

The shared header and navigation belong to `AppShell`. The V10 presentation of the Timer states above is historical; their owners and production states still apply. The Timer is a single stage on every viewport; the set log is an on-demand sheet owned by `MobileSetLog`, opened from the stage once a set exists. Workout confirmations and menus use the existing workout components and shared UI controls. The Preview state names are visual coverage cases, not new domain states.

### Canonical state ownership

| State domain                                                                  | Canonical owner                                   | Migration rule                                                                                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Workout lifecycle, timing, pause and resume, completed sets, finish, and save | `WorkoutState` and `WorkoutRuntimeContract`       | Keep domain state in the model and runtime. UI components subscribe and dispatch events.                                 |
| Top-level destination                                                         | React Router                                      | Derive Timer, Records, and Settings from the route. Do not keep a second independent page-selection state.               |
| Saved-session return context                                                  | App navigation state                              | Preserve the originating Records view, selected date, and focus target when opening or closing a saved session.          |
| Records collection                                                            | `recordsData` loaders and `WorkoutStorage`        | Load and mutate records through the existing feature data functions. Do not duplicate the collection in App and Records. |
| Records view and selected date                                                | `RecordsDestination` and `CalendarHeatmapSurface` | Keep view selection and calendar selection in their owning components unless navigation needs to restore them.           |
| Persisted preferences                                                         | `ThemePreferenceController` and `SettingsStorage` | Keep storage and theme application in the controller. Settings drafts remain local to the form.                          |
| Temporary interface state                                                     | The component that owns the interaction           | Keep dialog visibility, menu visibility, pending actions, and field drafts local.                                        |
| Display values derived from domain state                                      | Render logic or existing pure model helpers       | Derive labels, counts, formatted durations, and enabled states. Do not store synchronized copies.                        |

### Existing migration gaps

Phase 0 records the current boundaries. Later phases address these gaps without changing workout or storage behavior.

- **Navigation state:** `App.tsx` reads React Router location and also stores `AppDestination` for Timer, Records, and saved-session detail. `navigatePrimary` updates both the route and local destination. Make the route the only owner of the top-level destination during the shell migration. Retain only the saved-session return context and focus information that the route does not already represent.
- **Shell coupling:** `ActiveWorkoutIndicator` subscribes directly to `WorkoutRuntimeContract` from inside `src/app/shell/`. Move that subscription behind a workout-owned presentation boundary so `AppShell` receives a status value and does not depend on the workout runtime.
- **Legacy visual system:** `src/shared/styles/tokens.css`, `global.css`, and `primitives.css` still use the Field Instrument palette, spacing, and radius tokens. `AppShell.css` still implements the old sidebar layout. Replace these during the token and shell phases. Do not keep both visual systems active.
- **Records presentation:** V10 opens on Recent and offers Calendar. `RecordsDestination` currently defaults to Calendar and labels its other view List. Align the production view selector with V10.
- **Calendar structure:** `buildCalendarActivityModel` currently builds a rolling year of activity days. V10 uses a navigable month with a fixed six-week, 42-day grid and a selected-day pane. Reuse real session data while replacing the current presentation model with the approved monthly layout.
- **Calendar keyboard behavior:** the current calendar handles arrow keys, Enter, and Space. V10 also supports Home, End, PageUp, and PageDown. Preserve the full approved keyboard interaction when migrating the calendar.
- **First-use guidance:** V10 shows a collapsible “How it works” guide on the idle Timer only when there are no completed sessions. The current `WorkoutTimer` does not render this guide. Derive its visibility from real records rather than adding a separate workout state.

## Phase 0 baseline

Dependencies were restored from the shared offline bundle with Node `22.23.5` and pnpm `10.33.0`. All 216 packages were reused from the local store without network downloads.

The following results were recorded before Phase 0 documentation changes:

| Command                    | Result                | Details                                                                                                                                                                                                   |
| -------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`               | Blocked at formatting | `pnpm fmt` reported `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `docs/TESTING.md`, `EXPORT_MANIFEST.json`, and `scripts/README.md`. The command stopped before the remaining checks.                   |
| `pnpm lint`                | Passed                | ESLint completed without errors.                                                                                                                                                                          |
| `pnpm typecheck`           | Passed                | `tsc -b` completed without errors.                                                                                                                                                                        |
| `pnpm test:e2e:typecheck`  | Passed                | The E2E TypeScript project compiled.                                                                                                                                                                      |
| `pnpm test`                | Passed                | 56 test files and 416 tests passed.                                                                                                                                                                       |
| `pnpm build`               | Passed                | TypeScript compilation and the Vite production build completed.                                                                                                                                           |
| `pnpm test:e2e`            | Blocked               | All 48 tests stopped at browser launch because the Playwright Chromium headless-shell executable was missing. A system Chromium fallback could not navigate to the local test server in this environment. |
| `pnpm test:e2e:production` | Blocked               | Both tests stopped at browser launch because the same Playwright executable was missing.                                                                                                                  |
| `pnpm test:scripts`        | Blocked               | PowerShell (`pwsh`) is not installed in this environment.                                                                                                                                                 |

`pnpm check` therefore remains blocked by the existing formatting issues. The browser and PowerShell suites require an environment with the matching Playwright browser and PowerShell runtime.

## Build and routing

`vite.config.ts` uses relative asset paths (`base: './'`) for static hosting. `playwright.production.config.ts` checks a built site at the `/heracles/` Pages path. See [Deployment](DEPLOYMENT.md) for publishing and verification.
