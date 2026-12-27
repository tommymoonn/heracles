# Architecture

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles is a client-side Svelte 5 application built with Vite and TypeScript. It has no application server, account system, component library or router package; notices use `svelte-sonner`. Browser storage holds in-progress workouts, completed sessions, and preferences.

## Application structure

| Area            | Responsibility                                                     | Main location            |
| --------------- | ------------------------------------------------------------------ | ------------------------ |
| Application     | Routing, navigation, the shell, and which page is on screen        | `src/app/`               |
| Workout         | Timer UI, workout model, runtime, and alerts                       | `src/features/workout/`  |
| Records         | Session list, calendar, saved session, and the sessions they share | `src/features/records/`  |
| Settings        | Preferences and the settings page                                  | `src/features/settings/` |
| Data management | Backups, and which tab and which code may write                    | `src/features/data/`     |
| Shared UI       | Reusable controls and interaction behavior                         | `src/shared/ui/`         |
| Storage         | IndexedDB and local-storage adapters                               | `src/storage/`           |

Features do not import from `src/app/`, and shared code does not import from features. ESLint enforces both, and keeps the workout model free of the DOM and storage.

## Who owns what

Each piece of state has one owner. Everything else derives from it; do not keep copies.

| State                                          | Owner                                                 |
| ---------------------------------------------- | ----------------------------------------------------- |
| The current history entry                      | `router` (`app/router.svelte.ts`)                     |
| Which page is open, and the way back           | `navigation` (`app/navigation.svelte.ts`)             |
| Preferences and the theme                      | `preferences` (`settings/preferences.svelte.ts`)      |
| The running workout                            | `WorkoutRuntime` (`workout/runtime/`)                 |
| A pending action, its error, its confirmation  | `WorkoutActions` (`workout/workoutActions.svelte.ts`) |
| Saved sessions as last read                    | `SavedSessions` (`records/savedSessions.svelte.ts`)   |
| Opening, closing and replacing all stored data | `LocalData` (`data/localData.svelte.ts`)              |
| Drafts, open dialogs, selected days            | The component they belong to                          |

## Navigation

Routes live in the hash: `#/timer`, `#/records` and `#/settings`. Anything else becomes the Timer.

What the hash does not say, such as the open session or the page behind Settings, is kept in the history entry, so it survives a refresh. Entries also outlive an update of the app. `navigation.svelte.ts` reads them as untrusted; keep their shape.

Settings opens over a page. That page stays mounted and hidden, and shows again when Settings closes.

## Workout state and effects

| Layer     | Responsibility                                                                              | Main location                                |
| --------- | ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Model     | Workout events, state transitions, timing, and what they are called                         | `src/features/workout/model/`                |
| Runtime   | Apply events one at a time, write before publishing, end rests on time, and sound the alert | `src/features/workout/runtime/`, `services/` |
| Interface | Render the state and send events                                                            | `src/features/workout/components/`           |

Reopening the app with an unfinished workout pauses it. Time spent in the background until then counts. If the device's clock was set back meanwhile, the workout moves back with it (`recoverWorkout`).

One tab runs the workout at a time, or they would overwrite each other. `LocalData` holds a Web Lock for as long as it has the runtime. Other tabs wait for it and can take it over; Records and Settings work in all of them.

A component that shows a running time makes its own clock with `createWorkoutClock`. The Timer also calls `keepScreenOn`: it holds a wake lock while a workout runs and the Timer is open, and gives up ten minutes into an unattended set.

## Stored data

Completed sessions and the active workout use IndexedDB (`workoutStorage.ts`). `parseWorkout.ts` checks the types of every record read from there or from a backup, not that its times add up. A session it cannot read is counted and left where it is, and the others still show. Preferences use local storage (`settingsStorage.ts`), and `index.html` reads the theme from them before the first paint. The theme follows the system until the user picks one.

The database, the preferences and backup files are a contract with people who already use the app. Do not change a name, version, store or shape without a migration.

Records draws from `SavedSessions` on its first frame and still reads storage on every visit; that result wins. Anything that changes stored sessions must update it too.

A restore replaces everything, so `LocalData` first stops every other writer: the runtime, and any import or deletion under way. All writes of workout data go through it or the runtime it opened. A restore ends with a reload; one that fails changes nothing, and the workout goes on.

Browser storage is scoped to the site origin. A development server and the deployed site use separate data, even in the same browser.

## Timer stage

`TimerStage` renders every phase: one large figure, one sentence, the set tally, and the controls. `WorkoutStage` drives it from the start screen through every set, rest and pause; `FinishReview` and `SaveSuccess` do the rest. The figure is the time left while rest remains and the set to do otherwise. Past the rest target the screen moves on to the next set; `resting-overtime` is a model state, not something the interface counts at the user.

