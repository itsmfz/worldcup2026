import { useState } from 'react';

function Avatar({ player }) {
  const [err, setErr] = useState(false);
  const photo = player.photo
    || (player.api_football_id ? `https://media.api-sports.io/football/players/${player.api_football_id}.png` : null);
  const initials = (player.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-surface-2"
      style={{ boxShadow: '0 0 0 1px var(--border)' }}>
      {photo && !err
        ? <img src={photo} alt="" className="w-full h-full object-cover" onError={() => setErr(true)} />
        : <span className="label" style={{ fontSize: 12 }}>{initials}</span>}
    </div>
  );
}

export default function PlayerCard({ player, onEdit, onDelete }) {
  const risk = player.injury_risk || 0;
  const riskColor = risk < 20 ? 'var(--accent)' : risk < 50 ? '#e0a82e' : '#e0533e';
  const fc = player.ea_fc && player.ea_fc.overall != null ? player.ea_fc : null;

  // Prefer enriched API-Football values (same fields the Monte Carlo engine
  // resolves) over the seed-time estimates. `real_stats.matched` mirrors the
  // engine's usability guard, so we only trust it when that flag is set —
  // otherwise the top-level estimate (e.g. form 70) is the honest number.
  const real = player.real_stats?.matched ? player.real_stats : null;
  const goalsP90 = typeof real?.goals_per_90 === 'number' ? real.goals_per_90 : (player.goals_per_90 || 0);

  // Form priority: recent national-team warm-ups > club-season baseline > seed default.
  const recent = player.recent_form?.trusted ? player.recent_form : null;
  const form = recent ? recent.form_score
    : (typeof real?.form_score === 'number' ? real.form_score : (player.form_score || 0));
  const formTitle = recent
    ? `Current form — ${recent.matches} recent warm-up${recent.matches > 1 ? 's' : ''}: `
      + recent.log.map(l => `${l.opp} ${l.rating}${l.goals ? ` (${l.goals}g)` : ''}`).join(' · ')
    : (real ? 'Form from 2022-25 club seasons' : 'Estimated — no recent or enriched data');

  return (
    <div className="card card-hover">
      <div className="flex items-center gap-3">
        <div className="w-1 h-12 rounded-full shrink-0" style={{ background: riskColor }} title={`Injury risk: ${risk}%`} />
        <Avatar player={player} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="font-semibold truncate">{player.name || '—'}</div>
            <span className="pill">{player.position || '?'}</span>
            {player.club_logo && (
              <img src={player.club_logo} alt="" title={player.club}
                className="w-4 h-4 object-contain shrink-0" loading="lazy" />
            )}
            {player.injured && <span className="pill" style={{ color: '#e0533e' }}>injured</span>}
          </div>
          <div className="label mt-0.5 truncate" style={{ letterSpacing: '0.04em' }}>
            {player.club || 'Unattached'} · age {player.age || '?'}
          </div>
          <div className="flex gap-4 mt-2">
            <Stat value={player.rating || 0} label="Rating"
              title={real && real.avg_rating
                ? `Ability estimate (engine value). Real 2022-25 avg match rating: ${Number(real.avg_rating).toFixed(2)}/10`
                : 'Ability estimate from caps + international goals'} />
            <Stat value={Number(goalsP90).toFixed(2)} label="Goals / match" title="Goals per 90 minutes" />
            <Stat value={form} label={recent ? 'Form ●' : 'Form'} title={formTitle} accent={!!recent} />
            {recent
              ? <Stat value={`${recent.matches}`} label="warm-ups" title={formTitle} />
              : player.real_stats?.matched && <Stat value="✓" label="2022-25 data" title="Enriched from API-Football" />}
          </div>
        </div>
        <div className="flex flex-col gap-1 shrink-0">
          <button onClick={() => onEdit?.(player)} className="label" style={{ cursor: 'pointer' }}>Edit</button>
          <button onClick={() => onDelete?.(player)} className="label" style={{ cursor: 'pointer' }}>Remove</button>
        </div>
      </div>

      {fc && (
        <div className="mt-3 pt-3 flex items-center gap-3" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="flex items-baseline gap-1.5" title={`${fc.version || 'EA FC'} overall — display only`}>
            <span className="display text-xl text-accent">{fc.overall}</span>
            <span className="label">{fc.version || 'EA FC'}</span>
          </div>
          <div className="flex gap-3 ml-auto">
            {(fc.is_gk
              ? [['DIV', fc.diving], ['HAN', fc.handling], ['KIC', fc.kicking], ['REF', fc.reflexes], ['POS', fc.positioning]]
              : [['PAC', fc.pace], ['SHO', fc.shooting], ['PAS', fc.passing], ['DRI', fc.dribbling], ['DEF', fc.defending], ['PHY', fc.physical]]
            ).map(([k, v]) => (
              <span key={k} className="flex flex-col items-center leading-tight">
                <span className="text-sm font-semibold">{v ?? '–'}</span>
                <span className="label" style={{ fontSize: 8 }}>{k}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ value, label, title, accent }) {
  return (
    <span className="flex flex-col leading-tight" title={title}>
      <span className="text-sm font-semibold" style={accent ? { color: 'var(--accent)' } : undefined}>{value}</span>
      <span className="label" style={{ fontSize: 9 }}>{label}</span>
    </span>
  );
}
