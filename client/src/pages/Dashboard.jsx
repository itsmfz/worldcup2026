import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import Flag from '../components/Flag.jsx';

const KICKOFF = new Date('2026-06-11T20:00:00-04:00');

function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, target.getTime() - now);
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    mins: Math.floor((diff % 3600000) / 60000),
    secs: Math.floor((diff % 60000) / 1000),
  };
}

function SectionLabel({ index, children }) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <span className="label">{index}</span>
      <span className="hairline flex-1" />
      <span className="label">{children}</span>
    </div>
  );
}

export default function Dashboard() {
  const [health, setHealth] = useState(null);
  const [sims, setSims] = useState([]);
  const [groups, setGroups] = useState([]);
  const [live, setLive] = useState(null);
  const cd = useCountdown(KICKOFF);
  const nav = useNavigate();

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
    api.simHistory().then(setSims).catch(() => setSims([]));
    api.standings().then(d => {
      setGroups(Object.entries(d.groups || {}).sort(([a], [b]) => a.localeCompare(b)));
    }).catch(() => {});
    api.liveFixtures().then(setLive).catch(e => setLive({ error: e.message }));
  }, []);

  return (
    <div className="space-y-20">
      {/* hero */}
      <section className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Index</span>
          <span className="hairline flex-1" />
          <span className="label">Est. June 11 2026</span>
        </div>
        <h1 className="display text-[15vw] lg:text-[11rem] leading-[0.85]">
          World<br />Cup<span className="text-accent">.</span>
        </h1>
        <div className="flex flex-wrap items-end justify-between gap-6 mt-6">
          <p className="text-lg max-w-md text-dim">
            A Monte Carlo prediction lab for the 2026 FIFA World Cup — 48 nations,
            104 matches, 16 venues across three countries.
          </p>
          <div className="flex gap-8">
            {[['Days', cd.days], ['Hrs', cd.hours], ['Min', cd.mins], ['Sec', cd.secs]].map(([l, v]) => (
              <div key={l}>
                <div className="display text-5xl lg:text-6xl tabular-nums">{String(v).padStart(2, '0')}</div>
                <div className="label mt-1">{l}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-3 mt-8">
          <button className="btn btn-primary" onClick={() => nav('/forecast')}>Run a forecast</button>
          <button className="btn btn-ghost" onClick={() => nav('/lab')}>Simulate a match</button>
        </div>
      </section>

      {/* live */}
      <section className="reveal">
        <SectionLabel index="01">
          Live · {health ? (health.keys.api_football ? 'API connected' : 'no key') : '…'}
        </SectionLabel>
        {!live && <p className="text-dim text-sm">Loading…</p>}
        {live?.error && <p className="text-dim text-sm">{live.error}</p>}
        {live?.response?.length === 0 && (
          <p className="text-2xl lg:text-3xl display">No matches in play — the tournament begins June 11.</p>
        )}
        {live?.response?.length > 0 && (
          <div className="space-y-3">
            {live.response.slice(0, 5).map(f => (
              <div key={f.fixture.id} className="flex justify-between items-baseline">
                <span className="text-lg">{f.teams.home.name} v {f.teams.away.name}</span>
                <span className="display text-xl text-accent">{f.goals.home}–{f.goals.away}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* group standings */}
      {(() => {
        const groupCards = groups.filter(([g]) => g.length === 1);
        const thirdsEntry = groups.find(([g]) => g.length > 1);
        return (
          <>
            <section className="reveal">
              <SectionLabel index="02">Group Standings · Live</SectionLabel>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-surface-2">
                {groupCards.map(([g, teams]) => (
                  <div key={g} className="bg-surface p-5">
                    <div className="display text-2xl mb-1">Group {g}</div>
                    <div className="flex justify-between label mb-2">
                      <span>Team</span><span>Pld · Pts</span>
                    </div>
                    <ul className="space-y-1.5">
                      {teams.map(t => (
                        <li key={t.name} className="flex justify-between items-center text-sm">
                          <span className="flex items-center gap-2 min-w-0">
                            <Flag iso={t.iso} className="w-5 h-3.5 rounded-sm shrink-0" />
                            <span className="truncate">{t.name}</span>
                          </span>
                          <span className="text-dim shrink-0 ml-2">
                            {t.played} · <span className="display text-accent">{t.points}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            {thirdsEntry && (
              <section className="reveal">
                <SectionLabel index="03">Best Third-Placed Teams</SectionLabel>
                <p className="text-dim text-sm mb-4">
                  The eight best third-placed teams (across all 12 groups) advance to the Round of 32.
                </p>
                <div className="grid grid-cols-[40px_1fr_auto_60px_60px] md:grid-cols-[50px_1fr_80px_80px_80px] gap-x-4 gap-y-0 bg-surface">
                  <div className="label pb-3 col-span-5 grid grid-cols-subgrid">
                    <span>Rank</span><span>Team</span><span className="md:block hidden">Status</span>
                    <span className="text-right">Pld</span><span className="text-right">Pts</span>
                  </div>
                  {thirdsEntry[1].map((t, i) => {
                    const qualified = i < 8;
                    return (
                      <div key={t.name}
                        className="col-span-5 grid grid-cols-subgrid items-center py-2.5 border-themed text-sm"
                        style={{ borderTopWidth: 1 }}>
                        <span className="label">{String(i + 1).padStart(2, '0')}</span>
                        <span className="flex items-center gap-2 min-w-0">
                          <Flag iso={t.iso} className="w-5 h-3.5 rounded-sm shrink-0" />
                          <span className="truncate">{t.name}</span>
                        </span>
                        <span className="md:block hidden">
                          {qualified
                            ? <span className="pill pill-accent">Q · R32</span>
                            : <span className="pill">Out</span>}
                        </span>
                        <span className="text-right text-dim">{t.played}</span>
                        <span className="text-right display text-accent">{t.points}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        );
      })()}

      {/* recent sims */}
      <section className="reveal">
        <SectionLabel index="04">Recent Simulations</SectionLabel>
        {sims.length === 0 ? (
          <div className="arrow-link text-xl display" onClick={() => nav('/lab')}>
            No simulations yet — open the Lab <span className="arrow">→</span>
          </div>
        ) : (
          <div>
            {sims.slice(0, 6).map(s => (
              <div key={s.id} className="grid grid-cols-3 items-baseline gap-4 py-3 border-themed"
                style={{ borderTopWidth: 1 }}>
                <span className="text-lg truncate">{s.teamA?.name} v {s.teamB?.name}</span>
                <span className="display text-lg text-accent text-center">{s.mostLikelyScore}</span>
                <span className="label text-right">{new Date(s.timestamp).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