| Part                    | Location                  | Notes                                                                                                                                       |
| ----------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout and figure sizes | `timerStage.css`          | Stacked on phones and tablets, side by side on wide or short viewports.                                                                     |
| Rest clay               | `RestClay.svelte`         | Fixed layers blended over the whole page. They move by transform, as a single animation per rest, and re-sync if they drift from the clock. |
| Set tally               | `SetTally.svelte`         | One stroke per set, twelve to a row, spaced by the active time between sets.                                                                |
| Page chrome             | `app.css`, "Timer chrome" | On Timer the header and navigation share the stage's ground. While clay shows, text and controls take a single color.                       |

The clay depends on exact colors: it swaps ground and figure only while these hold, channel by channel. Change them together.

- **Dark:** one `difference` layer, where `--clay-wash` equals `--canvas` plus `--clay`.
- **Light:** that sum is brighter than white, so a white `difference` layer inverts the page and a `plus-lighter` layer adds `--clay-lift`, which equals `--canvas` plus `--clay` minus white. The two must always move together.

Under the clay, draw only with the ground and figure colors. Anything with colors of its own, such as an image, comes out wrong.

Saving turns the whole page to clay (`fired` on `RestClay`) and `SaveSuccess` cuts the workout's marks into it. The screen stays until the user leaves it; unmounting the Timer acknowledges the save, so coming back shows the start.

Anything that recolors the page, a theme or the clay, goes through `recolorAtOnce`, or controls fade through the old colors.

Anything that opens over the stage must sit above the clay and restate the palette, as dialogs do. The tooltip sits outside the shell, whose palette the clay changes.

## Records and Settings views

Records shares the Timer's language. Recent, Calendar, and the saved session are styled in `records.css`.

- **Month:** the one large figure in both views, drawn by `MonthHeading` with the month's session count and total time. On wide viewports it sits in the same column in Recent and Calendar, so switching between them leaves it in place.
- **Sessions:** each row is the `SetTally` the workout left on the Timer. Every row draws strokes at one size, so workouts can be compared down the page. On the Timer and the saved session, strokes shrink as a workout grows.
- **Calendar:** a day's tint is its workout time and its strokes are its sessions, up to four.
- **Saved session:** the duration and marks lie on a panel of the clay the workout was saved on. Beside it, `buildSetGaps` draws each set's gap: clay for the rest that was planned, ink for everything after it. Only completions are recorded, so lifting and extra rest cannot be told apart. `describeSetPace` puts the same gaps into words.

Pages change instantly, without fades. The one exception is a session: its clay and marks travel between its row, or the saved screen, and its page (`moveSessionMarks.ts`, a view transition). The next page has to be rendered, with its focus and scroll restored, before the browser captures it. Keyboard navigation and reduced motion skip it. Going back also restores the exact scroll position.

Settings follows the same layout: `settings.css` puts the default rest target first, as the large figure, and lists everything else beside or below it. The figure is two number inputs, so it is edited in place. The line above the figure on both pages is `data-page-top` in `app.css`.

The month name and the duration ignore pointer events. Their text boxes are taller than their glyphs and would cover the controls above.

## Controls

Controls are cut from the same shapes as the marks: tight corners, solid fills instead of outlines, and the tally's stroke (the `mark` utility) as the switch's thumb. Clay means on or chosen. Only the stage's one primary action is set in the numeral face, and clay rises in it while it is held down.

A press answers at once and lets go softly. Text buttons change color (`press`) and never scale, which would make their letters shiver; icons press in (`press-icon`). No tint is legible on the rest clay, so there a press draws the button's edge.

What the keyboard sets off is instant. `inputMode.ts` keeps `data-input` on the page as `keys` or `mouse`; styles read it with the `keys:` variant and scripts with `inputMode()`. Movement that answers a click checks it, and reduced motion.

Every timer action disables the controls while it is written. That usually takes a frame or two, so disabled styling waits 150ms before it shows. The browser drops the focus from a disabled control.

What happened, and what went wrong away from the control that caused it, is said in a notice: call `toast` from `svelte-sonner` anywhere, and `Toaster.svelte` draws it. Notices leave when the Timer opens, whose buttons they would cover; there, errors show on the stage. `restNotice.svelte.ts` calls the user back when a rest ends on another page. Deleting a session can be undone from its notice. Discarding a workout cannot, so it always asks.

Dialogs, radios and the tooltip are native elements: `<dialog>`, `popover` and `<input type="radio">`. A control gets a tooltip with `{@attach tip(...)}` from `tips.svelte.ts`, and one `Tooltip` shows them all. Controls inside one `data-tip-group` share a popup that slides between them.

A component passes its `class` on after its own classes, but the later one does not win: Tailwind's order in the stylesheet decides. Only add classes that do not conflict.

## Build

`vite.config.ts` uses relative asset paths (`base: './'`) for static hosting and preloads the fonts. `playwright.config.ts` tests the built site at the `/heracles/` Pages path. See [Deployment](DEPLOYMENT.md) for publishing and verification.
