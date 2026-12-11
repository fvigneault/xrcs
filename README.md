# xrcs

A small workout log for two people sharing machines at the gym. It's an installable PWA with no backend:
all data stays on the phone in IndexedDB.

**App:** https://fvigneault.github.io/xrcs/ (open it in Chrome on Android, then ⋮ → _Install app_)

## How it works

- **Week:** runs Saturday to Friday. During a session, the home list shows the exercises not done yet this week.
- **Exercise:** pick a free machine and both people get a planned weight, target reps, and sets. One tap on
  **Done** logs everyone as planned. Tap a set to change its reps or weight when something goes differently;
  a weight change carries over to the sets after it.
- **Progressive overload:** after a success, the next session suggests the weight plus the exercise's weight
  step, with a **Keep** button to stay at the current weight. After a miss, it suggests the same weight
  again. You can change how many successes in a row it takes in Settings.
- **Machine setup:** each person keeps their own adjustments and notes for each exercise.
- **Backups:** Settings → Export or Import. Clearing Chrome's site data deletes everything, so export regularly.

## Development

```bash
npm install
npm run dev       # http://localhost:5173/xrcs/
npm test
npm run lint      # Biome; `npm run format` to fix
npm run build && npm run preview
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.

Personal workout data never goes in this repo. Starting weights are loaded on the phone by importing a backup file.
