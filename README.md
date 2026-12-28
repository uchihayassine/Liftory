# Liftory

Every lift tells a story. A mobile-first strength training log that works offline and keeps its data on your device.

## Run it

Needs Node 22 or newer. There are no accounts. Only the Strava connection needs keys, see below; everything else runs without them.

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

- **Next.js static export.** The app is static files and can be hosted anywhere that offers https, which phones require for offline use. The only server part is `api/strava`, which runs on Vercel.
- **Storage.** Everything is in IndexedDB through Dexie (`src/lib/db.ts`). Every edit is saved as it is typed. The workout in progress has its own table with a single fixed key, and finishing moves it to history in one transaction, so it cannot be saved twice.
- **Offline.** `scripts/build-sw.mjs` writes a service worker that stores the whole app on the first visit. A new version downloads in the background and takes over right after opening, or while Liftory is out of sight with no workout in progress (`src/lib/updates.ts`).
- **Weights** are stored in kg at full precision and converted only on screen.
- **Workouts copy** the exercise name and type when they are created, so editing a routine or a custom exercise never changes history.

| Path | Contents |
| --- | --- |
| `src/app` | Screens |
| `src/components` | Shared interface parts |
| `src/lib` | Calculations, storage, backup, dates, units |
| `src/data` | Exercise library and routine templates |
| `api/strava` | Server part for Strava: sign-in, sending workouts, fetching runs and rides |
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

## Languages

English and Tunisian (Derja, right to left). The choice is made on the first screen or in Profile, and is kept on the device.

- Write every text in English inside `t('…')` from `src/i18n`, and add its translation to `src/i18n/tn.ts`. A missing translation fails `npm run typecheck`.
- Use `count(n, 'set')` for numbers of things, and `withUnit` or `isolate` for numbers with units, which would otherwise be reordered in right-to-left text.
- Use `ms-`, `pe-`, `start-` and `text-end` rather than left and right.
- Exercise names stay in English. Their instructions are in `src/data/how-to-tn.ts`.

## Strava

Finished workouts can be sent to Strava, and runs and rides from Strava appear in History. Both start only after connecting in Profile.

1. Create an app at https://www.strava.com/settings/api. This needs a Strava subscription. Set the Authorization Callback Domain to the address Liftory runs on, without `https://`.
2. Set `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` in the Vercel project's environment variables, then redeploy. Never commit the secret.

- A new Strava app only lets its owner connect. More people (up to 10) need the upgrade in Strava's API settings.
- The server part stores nothing. The sign-in is in an encrypted, HttpOnly cookie on the device. A new client secret signs everyone out.
- Runs and rides are a temporary copy of the latest 200 activities. Strava allows keeping them for 7 days, so they are refreshed when the app opens, dropped after that, and left out of backups.
- Exercises are matched to Strava's list in `src/data/strava-exercises.ts`. Add new built-in exercises there too; a test checks it.
- Strava changes its API address by June 2027 (`STRAVA` in `api/strava/[action].ts`): https://developers.strava.com/docs/changelog/

`npm run dev` and `npm start` do not run the server part.

## Your data

Data lives only in the browser on one device, except workouts you send to Strava. Clearing browser data or losing the device erases it. Export a backup from Profile; restoring it adds what is missing and keeps the newer version of each workout.

On iPhone, open the site in Safari, tap Share, then Add to Home Screen, and use Liftory from there. The Home Screen app does not share data with Safari.

## Hosting on Vercel

`vercel.json` holds the settings. Vercel publishes every push to `main` at https://liftory-tau.vercel.app.
