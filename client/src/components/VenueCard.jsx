import VenueImage from './VenueImage.jsx';

export default function VenueCard({ venue, onClick }) {
  if (!venue) return null;
  const surface = venue.surface === 'artificial_turf' ? 'Artificial turf' : 'Natural grass';
  const alt = venue.altitude_m || 0;
  return (
    <div className="card card-hover !p-0 overflow-hidden" style={{ cursor: 'pointer' }}
      onClick={() => onClick?.(venue)}>
      <div className="relative">
        <VenueImage src={venue.image} alt={venue.name} className="h-40" />
        {venue.roof_closed && <span className="pill pill-accent absolute top-3 right-3">Dome</span>}
      </div>
      <div className="p-4">
        <div className="label">{venue.city}, {venue.country}</div>
        <div className="display text-xl mt-1">{venue.name}</div>
        <div className="grid grid-cols-2 gap-px bg-surface-2 mt-3">
          <Stat label="Capacity" value={venue.capacity?.toLocaleString()} />
          <Stat label="Surface" value={surface} />
          <Stat label="Altitude" value={`${alt} m`} accent={alt > 1500} />
          <Stat label="Avg temp" value={`${venue.avg_temp_c}°C`} accent={venue.avg_temp_c > 30} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div className="bg-surface px-3 py-2">
      <div className="label" style={{ fontSize: 9 }}>{label}</div>
      <div className={`text-sm font-semibold mt-0.5 ${accent ? 'text-accent' : ''}`}>{value}</div>
    </div>
  );
}
