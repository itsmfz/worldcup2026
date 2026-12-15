<p align="center">
  <img src="docs/assets/banner.svg" alt="World Cup 2026 — Match prediction lab · Node.js · React · Monte Carlo" width="100%">
</p>

<p align="center"><strong>Change a squad, simulate a fixture and follow the winners through a tournament bracket.</strong></p>

<p align="center">
  <a href="#predicted-the-champion">Predicted the champion</a> &nbsp;·&nbsp; <a href="#quick-start">Quick start</a> &nbsp;·&nbsp; <a href="#monte-carlo-engine">Monte Carlo engine</a> &nbsp;·&nbsp; <a href="#pages">Pages</a> &nbsp;·&nbsp; <a href="#api-surface">API surface</a> &nbsp;·&nbsp; <a href="DEPLOY.md">Deployment</a>
</p>

---

## Predicted the champion

**The model's #1 pick before kickoff was Spain, and Spain won the 2026 World Cup.**
On June 4, 2026, a week before the opening match, 3,000 simulated tournaments
ranked Spain first at 18.1% to win. The bracket the app played out that morning
also ended with Spain lifting the trophy. Spain beat Argentina 1-0 in the July 19 final.

<p align="center">
  <a href="predictions/"><img src="predictions/bracket_2026-06-04.png" alt="Predicted 2026 knockout bracket, simulated June 4, 2026: Spain champion" width="85%"></a>
</p>

See [predictions/](predictions/) for the original forecast files, the full odds,
a predicted-vs-actual comparison, and how to rerun the model on the June 7
pre-tournament data yourself.

## Quick start

Follow the [installation steps](#install--run) to seed the tournament and start the local server. For a first simulation, choose two teams, keep the lineups fixed and change only the venue. Compare the outcome probabilities and scoreline heatmaps.

| Workspace | Behind the screen |
| --- | --- |
| Squad manager | Edit lineups or parse a squad announcement using OCR. Inspect the [formation logic](server/engine/formations.js). |
| Simulation lab | Combine [venue effects](server/engine/venue-modifiers.js) with [head-to-head weights](server/engine/h2h-weights.js) and [match simulations](server/engine/monte-carlo.js). |
| Tournament bracket | Advance teams from group play into knockouts with the [tournament runner](server/engine/tournament.js). |
| Model review | Use `npm run elo:test` to run the [Elo evaluation](server/elo-lab/run-elo.js). |

## Stack
- **Backend** — Node.js + Express. Pure-JS Monte Carlo engine (no deps).
- **Frontend** — React (Vite) + Tailwind + Recharts + Tesseract.js.
- **Data** — [openfootball/worldcup.json](https://github.com/openfootball/worldcup.json) (no key) + API-Football + BALLDONTLIE free tiers.

## Optional data providers
1. **API-Football** — [dashboard.api-football.com](https://dashboard.api-football.com) → fixture and roster data.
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
- **Bracket** — *Simulate entire tournament* runs all 72 group matches → standings → a 32-team knockout stage end-to-end, rendered as a horizontal bracket.
- **Venue Explorer** — 16 stadium cards with surface, altitude, temp, capacity, roof status, and a per-venue impact summary.

## Notes
- Check the seeded groups before interpreting a bracket. Sample assignments can differ from the tournament draw.
- The openfootball 2026 JSON is fetched at seed time. Re-run `npm run seed` to refresh.
- Simulation history is written to `server/data/simulations/` as plain JSON — ignore in git.
- Engine is pure JS with no external deps so it runs identically in Node and in the browser preview (`client/src/engine/monte-carlo.js`).
