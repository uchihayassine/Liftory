# Liftory

Every lift tells a story. A mobile-first strength training log that works offline and keeps its data on your device.

## Run it

Needs Node 22 or newer. There are no accounts, keys or environment variables.

```bash
npm install
npm run dev        # development, http://localhost:3000 (no offline support)

npm run build      # production files in out/
npm start          # serves out/ on http://localhost:3000, with offline support
```

## Check it

```bash
npm run lint
npm run typecheck
npm test                          # calculations, storage, backups
npx playwright install chromium   # once
npm run build && npm run test:e2e # acceptance tests on phone and desktop sizes
```

## How it works

- **Next.js static export.** There is no server. `out/` can be hosted anywhere that offers https, which phones require for offline use.
- **Storage.** Everything is in IndexedDB through Dexie (`src/lib/db.ts`). Every edit is saved as it is typed. The workout in progress has its own table with a single fixed key, and finishing moves it to history in one transaction, so it cannot be saved twice.
- **Offline.** `scripts/build-sw.mjs` writes a service worker that stores the whole app on the first visit. Updates apply after all Liftory windows are closed, never mid-workout.
- **Weights** are stored in kg at full precision and converted only on screen.
- **Workouts copy** the exercise name and type when they are created, so editing a routine or a custom exercise never changes history.

| Path | Contents |
| --- | --- |
| `src/app` | Screens |
| `src/components` | Shared interface parts |
| `src/lib` | Calculations, storage, backup, dates, units |
| `src/data` | Exercise library and routine templates |
| `tests`, `e2e` | Unit tests and acceptance tests |

## Calculation rules

All of these are in `src/lib/calc.ts`.

- Volume is load × reps over completed sets. Warm-ups are left out; drop sets and sets to failure count.
- Dumbbells are logged per hand, and volume counts both hands.
- Bodyweight and assisted exercises count reps, not volume.
- Estimated 1RM is the actual weight for a single and the Epley estimate for 2 to 10 reps.
- "Last time" is the latest earlier workout with the same exercise, matched set by set. Warm-ups match only warm-ups.
- Weeks start on Monday.
- A set counts for the exercise's main muscle only.

## Your data

Data lives only in the browser on one device. Clearing browser data or losing the device erases it. Export a backup from Profile; restoring it adds what is missing and keeps the newer version of each workout.

On iPhone, open the site in Safari, tap Share, then Add to Home Screen, and use Liftory from there. The Home Screen app does not share data with Safari.

## Hosting on Vercel

`vercel.json` holds the settings. Import the repository in Vercel and deploy. The app has not been deployed yet, so this step is untested.
