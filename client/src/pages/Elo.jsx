import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import Flag from '../components/Flag.jsx';

function n(x, d = 3) { return Number(x).toFixed(d); }

export default function Elo() {
  const [data, setData] = useState(null);
  const [meta, setMeta] = useState({});
  const [err, setErr] = useState('');

  useEffect(() => {
    api.elo().then(d => { if (d.empty) setErr(d.hint); else setData(d); }).catch(e => setErr(e.message));
    api.teams().then(ts => {
      const m = {};
      for (const t of ts) m[t.code] = t.iso;
      setMeta(m);
    }).catch(() => {});
  }, []);

  const teams = data?.teams || [];
  const bt = data?.backtest;

  const naiveCombined = useMemo(() => {
    if (!bt) return null;
    const a = bt.wc2018, b = bt.wc2022;
    const tot = a.matches + b.matches;
    return {
      brier: (a.naive.brier * a.matches + b.naive.brier * b.matches) / tot,
      logLoss: (a.naive.logLoss * a.matches + b.naive.logLoss * b.matches) / tot,
      rps: (a.naive.rps * a.matches + b.naive.rps * b.matches) / tot,
    };
  }, [bt]);

  const rpsLift = bt && naiveCombined
    ? ((1 - bt.combined.rps / naiveCombined.rps) * 100).toFixed(1)
    : null;

  return (
    <div className="space-y-12">
      <header className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Elo Lab</span>
          <span className="hairline flex-1" />
          <span className="label">Experimental · Not Yet Integrated</span>
        </div>
        <h1 className="display text-6xl lg:text-8xl">Power<br />Ratings</h1>
        <p className="text-dim mt-4 max-w-2xl">
          A results-based Elo rating built from 49,257 internationals since 1872 — and
          backtested against the 2018 &amp; 2022 World Cups. This runs separately from the
          live Monte Carlo engine; it's shown here for evaluation.
        </p>
      </header>

      {err && <div className="card text-dim reveal">{err}</div>}

      {bt && (
        <section className="reveal">
          <div className="flex items-center gap-3 mb-5">
            <span className="label">01</span><span className="hairline flex-1" />
            <span className="label">Backtest · 128 World Cup Matches</span>
          </div>

          {/* headline */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-surface-2 mb-6">
            <Headline value={`${n(bt.combined.accuracy * 100, 1)}%`} label="Outcome accuracy" />
            <Headline value={n(bt.combined.rps)} label="Ranked prob. score" />
            <Headline value={n(bt.combined.brier)} label="Brier score" />
            <Headline value={rpsLift ? `+${rpsLift}%` : '—'} label="Better than baseline" accent />
          </div>

          {/* per-tournament table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="label text-right">
                  <th className="text-left pb-3">Model</th>
                  <th className="pb-3">Matches</th><th className="pb-3">Accuracy</th>
                  <th className="pb-3">Brier ↓</th><th className="pb-3">Log-loss ↓</th><th className="pb-3">RPS ↓</th>
                </tr>
              </thead>
              <tbody>
                <Row label="Elo · 2018 WC" m={bt.wc2018.matches} r={bt.wc2018.elo} />
                <Row label="Elo · 2022 WC" m={bt.wc2022.matches} r={bt.wc2022.elo} />
                <Row label="Elo · combined" m={bt.combined.matches} r={bt.combined} bold />
                <Row label="Naive baseline" m={bt.combined.matches} r={naiveCombined} dim />
              </tbody>
            </table>
          </div>
          <p className="label mt-3">
            Lower Brier / log-loss / RPS is better. The Elo model beats a naive ⅓-⅓-⅓ guess
            on every metric — modest but real, measured skill.
          </p>
        </section>
      )}

      {teams.length > 0 && (
        <section className="reveal">
          <div className="flex items-center gap-3 mb-5">
            <span className="label">02</span><span className="hairline flex-1" />
            <span className="label">World Cup 2026 · Power Ratings</span>
          </div>
          <div className="space-y-1.5">
            {teams.map((t, i) => {
              const w = Math.max(2, Math.min(100, ((t.elo || 1450) - 1450) / (2300 - 1450) * 100));
              return (
                <div key={t.code} className="flex items-center gap-3">
                  <span className="label w-6">{String(i + 1).padStart(2, '0')}</span>
                  <Flag iso={meta[t.code]} code={t.code} className="w-5 h-3.5 rounded-sm shrink-0" />
                  <span className="w-44 truncate text-sm">{t.name}</span>
                  <span className="pill hidden sm:inline-flex">Grp {t.group}</span>
                  <div className="flex-1 h-3 bg-surface-2 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${w}%`, background: 'var(--accent)' }} />
                  </div>
                  <span className="display text-base w-14 text-right">{t.elo ? Math.round(t.elo) : '—'}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {data && (
        <p className="label reveal">
          Generated {new Date(data.generatedAt).toLocaleString()} · re-run with <code>npm run elo:test</code>
        </p>
      )}
    </div>
  );
}

function Headline({ value, label, accent }) {
  return (
    <div className="bg-surface p-5">
      <div className={`display text-3xl ${accent ? 'text-accent' : ''}`}>{value}</div>
      <div className="label mt-1">{label}</div>
    </div>
  );
}

function Row({ label, m, r, bold, dim }) {
  if (!r) return null;
  return (
    <tr className={`border-themed text-right ${dim ? 'text-dim' : ''}`} style={{ borderTopWidth: 1 }}>
      <td className={`text-left py-2.5 ${bold ? 'font-semibold' : ''}`}>{label}</td>
      <td>{m}</td>
      <td>{r.accuracy != null ? `${n(r.accuracy * 100, 1)}%` : '—'}</td>
      <td>{n(r.brier)}</td>
      <td>{n(r.logLoss)}</td>
      <td className={bold ? 'text-accent font-semibold' : ''}>{n(r.rps)}</td>
    </tr>
  );
}
