# FIFA World Cup 2026 — Match Prediction Lab

Full-stack match prediction system: 48-nation squad manager, Monte Carlo simulator with venue + H2H modifiers, full tournament bracket runner, and squad-image OCR ingestion. Dark, football-themed UI. **Zero paid APIs, zero credit cards.**

## Stack
- **Backend** — Node.js + Express. Pure-JS Monte Carlo engine (no deps).
- **Frontend** — React (Vite) + Tailwind + Recharts + Tesseract.js.
- **Data** — [openfootball/worldcup.json](https://github.com/openfootball/worldcup.json) (no key) + API-Football + BALLDONTLIE free tiers.

## Free registrations (no card required)
1. **API-Football** — [dashboard.api-football.com](https://dashboard.api-football.com) → free tier, permanent.
2. **BALLDONTLIE** — [balldontlie.io](https://balldontlie.io) → free account.

Copy `.env.example` → `.env` and drop the keys in.

```
API_FOOTBALL_KEY=...
BALLDONTLIE_KEY=...
```

The app will boot without keys — only the live-fixtures, roster-sync, and OCR-lookup features need them.

## Install & run

```bash
# from the repo root
npm install
npm run install:all     # installs server/ and client/

# seed openfootball + 48 teams + 16 venues (idempotent)
npm run seed

# dev (concurrent server + client)
npm run dev
```

- Server: http://localhost:4000
- Client: http://localhost:5173 (proxies `/api` to the server)

## Folder layout

```
worldcup2026/
├── server/
│   ├── index.js                # Express entrypoint
│   ├── engine/
│   │   ├── monte-carlo.js      # core simulator (pure JS)
│   │   ├── venue-modifiers.js  # altitude/heat/turf adjustments
│   │   └── h2h-weights.js      # H2H + form modifier
│   ├── routes/                 # teams, fixtures, players, venues, h2h, simulate, parse-image
│   ├── scripts/seed.js         # generates team/venue files, caches openfootball
│   ├── utils/                  # storage + player schema
│   └── data/
│       ├── teams/              # 48 team JSON containers
│       ├── venues/             # 16 stadium JSON files
│       ├── historical/         # 2018, 2022, 2026 openfootball cache
│       └── simulations/        # saved simulation history
└── client/
    └── src/
        ├── pages/              # Dashboard, SquadManager, SimLab, Bracket, Venues
        ├── components/         # PlayerCard, SimResults, BracketView, VenueCard
        ├── engine/             # browser-side mirror of monte-carlo.js
        └── lib/api.js          # typed fetch wrapper
```

## API surface

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/health` | server status + which keys are configured |
| GET | `/api/teams` | all 48 nations |
| GET | `/api/teams/:code` | full team with squad |
| PUT | `/api/teams/:code/player` | add or edit a player |
| DELETE | `/api/teams/:code/player/:id` | remove a player |
| POST | `/api/teams/:code/sync` | pull roster from BALLDONTLIE |
| GET | `/api/fixtures` | all 104 fixtures from openfootball |
| GET | `/api/fixtures/group/:group` | filter by group A–L |
| GET | `/api/fixtures/live` | API-Football live |
| GET | `/api/fixtures/:id/lineups` | API-Football lineups |
| GET | `/api/players/search?name=` | BALLDONTLIE player search |
| GET | `/api/venues` | all 16 venues |
| GET | `/api/h2h?team1=&team2=` | H2H summary from 2018/2022 |
| POST | `/api/simulate` | `{ teamA, teamB, venueId, iterations, stage }` |
| GET | `/api/simulate/history` | last 50 simulations |
| POST | `/api/parse-image` | multipart `image` → OCR'd player list |

## Monte Carlo engine

For each of N iterations (default 1000):

1. **Team vectors** — attack/defense/pressure/form/stamina built from weighted squad averages. Knockout stages scale pressure × big-game multiplier (group 1.0 → final 1.8).
2. **Venue modifiers** — altitude >1500m hurts non-acclimatized teams, >30°C drains high-press squads, artificial turf penalizes low-turf players, indoor domes neutralize weather.
3. **H2H modifier** — recent dominance (4+ wins of 6), same-result continuation bias, last-5 form streak.
4. **Match draw** — xG = (attack / opposing defense) × modifiers, sample goals from Poisson(xG) + Gaussian noise (σ=0.15) for football chaos.
5. **Aggregate** — win/draw/loss %, mode scoreline, top-5 scorelines, 8×8 heatmap, avg xG.

**Key player impact** — re-runs the sim with each of Team A's top-5 rated players removed and reports the Δ in win%. Negative Δ = bigger absence.

## Pages

- **Dashboard** — kickoff countdown, live fixtures widget, group standings, recent simulations.
- **Squad Manager** — 48-nation grid → click into any container, add/edit/delete players against the full bio schema. *Sync from BALLDONTLIE* pulls the official roster; *Parse Image* runs Tesseract.js OCR on a squad announcement and pre-fills the player list. Injury risk is color-coded (green/amber/red).
- **Simulation Lab** — pick Team A, Team B, venue, stage, iterations → run. Results panel: outcome bar, xG bar chart, top-5 scorelines, 8×8 heatmap, H2H summary, key player impact.
- **Bracket** — *Simulate entire tournament* runs all 72 group matches → standings → 32 knockout rounds end-to-end, rendered as a horizontal bracket.
- **Venue Explorer** — 16 stadium cards with surface, altitude, temp, capacity, roof status, and a per-venue impact summary.

## Notes
- Group assignments in `server/scripts/team-data.js` are placeholders until the official 2026 draw — they're structurally valid so the bracket runs today.
- The openfootball 2026 JSON is fetched at seed time. Re-run `npm run seed` to refresh.
- Simulation history is written to `server/data/simulations/` as plain JSON — ignore in git.
- Engine is pure JS with no external deps so it runs identically in Node and in the browser preview (`client/src/engine/monte-carlo.js`).
