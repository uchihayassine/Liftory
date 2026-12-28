# Liftory

Every lift tells a story. A mobile-first strength training log that works offline and keeps its data on your device.

## Run it

Needs Node 22 or newer. There are no accounts. Only reading meal photos needs keys, see below.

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

- **Next.js static export.** The app is static files. The only server part is `api/meal.ts`, which runs on Vercel. `out/` can be hosted anywhere that offers https, which phones require for offline use.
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
| `api/meal.ts` | Server part that has meal photos read |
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

## Meals

Meals are logged by photo or by hand, and counted per calendar day. A photo is shrunk to 1024 pixels, sent to `api/meal.ts`, and from there to Google's Gemini, which estimates the foods, grams and calories. The result can be corrected before it is saved. Neither the app nor the server part keeps the photo.

1. Create a key at https://aistudio.google.com/apikey. Google's terms require a paid key for users in the EEA, Switzerland and the UK; with a free key, Google may use the photos to improve its products.
2. In the Vercel project, set `GEMINI_API_KEY` to the key and `MEAL_CODE` to a code of at least 12 characters, then redeploy. Never commit either.
3. The app asks for the code with the first photo on each device. It keeps strangers from using the key, and is left out of backups.

Set a monthly spend cap in Google AI Studio as well. `npm run dev` and `npm start` do not run the server part, so there only typing works.

## Your data

Data lives only in the browser on one device; only meal photos leave it, to be read. Clearing browser data or losing the device erases it. Export a backup from Profile; restoring it adds what is missing and keeps the newer version of each workout.

On iPhone, open the site in Safari, tap Share, then Add to Home Screen, and use Liftory from there. The Home Screen app does not share data with Safari.

## Hosting on Vercel

`vercel.json` holds the settings. Vercel publishes every push to `main` at https://liftory-tau.vercel.app.
