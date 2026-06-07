import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import SimResults from '../components/SimResults.jsx';

const FORMATIONS = ['4-3-3', '4-4-2', '4-2-3-1', '4-5-1', '3-5-2', '3-4-3', '5-3-2', '5-4-1'];

export default function SimLab() {
  const [searchParams] = useSearchParams();
  const [teams, setTeams] = useState([]);
  const [venues, setVenues] = useState([]);
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [formationA, setFormationA] = useState('4-3-3');
  const [formationB, setFormationB] = useState('4-3-3');
  const [venueId, setVenueId] = useState('');
  const [stage, setStage] = useState('group');
  const [iterations, setIterations] = useState(1000);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const autoRan = useRef(false);

  useEffect(() => {
    api.teams().then(setTeams).catch(() => {});
    api.venues().then(setVenues).catch(() => {});
  }, []);

  async function runWith(p) {
    if (!p.teamA || !p.teamB || p.teamA === p.teamB) { setErr('Pick two different teams.'); return; }
    setRunning(true); setErr(''); setResult(null);
    try {
      setResult(await api.simulate({
        teamA: p.teamA, teamB: p.teamB, venueId: p.venueId, stage: p.stage,
        formationA: p.formationA, formationB: p.formationB,
        iterations: Number(p.iterations), impact: true,
      }));
    } catch (e) { setErr(e.message); }
    finally { setRunning(false); }
  }

  function run() {
    runWith({ teamA, teamB, venueId, stage, formationA, formationB, iterations });
  }

  // Auto-run when arriving from a clicked fixture (/lab?a=MEX&b=RSA&venue=...&stage=)
  useEffect(() => {
    if (autoRan.current || !teams.length) return;
    const a = searchParams.get('a');
    const b = searchParams.get('b');
    if (!a || !b) return;
    autoRan.current = true;
    const v = searchParams.get('venue') || '';
    const st = searchParams.get('stage') || 'group';
    setTeamA(a); setTeamB(b); setVenueId(v); setStage(st);
    runWith({ teamA: a, teamB: b, venueId: v, stage: st, formationA, formationB, iterations });
  }, [teams]); // eslint-disable-line react-hooks/exhaustive-deps

  const teamOpts = teams.map(t => ({ value: t.code, label: `${t.name}` }));
  const formationOpts = FORMATIONS.map(f => ({ value: f, label: f }));
  const teamName = c => teams.find(t => t.code === c)?.name || c;

  return (
    <div className="space-y-12">
      <header className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Simulation</span>
          <span className="hairline flex-1" />
          <span className="label">Monte Carlo Engine</span>
        </div>
        <h1 className="display text-6xl lg:text-8xl">Sim<br />Lab</h1>
        {searchParams.get('a') && (
          <p className="text-dim mt-4">
            From fixtures — {teamName(searchParams.get('a'))} v {teamName(searchParams.get('b'))}
          </p>
        )}
      </header>

      <section className="card reveal">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Select label="Team A" value={teamA} onChange={setTeamA} options={teamOpts} />
          <Select label="Formation A" value={formationA} onChange={setFormationA} options={formationOpts} noBlank />
          <Select label="Team B" value={teamB} onChange={setTeamB} options={teamOpts} />
          <Select label="Formation B" value={formationB} onChange={setFormationB} options={formationOpts} noBlank />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
          <Select label="Venue" value={venueId} onChange={setVenueId}
            options={[{ value: '', label: '— neutral —' }, ...venues.map(v => ({ value: v.id, label: `${v.name} (${v.city})` }))]} noBlank />
          <Select label="Stage" value={stage} onChange={setStage} noBlank options={[
            { value: 'group', label: 'Group stage' }, { value: 'r32', label: 'Round of 32' },
            { value: 'r16', label: 'Round of 16' }, { value: 'qf', label: 'Quarter-final' },
            { value: 'sf', label: 'Semi-final' }, { value: 'final', label: 'Final' },
          ]} />
          <label className="block">
            <div className="label mb-1">Iterations</div>
            <input type="number" className="input w-full" value={iterations} min={100} max={10000} step={100}
              onChange={e => setIterations(e.target.value)} />
          </label>
        </div>
        <div className="mt-6 flex items-center gap-4">
          <button className="btn btn-primary" onClick={run} disabled={running}>
            {running ? 'Running…' : `Run ${iterations} simulations`}
          </button>
          {err && <span className="label" style={{ color: '#e0a82e' }}>{err}</span>}
        </div>
      </section>

      {running && (
        <div className="card text-center py-12 reveal">
          <div className="display text-3xl text-dim animate-pulse">Crunching {iterations} matches…</div>
        </div>
      )}

      {result && <SimResults result={result} />}
    </div>
  );
}

function Select({ label, value, onChange, options, noBlank }) {
  return (
    <label className="block">
      <div className="label mb-1">{label}</div>
      <select className="input w-full" value={value} onChange={e => onChange(e.target.value)}>
        {!noBlank && <option value="">— select —</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
