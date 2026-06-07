import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import PlayerCard from '../components/PlayerCard.jsx';
import Flag from '../components/Flag.jsx';

// Map any position string to one of the 4 lines (mirrors the engine).
function lineOf(pos) {
  const p = (pos || '').toUpperCase().trim();
  if (p === 'GK' || p.startsWith('G')) return 'GK';
  if (['MF', 'DM', 'CM', 'AM', 'RM', 'LM'].includes(p)) return 'MF';
  if (['DF', 'CB', 'LB', 'RB', 'WB'].includes(p) || p.startsWith('D')) return 'DF';
  if (['FW', 'ST', 'CF', 'LW', 'RW'].includes(p) || p.startsWith('F') || p.startsWith('S')) return 'FW';
  if (p.startsWith('M')) return 'MF';
  return 'MF';
}

export default function SquadManager() {
  const [teams, setTeams] = useState([]);
  const [active, setActive] = useState(null);
  const [team, setTeam] = useState(null);
  const [editing, setEditing] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [predicted, setPredicted] = useState(null);
  const [predErr, setPredErr] = useState('');
  const [adopting, setAdopting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');

  useEffect(() => { api.teams().then(setTeams).catch(() => {}); }, []);
  useEffect(() => {
    if (!active) return;
    api.team(active).then(setTeam).catch(() => setTeam(null));
  }, [active]);

  // reset position filter when switching teams
  useEffect(() => { setPosFilter('ALL'); }, [active]);

  // Fetch a predicted squad for nations that haven't announced yet.
  useEffect(() => {
    setPredicted(null); setPredErr('');
    if (team && (team.squad || []).length === 0) {
      api.predictedSquad(team.code).then(setPredicted).catch(e => setPredErr(e.message));
    }
  }, [team]);

  async function refreshAll() {
    setRefreshing(true);
    setRefreshMsg('Pulling latest from Wikipedia + EA FC…');
    try {
      const r = await api.refreshSquads();
      const w = r.wikipedia?.summary || 'squads refreshed';
      const fc = r.ea_fc?.summary || '';
      setRefreshMsg(`${w} · ${fc} (${Math.round(r.durationMs / 1000)}s)`);
      setTeams(await api.teams());
      if (active) setTeam(await api.team(active));
    } catch (e) { setRefreshMsg(`Error: ${e.message}`); }
    finally { setRefreshing(false); }
  }

  async function adoptPredicted() {
    if (!predicted?.squad?.length) return;
    setAdopting(true);
    try {
      for (const p of predicted.squad) await api.savePlayer(active, p);
      setTeam(await api.team(active));
    } catch (e) { alert(e.message); }
    finally { setAdopting(false); }
  }

  async function onSync() {
    setSyncMsg('syncing from Wikipedia…');
    try {
      const r = await api.syncTeam(active);
      setTeam(r.team);
      setSyncMsg(`synced ${r.synced} players (${r.squad_type} squad)`);
    } catch (e) { setSyncMsg(e.message); }
  }

  async function onParseImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    try {
      const r = await api.parseImage(file);
      for (const p of r.players) await api.savePlayer(active, p);
      setTeam(await api.team(active));
    } catch (err) { alert(err.message); }
    finally { setParsing(false); e.target.value = ''; }
  }

  async function saveEditing() {
    if (!editing) return;
    await api.savePlayer(active, editing);
    setTeam(await api.team(active));
    setEditing(null);
  }

  async function removePlayer(p) {
    if (!confirm(`Remove ${p.name}?`)) return;
    await api.deletePlayer(active, p.id);
    setTeam(await api.team(active));
  }

  // ---- nation index ----
  if (!active) {
    return (
      <div className="space-y-10">
        <header className="reveal">
          <div className="flex items-center gap-3 mb-6">
            <span className="label">Squads</span>
            <span className="hairline flex-1" />
            <span className="label">{teams.length} Nations</span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h1 className="display text-6xl lg:text-8xl">Squad<br />Manager</h1>
            <button className="btn btn-ghost" onClick={refreshAll} disabled={refreshing}
              title="Re-pull squads from Wikipedia and re-import EA FC ratings">
              {refreshing ? 'Pulling…' : '↻ Pull latest'}
            </button>
          </div>
          {refreshMsg && <p className="label mt-3">{refreshMsg}</p>}
        </header>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-px bg-surface-2 reveal">
          {teams.map(t => (
            <button key={t.code} onClick={() => setActive(t.code)}
              className="bg-surface p-5 text-left card-hover relative overflow-hidden">
              <Flag iso={t.iso} code={t.code} silhouette
                style={{ position: 'absolute', right: '-14%', top: '50%', transform: 'translateY(-50%)', width: '78%', height: 'auto' }} />
              <div className="relative">
                <div className="flex items-center gap-2 mb-2">
                  <Flag iso={t.iso} code={t.code} className="w-7 h-5 rounded-sm"
                    style={{ boxShadow: '0 0 0 1px var(--border)' }} />
                  <span className="label">{t.code}</span>
                </div>
                <div className="display text-lg leading-none">{t.name}</div>
                <div className="flex items-center justify-between mt-3">
                  <span className="pill">Grp {t.group}</span>
                  <span className="label">{t.squad_count} players</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ---- team detail ----
  return (
    <div className="space-y-8">
      <button onClick={() => { setActive(null); setTeam(null); }} className="arrow-link label">
        <span className="arrow" style={{ transform: 'scaleX(-1)' }}>→</span> All nations
      </button>
      {team && (
        <>
          <header className="reveal">
            <div className="flex items-center gap-3 mb-4">
              <span className="label">Group {team.group}</span>
              <span className="hairline flex-1" />
              <span className="label">{(team.squad || []).length} players</span>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h1 className="display text-5xl lg:text-7xl flex items-center gap-4">
                <Flag iso={team.iso} code={team.code} className="h-11 lg:h-14 w-auto rounded"
                  style={{ boxShadow: '0 0 0 1px var(--border)' }} />
                {team.name}
              </h1>
              <div className="flex flex-wrap gap-2">
                <button onClick={onSync} className="btn btn-ghost">Sync · Wikipedia</button>
                <label className="btn btn-ghost" style={{ cursor: 'pointer' }}>
                  {parsing ? 'Parsing…' : 'Parse Image'}
                  <input type="file" accept="image/*" className="hidden" onChange={onParseImage} disabled={parsing} />
                </label>
                <button onClick={() => setEditing({})} className="btn btn-primary">+ Add player</button>
              </div>
            </div>
            {syncMsg && <p className="label mt-3">{syncMsg}</p>}
          </header>

          {(team.squad || []).length > 0 && (() => {
            const LINES = [
              { key: 'GK', label: 'Goalkeepers' },
              { key: 'DF', label: 'Defenders' },
              { key: 'MF', label: 'Midfielders' },
              { key: 'FW', label: 'Forwards' },
            ];
            const byLine = { GK: [], DF: [], MF: [], FW: [] };
            for (const p of team.squad) byLine[lineOf(p.position)].push(p);
            for (const k of Object.keys(byLine)) {
              byLine[k].sort((a, b) => (b.rating || 0) - (a.rating || 0));
            }
            const shown = posFilter === 'ALL' ? LINES : LINES.filter(l => l.key === posFilter);
            return (
              <div className="reveal space-y-8">
                {/* position filter */}
                <div className="flex flex-wrap gap-1.5">
                  {[{ key: 'ALL', label: 'All' }, ...LINES].map(l => (
                    <button key={l.key} onClick={() => setPosFilter(l.key)}
                      className={`pill ${posFilter === l.key ? 'pill-accent' : ''}`}
                      style={{ cursor: 'pointer', padding: '6px 12px' }}>
                      {l.label}
                      <span className="ml-1.5 opacity-60">
                        {l.key === 'ALL' ? team.squad.length : byLine[l.key].length}
                      </span>
                    </button>
                  ))}
                </div>

                {shown.map(line => (
                  byLine[line.key].length > 0 && (
                    <section key={line.key}>
                      <div className="flex items-center gap-3 mb-3">
                        <span className="label">{line.label}</span>
                        <span className="hairline flex-1" />
                        <span className="label">{byLine[line.key].length}</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {byLine[line.key].map(p => (
                          <PlayerCard key={p.id} player={p} onEdit={setEditing} onDelete={removePlayer} />
                        ))}
                      </div>
                    </section>
                  )
                ))}
              </div>
            );
          })()}
          {(team.squad || []).length === 0 && (
            <section className="reveal">
              <div className="flex items-center gap-3 mb-3">
                <span className="label">Predicted Squad</span>
                <span className="hairline flex-1" />
                {predicted && <span className="label">{predicted.count} players</span>}
              </div>
              <p className="text-dim text-sm mb-4">
                {team.name} hasn't announced its 2026 squad. Below is the current national-team
                call-up pool — a <span className="text-accent">prediction based on recent selections</span>,
                not the official list. Sync from Wikipedia once it's confirmed.
              </p>
              {!predicted && !predErr && <p className="text-dim">Loading predicted squad…</p>}
              {predErr && <p className="text-dim">Couldn't load a prediction ({predErr}). Sync, parse or add manually.</p>}
              {predicted && (
                <>
                  <button className="btn btn-primary mb-4" onClick={adoptPredicted} disabled={adopting}>
                    {adopting ? 'Adding…' : 'Use as this team’s squad'}
                  </button>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {predicted.squad.map((p, i) => <PredictedCard key={i} p={p} />)}
                  </div>
                </>
              )}
            </section>
          )}
        </>
      )}

      {editing && (
        <EditorModal player={editing} onClose={() => setEditing(null)} onSave={saveEditing} onChange={setEditing} />
      )}
    </div>
  );
}

function EditorModal({ player, onClose, onSave, onChange }) {
  const set = (k, v) => onChange({ ...player, [k]: v });
  const setPP = (k, v) => onChange({ ...player, pitch_performance: { ...(player.pitch_performance || {}), [k]: Number(v) } });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div className="card max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h3 className="display text-3xl mb-5">{player.name ? 'Edit' : 'New'} player</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><input className="input w-full" value={player.name || ''} onChange={e => set('name', e.target.value)} /></Field>
          <Field label="Club"><input className="input w-full" value={player.club || ''} onChange={e => set('club', e.target.value)} /></Field>
          <Field label="Position"><input className="input w-full" value={player.position || ''} onChange={e => set('position', e.target.value)} /></Field>
          <Field label="Age"><input type="number" className="input w-full" value={player.age || 0} onChange={e => set('age', Number(e.target.value))} /></Field>
          <Field label="Rating"><input type="number" className="input w-full" value={player.rating || 0} onChange={e => set('rating', Number(e.target.value))} /></Field>
          <Field label="Form score"><input type="number" className="input w-full" value={player.form_score || 0} onChange={e => set('form_score', Number(e.target.value))} /></Field>
          <Field label="Goals / 90"><input type="number" step="0.01" className="input w-full" value={player.goals_per_90 || 0} onChange={e => set('goals_per_90', Number(e.target.value))} /></Field>
          <Field label="Assists / 90"><input type="number" step="0.01" className="input w-full" value={player.assists_per_90 || 0} onChange={e => set('assists_per_90', Number(e.target.value))} /></Field>
          <Field label="Defensive actions / 90"><input type="number" step="0.1" className="input w-full" value={player.defensive_actions_per_90 || 0} onChange={e => set('defensive_actions_per_90', Number(e.target.value))} /></Field>
          <Field label="Big-tournament perf"><input type="number" className="input w-full" value={player.big_tournament_performance || 0} onChange={e => set('big_tournament_performance', Number(e.target.value))} /></Field>
          <Field label="Injury risk %"><input type="number" className="input w-full" value={player.injury_risk || 0} onChange={e => set('injury_risk', Number(e.target.value))} /></Field>
          <Field label="Pressure rating"><input type="number" className="input w-full" value={player.pressure_rating || 0} onChange={e => set('pressure_rating', Number(e.target.value))} /></Field>
        </div>
        <div className="label mt-5 mb-2">Pitch performance</div>
        <div className="grid grid-cols-3 gap-2">
          {['natural_grass', 'artificial_turf', 'high_altitude', 'hot_climate', 'cold_climate', 'indoor_dome'].map(k => (
            <Field key={k} label={k.replace(/_/g, ' ')}>
              <input type="number" className="input w-full" value={player.pitch_performance?.[k] ?? 75} onChange={e => setPP(k, e.target.value)} />
            </Field>
          ))}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={onSave}>Save</button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="label mb-1">{label}</div>
      {children}
    </label>
  );
}

function PredictedCard({ p }) {
  const [err, setErr] = useState(false);
  const initials = (p.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="card flex items-center gap-3">
      <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-surface-2"
        style={{ boxShadow: '0 0 0 1px var(--border)' }}>
        {p.photo && !err
          ? <img src={p.photo} alt="" className="w-full h-full object-cover" onError={() => setErr(true)} />
          : <span className="label" style={{ fontSize: 11 }}>{initials}</span>}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold truncate">{p.name}</span>
          <span className="pill">{p.position}</span>
        </div>
        <div className="label mt-0.5">
          {p.shirt_number ? `#${p.shirt_number} · ` : ''}age {p.age || '—'}
        </div>
      </div>
    </div>
  );
}
