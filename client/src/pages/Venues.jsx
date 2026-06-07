import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import VenueCard from '../components/VenueCard.jsx';
import VenueImage from '../components/VenueImage.jsx';
import Flag from '../components/Flag.jsx';

// normalize a place name for matching ("Boston (Foxborough)" -> "boston")
const vnorm = s => (s || '').toLowerCase().replace(/\(.*$/, '').replace(/[^a-z]/g, '');

export default function Venues() {
  const [venues, setVenues] = useState([]);
  const [teams, setTeams] = useState([]);
  const [fixtures, setFixtures] = useState([]);
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    api.venues().then(setVenues).catch(() => {});
    api.teams().then(setTeams).catch(() => {});
    api.fixtures().then(d => setFixtures(d.matches || [])).catch(() => {});
  }, []);

  const meta = useMemo(() => {
    const m = {};
    for (const t of teams) m[t.name] = { iso: t.iso, code: t.code };
    return m;
  }, [teams]);

  const venueFixtures = useMemo(() => {
    if (!picked) return [];
    const c = vnorm(picked.city);
    return fixtures
      .filter(m => {
        const g = vnorm(m.ground);
        return g && c && (g.includes(c) || c.includes(g));
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [picked, fixtures]);

  return (
    <div className="space-y-10">
      <header className="reveal">
        <div className="flex items-center gap-3 mb-6">
          <span className="label">Venues</span>
          <span className="hairline flex-1" />
          <span className="label">{venues.length} Stadiums</span>
        </div>
        <h1 className="display text-6xl lg:text-8xl">The<br />Venues</h1>
        <p className="text-dim mt-4">16 stadiums across the United States, Canada and Mexico — each with its own altitude, climate and surface.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 reveal">
        {venues.map(v => <VenueCard key={v.id} venue={v} onClick={setPicked} />)}
      </div>
      {!venues.length && <p className="text-dim">No venues seeded. Run <code>npm run seed</code>.</p>}

      {picked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.75)' }} onClick={() => setPicked(null)}>
          <div className="card !p-0 max-w-2xl w-full max-h-[90vh] overflow-y-auto overflow-x-hidden"
            onClick={e => e.stopPropagation()}>
            <div className="relative">
              <VenueImage src={picked.image} alt={picked.name} className="h-56" />
              {picked.roof_closed && <span className="pill pill-accent absolute top-4 right-4">Dome</span>}
            </div>
            <div className="p-6">
              <div className="label">{picked.city}, {picked.country}</div>
              <h3 className="display text-3xl mt-1 mb-4">{picked.name}</h3>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-surface-2">
                <Stat label="Capacity" value={picked.capacity?.toLocaleString()} />
                <Stat label="Surface" value={picked.surface === 'artificial_turf' ? 'Artificial' : 'Grass'} />
                <Stat label="Altitude" value={`${picked.altitude_m} m`} />
                <Stat label="Avg temp" value={`${picked.avg_temp_c}°C`} />
              </div>

              <div className="label mt-5 mb-2">Conditions impact</div>
              {(() => {
                const items = [];
                if (picked.altitude_m > 1500) items.push('High altitude — non-acclimatized squads lose ~4–8% attack efficiency.');
                if (picked.avg_temp_c > 30 && !picked.roof_closed) items.push("Hot match-day climate — high-press squads bleed stamina after 60'.");
                if (picked.avg_temp_c < 5) items.push('Cold climate — squads with low cold-climate scores take a small attack hit.');
                if (picked.surface === 'artificial_turf') items.push('Artificial turf — players with low turf scores lose ~4% performance.');
                if (picked.roof_closed) items.push('Indoor dome — neutralizes weather, slight precision boost.');
                if (!items.length) items.push('Standard conditions — no significant venue modifiers apply here.');
                return (
                  <ul className="text-sm space-y-1.5 text-dim">
                    {items.map((x, i) => <li key={i}>— {x}</li>)}
                  </ul>
                );
              })()}

              <div className="label mt-6 mb-2">Matches at this venue · {venueFixtures.length}</div>
              {venueFixtures.length === 0 && <p className="text-dim text-sm">No fixtures mapped to this venue.</p>}
              <ul>
                {venueFixtures.map((m, i) => (
                  <li key={i} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 py-2 border-themed text-sm"
                    style={{ borderTopWidth: 1 }}>
                    <span className="label">{(m.date || '').slice(5)}</span>
                    <span className="flex items-center gap-1.5 truncate">
                      <Flag iso={meta[m.team1]?.iso} code={meta[m.team1]?.code} className="w-4 h-3 rounded-sm" />
                      <span className="truncate">{m.team1}</span>
                      <span className="text-dim text-xs px-0.5">v</span>
                      <Flag iso={meta[m.team2]?.iso} code={meta[m.team2]?.code} className="w-4 h-3 rounded-sm" />
                      <span className="truncate">{m.team2}</span>
                    </span>
                    <span className="pill">{m.group || m.round || 'KO'}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="bg-surface p-3">
      <div className="label">{label}</div>
      <div className="display text-lg mt-1">{value}</div>
    </div>
  );
}
