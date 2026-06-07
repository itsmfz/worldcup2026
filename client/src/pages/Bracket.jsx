import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import Flag from '../components/Flag.jsx';

async function simulatePair(a, b, stage) {
  const r = await api.simulate({ teamA: a, teamB: b, stage, iterations: 400, impact: false });
  const [sa, sb] = (r.mostLikelyScore || '0-0').split('-').map(Number);
  let winner;
  if (sa > sb) winner = a;
  else if (sb > sa) winner = b;
  else winner = r.teamA.winPct > r.teamB.winPct ? a : b;
  return { teamA: a, teamB: b, scoreA: sa, scoreB: sb, winner };
}

const STAGE_NAMES = {
  r32: 'Round of 32', r16: 'Round of 16', qf: 'Quarter-finals',
  sf: 'Semi-finals', final: 'Final',
};

export default function Bracket() {
  const [teams, setTeams] = useState([]);
  const [groupData, setGroupData] = useState(null);
  const [koRounds, setKoRounds] = useState([]);
  const [champion, setChampion] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');

  useEffect(() => { api.teams().then(setTeams).catch(() => {}); }, []);

  const codeMeta = useMemo(() => {
    const m = {};
    for (const t of teams) m[t.code] = { name: t.name, iso: t.iso };
    return m;
  }, [teams]);

  async function runTournament() {
    setRunning(true); setGroupData(null); setKoRounds([]); setChampion(''); setProgress('');
    try {
      const byGroup = {};
      for (const t of teams) (byGroup[t.group] = byGroup[t.group] || []).push(t);
      const groupNames = Object.keys(byGroup).sort();
      const gData = {};
      const winners = [], seconds = [], thirds = [];

      for (const g of groupNames) {
        const pool = byGroup[g];
        const table = pool.map(t => ({ code: t.code, pts: 0, gf: 0, ga: 0 }));
        const matches = [];
        for (let i = 0; i < pool.length; i++) {
          for (let j = i + 1; j < pool.length; j++) {
            setProgress(`Group ${g}: ${pool[i].code} v ${pool[j].code}`);
            const m = await simulatePair(pool[i].code, pool[j].code, 'group');
            matches.push(m);
            const a = table.find(r => r.code === pool[i].code);
            const b = table.find(r => r.code === pool[j].code);
            a.gf += m.scoreA; a.ga += m.scoreB;
            b.gf += m.scoreB; b.ga += m.scoreA;
            if (m.scoreA > m.scoreB) a.pts += 3;
            else if (m.scoreB > m.scoreA) b.pts += 3;
            else { a.pts += 1; b.pts += 1; }
          }
        }
        table.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
        table[0].qualified = true;
        table[1].qualified = true;
        gData[g] = { matches, table };
        winners.push({ ...table[0], group: g });
        seconds.push({ ...table[1], group: g });
        thirds.push({ ...table[2], group: g });
      }

      const bestThirds = thirds
        .sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga))
        .slice(0, 8);
      const thirdCodes = new Set(bestThirds.map(t => t.code));
      for (const g of groupNames) {
        const t3 = gData[g].table[2];
        if (thirdCodes.has(t3.code)) t3.qualified = true;
      }
      setGroupData(gData);

      // knockout
      const r32 = [...winners, ...seconds, ...bestThirds]
        .sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga));
      let bracket = r32.map(t => t.code);
      const rounds = [];
      for (const stage of ['r32', 'r16', 'qf', 'sf', 'final']) {
        const ms = [], next = [];
        for (let i = 0; i < bracket.length; i += 2) {
          const a = bracket[i], b = bracket[i + 1];
          if (!b) { next.push(a); continue; }
          setProgress(`${STAGE_NAMES[stage]}: ${a} v ${b}`);
          const m = await simulatePair(a, b, stage);
          ms.push(m);
          next.push(m.winner);
        }
        rounds.push({ name: STAGE_NAMES[stage], matches: ms });
        bracket = next;
        if (bracket.length <= 1) break;
      }
      setKoRounds(rounds);
      setChampion(bracket[0]);
      setProgress('');
    } catch (e) { setProgress(`Error: ${e.message}`); }
    finally { setRunning(false); }
  }

  return (
    <div className="space-y-12">
      <header className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Bracket</span>
          <span className="hairline flex-1" />
          <span className="label">End-to-End Simulation</span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h1 className="display text-6xl lg:text-8xl">The<br />Bracket</h1>
          <button className="btn btn-primary" onClick={runTournament} disabled={running || !teams.length}>
            {running ? 'Simulating…' : 'Simulate entire tournament'}
          </button>
        </div>
        <p className="text-dim mt-4">
          Plays all 72 group games then the full knockout tree through the Monte Carlo engine.
        </p>
        {progress && <p className="label mt-3">{progress}</p>}
      </header>

      {!groupData && !running && (
        <p className="text-dim reveal">Hit “Simulate entire tournament” to project the whole World Cup.</p>
      )}

      {groupData && (
        <section className="reveal">
          <div className="flex items-center gap-3 mb-5">
            <span className="label">01</span><span className="hairline flex-1" />
            <span className="label">Group Stage</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(groupData).sort(([a], [b]) => a.localeCompare(b)).map(([g, d]) => (
              <GroupCard key={g} g={g} data={d} codeMeta={codeMeta} />
            ))}
          </div>
        </section>
      )}

      {koRounds.length > 0 && (
        <section className="reveal">
          <div className="flex items-center gap-3 mb-5">
            <span className="label">02</span><span className="hairline flex-1" />
            <span className="label">Knockout Bracket</span>
          </div>
          <div className="card overflow-hidden">
            <KnockoutBracket rounds={koRounds} champion={champion} codeMeta={codeMeta} />
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- group stage ----------

function GroupCard({ g, data, codeMeta }) {
  const nm = c => codeMeta[c]?.name || c;
  return (
    <div className="card">
      <div className="display text-2xl mb-3">Group {g}</div>

      {/* standings */}
      <div className="flex justify-between label mb-1"><span>Standings</span><span>Pts</span></div>
      <ul className="space-y-1 mb-4">
        {data.table.map((r, i) => (
          <li key={r.code} className={`flex items-center gap-2 text-sm ${r.qualified ? '' : 'text-dim'}`}>
            <span className="label w-4">{i + 1}</span>
            <Flag iso={codeMeta[r.code]?.iso} code={r.code} className="w-5 h-3.5 rounded-sm shrink-0" />
            <span className="truncate flex-1">{nm(r.code)}</span>
            {r.qualified && <span className="pill pill-accent">Q</span>}
            <span className="display text-sm w-6 text-right">{r.pts}</span>
          </li>
        ))}
      </ul>

      {/* fixtures */}
      <div className="label mb-1">Results</div>
      <ul className="space-y-1">
        {data.matches.map((m, i) => (
          <li key={i} className="flex items-center gap-2 text-xs">
            <span className="flex-1 text-right truncate">{nm(m.teamA)}</span>
            <Flag iso={codeMeta[m.teamA]?.iso} code={m.teamA} className="w-4 h-3 rounded-sm" />
            <span className="display surface-2 rounded px-1.5">{m.scoreA}–{m.scoreB}</span>
            <Flag iso={codeMeta[m.teamB]?.iso} code={m.teamB} className="w-4 h-3 rounded-sm" />
            <span className="flex-1 truncate">{nm(m.teamB)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- knockout bracket ----------

function KnockoutBracket({ rounds, champion, codeMeta }) {
  if (!rounds.length) return null;
  const colHeight = Math.max(rounds[0].matches.length * 76, 360);
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex gap-4 min-w-max">
        {rounds.map((round, ri) => (
          <div key={ri} className="flex flex-col" style={{ minWidth: 188 }}>
            <div className="label mb-3">{round.name}</div>
            <div className="flex-1 flex flex-col justify-around" style={{ minHeight: colHeight }}>
              {round.matches.map((m, mi) => <MatchBox key={mi} m={m} codeMeta={codeMeta} />)}
            </div>
          </div>
        ))}
        <div className="flex flex-col" style={{ minWidth: 170 }}>
          <div className="label mb-3">Champion</div>
          <div className="flex-1 flex flex-col justify-around" style={{ minHeight: colHeight }}>
            <div className="card text-center" style={{ borderColor: 'var(--accent)' }}>
              <Flag iso={codeMeta[champion]?.iso} code={champion}
                className="w-12 h-8 rounded mx-auto mb-2" style={{ boxShadow: '0 0 0 1px var(--border)' }} />
              <div className="display text-lg text-accent leading-tight">{codeMeta[champion]?.name || champion}</div>
              <div className="label mt-1">Winner</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MatchBox({ m, codeMeta }) {
  const aWin = m.winner === m.teamA;
  return (
    <div className="rounded-lg overflow-hidden surface-2" style={{ border: '1px solid var(--border)' }}>
      <TeamRow code={m.teamA} score={m.scoreA} win={aWin} codeMeta={codeMeta} />
      <div className="hairline" />
      <TeamRow code={m.teamB} score={m.scoreB} win={!aWin} codeMeta={codeMeta} />
    </div>
  );
}

function TeamRow({ code, score, win, codeMeta }) {
  const meta = codeMeta[code] || {};
  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5" style={{ opacity: win ? 1 : 0.5 }}>
      <Flag iso={meta.iso} code={code} className="w-5 h-3.5 rounded-sm shrink-0" />
      <span className={`text-sm truncate flex-1 ${win ? 'font-semibold' : ''}`}>{meta.name || code}</span>
      <span className={`text-sm font-semibold ${win ? 'text-accent' : ''}`}>{score ?? '–'}</span>
    </div>
  );
}
