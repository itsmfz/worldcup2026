import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import Flag from '../components/Flag.jsx';

function pct(x) { return `${(x * 100).toFixed(1)}%`; }

export default function Forecast() {
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState({});
  const [iterations, setIterations] = useState(1500);
  const [injuries, setInjuries] = useState(false);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.lastForecast().then(d => { if (!d.empty) setData(d); }).catch(() => {});
    api.teams().then(ts => {
      const map = {};
      for (const t of ts) map[t.name] = { iso: t.iso, code: t.code };
      setMeta(map);
    }).catch(() => {});
  }, []);

  async function run() {
    setRunning(true); setErr('');
    try {
      setData(await api.forecast({ iterations: Number(iterations), injuries }));
    } catch (e) { setErr(e.message); }
    finally { setRunning(false); }
  }

  const teams = data?.teams || [];
  const champ = teams[0];
  const titleRace = teams.slice(0, 12);
  const byGroup = useMemo(() => {
    const m = {};
    for (const t of teams) (m[t.group] = m[t.group] || []).push(t);
    for (const g of Object.keys(m)) m[g].sort((a, b) => b.pKnockout - a.pKnockout);
    return Object.entries(m).sort(([a], [b]) => a.localeCompare(b));
  }, [teams]);
  const TF = ({ name, big }) => (
    <Flag iso={meta[name]?.iso} code={meta[name]?.code}
      className={`${big ? 'h-12 lg:h-16 w-auto rounded' : 'w-5 h-3.5 rounded-sm inline-block align-middle mr-1.5'}`}
      style={big ? { boxShadow: '0 0 0 1px var(--border)' } : undefined} />
  );

  return (
    <div className="space-y-12">
      <header className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Forecast</span>
          <span className="hairline flex-1" />
          <span className="label">Whole-Tournament Monte Carlo</span>
        </div>
        <h1 className="display text-6xl lg:text-8xl">Who<br />Wins<span className="text-accent">?</span></h1>
      </header>

      <section className="card reveal flex flex-wrap items-end gap-5">
        <label className="block">
          <div className="label mb-1">Tournament runs</div>
          <input type="number" className="input w-36" min={100} max={5000} step={100}
            value={iterations} onChange={e => setIterations(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 cursor-pointer pb-2.5">
          <input type="checkbox" checked={injuries} onChange={e => setInjuries(e.target.checked)}
            className="w-4 h-4 accent-[#1ad27a]" />
          <span className="text-sm">Model injury risk</span>
        </label>
        <button className="btn btn-primary" onClick={run} disabled={running}>
          {running ? 'Simulating…' : 'Run forecast'}
        </button>
        {err && <span className="label" style={{ color: '#e0a82e' }}>{err}</span>}
      </section>

      {running && (
        <div className="card text-center py-12 reveal">
          <div className="display text-3xl text-dim animate-pulse">
            Running {iterations} tournaments{injuries ? ' · injuries on' : ''}…
          </div>
        </div>
      )}

      {!data && !running && <p className="text-dim reveal">No forecast yet — hit “Run forecast”.</p>}

      {data && !running && (
        <>
          <p className="label reveal">
            {data.iterations.toLocaleString()} runs · {data.injuries ? 'injuries modelled' : 'no injuries'} ·{' '}
            {data.teamsWithSquads}/{data.totalTeams} squads loaded · {new Date(data.ranAt).toLocaleString()}
          </p>

          {champ && (
            <section className="reveal">
              <div className="flex items-center gap-3 mb-4">
                <span className="label">Projected Champion</span><span className="hairline flex-1" />
              </div>
              <div className="flex flex-wrap items-end gap-6">
                <h2 className="display text-6xl lg:text-8xl flex items-center gap-4">
                  <TF name={champ.name} big /> {champ.name}
                </h2>
                <div>
                  <div className="display text-5xl text-accent">{pct(champ.pWin)}</div>
                  <div className="label mt-1">to lift the trophy</div>
                </div>
              </div>
              <p className="text-dim mt-3">
                Final {pct(champ.pFinal)} · Semis {pct(champ.pSF)} · Knockouts {pct(champ.pKnockout)}
              </p>
            </section>
          )}

          {/* title race */}
          <section className="reveal">
            <div className="flex items-center gap-3 mb-5">
              <span className="label">01</span><span className="hairline flex-1" />
              <span className="label">Title Race</span>
            </div>
            <div className="space-y-2">
              {titleRace.map((t, i) => (
                <div key={t.name} className="flex items-center gap-3">
                  <span className="label w-6">{String(i + 1).padStart(2, '0')}</span>
                  <span className="w-44 truncate text-sm"><TF name={t.name} /> {t.name}</span>
                  <div className="flex-1 h-3 bg-surface-2 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(1, t.pWin * 100)}%`, background: 'var(--accent)' }} />
                  </div>
                  <span className="display text-base w-16 text-right">{pct(t.pWin)}</span>
                </div>
              ))}
            </div>
          </section>

          {/* full table */}
          <section className="reveal">
            <div className="flex items-center gap-3 mb-5">
              <span className="label">02</span><span className="hairline flex-1" />
              <span className="label">Round-by-Round Odds</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="label text-right">
                    <th className="text-left pb-3">Team</th><th className="pb-3">Grp</th>
                    <th className="pb-3">Knockouts</th><th className="pb-3">Last 16</th>
                    <th className="pb-3">Quarters</th><th className="pb-3">Semis</th>
                    <th className="pb-3">Final</th><th className="pb-3">Win</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((t, i) => (
                    <tr key={t.name} className="border-themed text-right" style={{ borderTopWidth: 1 }}>
                      <td className="text-left py-2.5">
                        <span className="text-dim mr-2">{i + 1}</span><TF name={t.name} /> {t.name}
                        {!t.hasSquad && <span className="pill ml-2">no squad</span>}
                      </td>
                      <td className="text-dim">{t.group}</td>
                      <td>{pct(t.pKnockout)}</td><td>{pct(t.pR16)}</td>
                      <td>{pct(t.pQF)}</td><td>{pct(t.pSF)}</td><td>{pct(t.pFinal)}</td>
                      <td className="display text-accent">{pct(t.pWin)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* groups */}
          <section className="reveal">
            <div className="flex items-center gap-3 mb-5">
              <span className="label">03</span><span className="hairline flex-1" />
              <span className="label">Group Qualification</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-surface-2">
              {byGroup.map(([g, ts]) => (
                <div key={g} className="bg-surface p-4">
                  <div className="display text-xl mb-2">Group {g}</div>
                  <ul className="text-xs space-y-1.5">
                    {ts.map((t, i) => (
                      <li key={t.name} className="flex justify-between">
                        <span className={i < 2 ? '' : 'text-dim'}><TF name={t.name} /> {t.name}</span>
                        <span className={i < 2 ? 'text-accent' : 'text-dim'}>{pct(t.pKnockout)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <p className="label reveal">
            Knockout bracket is an approximate seeded model — group-qualification odds are exact, deep-run odds indicative.
          </p>
        </>
      )}
    </div>
  );
}
