# Heracles

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles is a workout timer for tracking sets, rest periods, and completed sessions. It records time
without asking you to log exercises, reps, or weights. Your workout history stays in your browser.

## Quick start

Install Node.js 22 (version 22.13 or later) and pnpm 10.33.0. From the project folder, run:

```sh
pnpm install
pnpm run dev
```

Open the local address shown in the terminal.

## Using Heracles

1. Set your rest length with **−10 sec** and **+10 sec**, then select **Start workout**.
2. Select **Set 1 done** when the first set ends, or press Space. The screen fills with clay, which
   drains as your rest runs out. Use **−10 sec** or **+10 sec** to change the rest under way.
3. When the clay is gone, do the next set. Select **Set 2 done** after it, and repeat as needed.
4. Select **Finish**, then **Save workout** when you're done.
5. Open **Records** to review saved sessions in a calendar or list.

In **Settings**, you can change the default rest duration, sound alerts, and theme. You can also
download a backup, import additional sessions, or restore a backup.

## Your data

Heracles stores sessions in your browser's IndexedDB and preferences in local storage. Data is tied
to the browser profile and site address you use. Heracles does not sync records between browsers or
devices. Clearing site data can erase them, so download a backup from **Settings** before clearing
browser data or changing devices.

**Import** adds sessions without replacing your history. **Restore backup** replaces the saved
sessions and settings and discards any unfinished workout.

## For contributors

Start with [Development](docs/DEVELOPMENT.md). The [architecture overview](docs/ARCHITECTURE.md),
[testing guide](docs/TESTING.md), [deployment guide](docs/DEPLOYMENT.md),
[release guide](docs/RELEASING.md), and [repository script reference](scripts/README.md) cover the
rest of the workflow.

## License

Heracles is available under the [MIT License](LICENSE).
