import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

function pct(x) { return `${(x * 100).toFixed(1)}%`; }

function SectionLabel({ index, children, right }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <span className="label">{index}</span>
      <span className="hairline flex-1" />
      <span className="label">{children}</span>
      {right}
    </div>
  );
}

function LineBar({ label, a, b }) {
  const total = (a + b) || 1;
  const aPct = (a / total) * 100;
  return (
    <div className="mb-2.5">
      <div className="flex justify-between label">
        <span>{a.toFixed(2)}</span><span>{label}</span><span>{b.toFixed(2)}</span>
      </div>
      <div className="flex h-2 rounded-full overflow-hidden mt-1">
        <div style={{ width: `${aPct}%`, background: 'var(--accent)' }} />
        <div style={{ width: `${100 - aPct}%`, background: '#e0a82e' }} />
      </div>
    </div>
  );
}

function DataSourceBadge({ dataSource }) {
  if (!dataSource) return null;
  const real = ['api', 'mixed'];
  const isReal = real.includes(dataSource.teamA) && real.includes(dataSource.teamB);
  return (
    <span className={`pill ${isReal ? 'pill-accent' : ''}`}
      title="Estimated = derived from caps/club/age. API = real 2022-25 stats from API-Football.">
      {isReal ? 'API stats' : 'Estimated stats'}
    </span>
  );
}

export default function SimResults({ result }) {
  if (!result) return null;
  const { teamA, teamB, drawPct, topScores = [], heatmap = [], h2h, keyPlayers = [],
    formations, dataSource, modifiers } = result;

  const xgData = [
    { name: teamA.name, xg: teamA.avgXg },
    { name: teamB.name, xg: teamB.avgXg },
  ];
  const maxHeat = Math.max(0.001, ...heatmap.flat());
  const linesA = modifiers?.teamA?.lines;
  const linesB = modifiers?.teamB?.lines;

  return (
    <div className="space-y-12">
      {/* tactical setup */}
      {linesA && linesB && (
        <section className="reveal">
          <SectionLabel index="01" right={<DataSourceBadge dataSource={dataSource} />}>Tactical Setup</SectionLabel>
          <div className="flex items-center justify-between mb-4">
            <span className="display text-2xl">{teamA.code} <span className="pill pill-accent ml-1">{formations?.teamA}</span></span>
            <span className="label">formation</span>
            <span className="display text-2xl"><span className="pill ml-1" style={{ background: '#e0a82e', color: '#1a1200' }}>{formations?.teamB}</span> {teamB.code}</span>
          </div>
          <LineBar label="Attack" a={linesA.attack} b={linesB.attack} />
          <LineBar label="Midfield" a={linesA.midfield} b={linesB.midfield} />
          <LineBar label="Defense" a={linesA.defense} b={linesB.defense} />
          {linesA.pressing != null && linesB.pressing != null && (
            <LineBar label="Pressing" a={linesA.pressing} b={linesB.pressing} />
          )}
        </section>
      )}

      {/* outcome */}
      <section className="reveal">
        <SectionLabel index="02">Outcome Probability</SectionLabel>
        <div className="flex h-12 rounded-lg overflow-hidden">
          <div className="flex items-center justify-center text-sm font-bold" style={{ width: `${teamA.winPct * 100}%`, background: 'var(--accent)', color: 'var(--accent-ink)' }}>{pct(teamA.winPct)}</div>
          <div className="flex items-center justify-center text-sm font-bold surface-2" style={{ width: `${drawPct * 100}%` }}>{pct(drawPct)}</div>
          <div className="flex items-center justify-center text-sm font-bold" style={{ width: `${teamB.winPct * 100}%`, background: '#e0a82e', color: '#1a1200' }}>{pct(teamB.winPct)}</div>
        </div>
        <div className="flex justify-between label mt-2">
          <span>{teamA.name} win</span><span>Draw</span><span>{teamB.name} win</span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* xG */}
        <section className="reveal">
          <SectionLabel index="03">Expected Goals</SectionLabel>
          <div style={{ width: '100%', height: 180 }}>
            <ResponsiveContainer>
              <BarChart data={xgData}>
                <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={11} />
                <YAxis stroke="var(--text-dim)" fontSize={11} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} cursor={{ fill: 'var(--surface-2)' }} />
                <Bar dataKey="xg" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* top scorelines */}
        <section className="reveal">
          <SectionLabel index="04">Top Scorelines</SectionLabel>
          <ul className="space-y-2">
            {topScores.map(s => (
              <li key={s.score} className="flex items-center gap-3 text-sm">
                <span className="display w-12">{s.score}</span>
                <div className="flex-1 h-1.5 surface-2 rounded-full">
                  <div className="h-full rounded-full" style={{ width: `${s.frequency * 100}%`, background: 'var(--accent)' }} />
                </div>
                <span className="text-dim w-14 text-right">{pct(s.frequency)}</span>
              </li>
            ))}
          </ul>
          <p className="label mt-3">Most likely · <span className="text-accent">{result.mostLikelyScore}</span></p>
        </section>
      </div>

      {/* heatmap */}
      <section className="reveal">
        <SectionLabel index="05">Scoreline Heatmap · {teamA.code} rows / {teamB.code} cols</SectionLabel>
        <div className="inline-block overflow-x-auto">
          <div className="flex">
            <div className="w-7" />
            {Array.from({ length: 8 }).map((_, c) => <div key={c} className="w-9 text-center label">{c}</div>)}
          </div>
          {heatmap.map((row, r) => (
            <div key={r} className="flex items-center">
              <div className="w-7 label text-right pr-1">{r}</div>
              {row.map((v, c) => {
                const t = v / maxHeat;
                return (
                  <div key={c} className="w-9 h-9 m-0.5 rounded flex items-center justify-center text-[9px]"
                    style={{ background: `rgba(26,210,122,${0.05 + t * 0.9})`, color: t > 0.55 ? '#08160d' : 'var(--text-dim)' }}
                    title={`${r}-${c}: ${pct(v)}`}>
                    {v > 0.02 ? pct(v) : ''}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {/* H2H */}
      {h2h && (
        <section className="reveal">
          <SectionLabel index="06">Head to Head</SectionLabel>
          <div className="grid grid-cols-3 gap-px bg-surface-2 text-center">
            {[[h2h.wins, `${teamA.code} wins`], [h2h.draws, 'Draws'], [h2h.losses, `${teamB.code} wins`]].map(([n, l], i) => (
              <div key={i} className="bg-surface py-4">
                <div className="display text-4xl">{n}</div>
                <div className="label mt-1">{l}</div>
              </div>
            ))}
          </div>
          {h2h.last6?.length > 0 && (
            <p className="label mt-3">Recent · {h2h.last6.map((m, i) => <span key={i} className="mr-2">{m.scoreA}–{m.scoreB}</span>)}</p>
          )}
        </section>
      )}

      {/* key players */}
      {keyPlayers.length > 0 && (
        <section className="reveal">
          <SectionLabel index="07">Key Player Impact · {teamA.code}</SectionLabel>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {keyPlayers.map(kp => (
              <div key={kp.player} className="flex justify-between items-center surface-2 rounded-lg px-4 py-3">
                <div>
                  <div className="font-semibold">{kp.player}</div>
                  <div className="label">{kp.position} · rating {kp.rating}</div>
                </div>
                <div className="display text-lg" style={{ color: kp.delta < 0 ? '#e0533e' : 'var(--accent)' }}>
                  {(kp.delta * 100).toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
          <p className="label mt-2">Δ = change in {teamA.code} win % if the player is removed</p>
        </section>
      )}
    </div>
  );
}
