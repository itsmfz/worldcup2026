# Pre-tournament predictions vs. what happened

**The model's #1 pick before kickoff was Spain. Spain won the 2026 World Cup.**

The tournament started on June 11, 2026. A week earlier, on June 4, the model
ran 3,000 simulations of the full 104-match tournament and ranked Spain first,
at 18.1% to win. On July 19, Spain beat Argentina 1-0 after extra time in the
final ([NPR](https://www.npr.org/2026/07/19/nx-s1-5899071/spain-2026-world-cup-champion),
[ESPN](https://www.espn.com/story/_/id/49397462)).

| | Model's call before the tournament | What happened |
|---|---|---|
| Champion | **Spain**, #1 favourite (18.1%) | **Spain** ✅ |
| Runner-up | Argentina was the #4 favourite (11.6% to win, 19.7% to reach the final) | Argentina |
| Single bracket run | Spain beat Norway in the final | Spain beat Argentina in the final |

## 1. June 4 forecast (the saved record)

File: [`forecast_2026-06-04.json`](forecast_2026-06-04.json). This is the
app's own `server/data/forecast.json`, copied without changes. Its `ranAt`
field and the file's modified time on disk both say
**2026-06-04 08:01:54 UTC**.

| # | Team | Reach knockouts | Quarter-final | Semi-final | Final | **Win** |
|---|---|---|---|---|---|---|
| 1 | Spain | 98.9% | 58.1% | 40.8% | 27.4% | **18.1%** |
| 2 | France | 95.2% | 51.8% | 34.0% | 22.2% | **13.7%** |
| 3 | England | 96.6% | 50.3% | 32.8% | 21.5% | **13.0%** |
| 4 | Argentina | 95.5% | 48.1% | 31.2% | 19.7% | **11.6%** |
| 5 | Brazil | 95.3% | 42.7% | 25.9% | 13.7% | **7.7%** |
| 6 | Germany | 94.9% | 36.5% | 20.1% | 10.4% | **5.2%** |
| 7 | Portugal | 89.4% | 33.9% | 18.1% | 9.2% | **4.3%** |
| 8 | Netherlands | 90.0% | 32.0% | 16.2% | 8.6% | **3.9%** |
| 9 | Colombia | 86.7% | 28.9% | 14.9% | 7.7% | **3.7%** |
| 10 | Ecuador | 87.1% | 23.4% | 10.5% | 4.3% | **1.7%** |

All 48 teams are in the JSON file.

### One full bracket from that morning

Four minutes later, the app's Bracket page played out one complete tournament,
match by match. The 103 saved match simulations are in
[`bracket_2026-06-04.json`](bracket_2026-06-04.json), timestamped
08:05:24–08:05:26 UTC.

![Predicted 2026 knockout bracket](bracket_2026-06-04.png)

This is a single sampled run, so it's much less reliable than the 3,000-run
odds above. It got the champion right and the other finalist wrong: it sent
Argentina out against Spain in the Round of 16 and put Norway in the final.
Scores are each match's most likely scoreline. A level score goes to the
team with the higher win chance, the same rule the app uses.

<details>
<summary>Group stage from the same run</summary>

![Predicted 2026 group stage](groups_2026-06-04.png)

</details>

Both images are rendered from the JSON by
[`render-bracket.js`](render-bracket.js), using the app's own Bracket page
markup and CSS. The script stops with an error unless the group tables
reproduce the saved Round of 32 and each round's winners match the next
round's teams.

## 2. June 7 squad data (reproduce it yourself)

On June 7, 2026, the squads were updated with recent form from pre-tournament
friendlies (results through June 4). That data and the model are both in
commit [`7614b7e`](https://github.com/itsmfz/worldcup2026/commit/7614b7e),
dated before kickoff. No forecast was saved that day, so this part is a
**rerun done after the tournament** on those pre-tournament inputs:

```bash
git clone https://github.com/itsmfz/worldcup2026.git && cd worldcup2026
git worktree add ../wc-2026-06-07 7614b7e
node predictions/reproduce-forecast.js ../wc-2026-06-07
```

No `npm install` is needed. The forecast engine only uses Node's built-in
modules and the repo's data files.

The engine isn't seeded, so numbers move a little between runs. Across seven
reruns of 3,000 tournaments each, **Spain finished #1 every time**, at 16.2–17.9%,
with Argentina and England next at about 12–14%. One run is saved in
[`forecast_2026-06-07-data_rerun.json`](forecast_2026-06-07-data_rerun.json).

### A bracket on the June 7 data (rerun)

No bracket was played out on June 7, so
[`run-bracket.js`](run-bracket.js) plays one now with the Bracket page's own
rules, against commit `7614b7e`. It was run **once**, and this is that
run. Nobody picked it from several attempts. It also ends with Spain as
champion, beating Argentina in the quarter-finals and Norway in the final.

![Bracket rerun on the June 7, 2026 data](bracket_2026-06-07-data_rerun.png)

<details>
<summary>Group stage from the same rerun</summary>

![Group stage rerun on the June 7, 2026 data](groups_2026-06-07-data_rerun.png)

</details>

```bash
node predictions/run-bracket.js ../wc-2026-06-07 --out my-bracket.json
```

Each run is a fresh random sample, so yours will differ. The match
simulations are in
[`bracket_2026-06-07-data_rerun.json`](bracket_2026-06-07-data_rerun.json).

## How much this proves

- The June 4 files were created before the tournament on the author's
  machine. They were kept out of git (`.gitignore`) and published here in
  December 2026, after the final. The timestamps inside them are the
  evidence. GitHub can't independently verify them.
- The June 7 data is a commit dated June 7, 2026, so anyone can rerun the model
  on it. Git commit dates are also set by the author, so this is strong
  evidence but not a third-party timestamp.
- Picking the winner at 18% isn't certainty. The model rated Spain the most
  likely champion, and Spain was still more likely *not* to win than to win.
  The result matches the model's top pick, but one tournament can't show the
  model is well calibrated.
