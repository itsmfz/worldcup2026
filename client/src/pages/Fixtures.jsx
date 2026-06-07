import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import Flag from '../components/Flag.jsx';

const GROUPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function Fixtures() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [meta, setMeta] = useState({});
  const [venues, setVenues] = useState([]);
  const [filter, setFilter] = useState('all');
  const [team, setTeam] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.fixtures().then(setData).catch(e => setErr(e.message));
    api.teams().then(ts => {
      const map = {};
      for (const t of ts) map[t.name] = { iso: t.iso, code: t.code };
      setMeta(map);
    }).catch(() => {});
    api.venues().then(setVenues).catch(() => {});
  }, []);

  // map an openfootball ground ("Guadalajara (Zapopan)") to a venue id
  function venueIdForGround(ground) {
    if (!ground || !venues.length) return '';
    const g = ground.toLowerCase().split('(')[0].trim();
    const v = venues.find(x => {
      const c = (x.city || '').toLowerCase();
      return g.includes(c) || c.includes(g);
    });
    return v ? v.id : '';
  }

  // click a fixture -> Sim Lab, pre-filled and auto-run
  function openSim(m) {
    const a = meta[m.team1]?.code;
    const b = meta[m.team2]?.code;
    if (!a || !b) return; // knockout placeholders ("W73") aren't simulatable yet
    const stage = m.group ? 'group' : 'r16';
    navigate(`/lab?a=${a}&b=${b}&venue=${venueIdForGround(m.ground)}&stage=${stage}`);
  }

  const matches = data?.matches || [];

  const filtered = useMemo(() => {
    let list = matches;
    if (filter === 'ko') list = list.filter(m => !m.group);
    else if (filter !== 'all') list = list.filter(m => (m.group || '').toUpperCase().endsWith(filter));
    if (team.trim()) {
      const q = team.trim().toLowerCase();
      list = list.filter(m =>
        (m.team1 || '').toLowerCase().includes(q) || (m.team2 || '').toLowerCase().includes(q));
    }
    return list;
  }, [matches, filter, team]);

  const byDate = useMemo(() => {
    const map = new Map();
    for (const m of filtered) {
      if (!map.has(m.date)) map.set(m.date, []);
      map.get(m.date).push(m);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const TeamName = ({ name, align }) => (
    <span className={`flex-1 flex items-center gap-2 truncate ${align === 'right' ? 'justify-end' : ''}`}>
      {align === 'right' && <span className="truncate">{name}</span>}
      <Flag iso={meta[name]?.iso} code={meta[name]?.code} className="w-5 h-3.5 rounded-sm shrink-0" />
      {align !== 'right' && <span className="truncate">{name}</span>}
    </span>
  );

  return (
    <div className="space-y-12">
      <header className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Fixtures</span>
          <span className="hairline flex-1" />
          <span className="label">{matches.length} Matches</span>
        </div>
        <h1 className="display text-6xl lg:text-8xl">Match<br />Schedule</h1>
        <p className="text-dim mt-4">June 11 – July 19, 2026 · 16 venues across USA, Canada & Mexico.</p>
      </header>

      <section className="reveal space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {[['all', 'All'], ...GROUPS.map(g => [g, `Grp ${g}`]), ['ko', 'Knockouts']].map(([v, l]) => (
            <button key={v} onClick={() => setFilter(v)}
              className={`pill ${filter === v ? 'pill-accent' : ''}`}
              style={{ cursor: 'pointer', padding: '6px 12px' }}>
              {l}
            </button>
          ))}
        </div>
        <input className="input w-full md:w-80" placeholder="Filter by team…"
          value={team} onChange={e => setTeam(e.target.value)} />
      </section>

      {err && <p className="text-dim">Could not load fixtures: {err}</p>}
      {!data && !err && <p className="text-dim">Loading schedule…</p>}
      {data && filtered.length === 0 && <p className="text-dim">No matches for this filter.</p>}

      {byDate.map(([date, ms]) => (
        <section key={date} className="reveal">
          <div className="flex items-baseline gap-3 mb-4">
            <h2 className="display text-2xl lg:text-3xl">{fmtDate(date)}</h2>
            <span className="label">{date}</span>
          </div>
          <div>
            {ms.map((m, i) => {
              const playable = meta[m.team1]?.code && meta[m.team2]?.code;
              return (
                <div key={i}
                  onClick={() => playable && openSim(m)}
                  title={playable ? 'Simulate this match' : ''}
                  className={`group grid grid-cols-[80px_1fr_auto] md:grid-cols-[110px_1fr_140px_150px_30px] items-center gap-3 py-3 border-themed ${playable ? 'cursor-pointer' : ''}`}
                  style={{ borderTopWidth: 1 }}>
                  <span className="label">{m.time || 'TBD'}</span>
                  <div className="flex items-center gap-2 text-sm md:text-base">
                    <TeamName name={m.team1} align="right" />
                    <span className="text-dim text-xs px-1">v</span>
                    <TeamName name={m.team2} />
                  </div>
                  <span className="pill justify-self-start hidden md:inline-flex">{m.group || m.round || 'KO'}</span>
                  <span className="label hidden md:block truncate">{m.ground || '—'}</span>
                  <span className="hidden md:block label text-accent opacity-0 group-hover:opacity-100 transition-opacity">
                    {playable ? 'Sim →' : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
