import { useState } from 'react';

// Venue photo with a clean fallback — never shows a broken-image icon.
export default function VenueImage({ src, alt, className = '' }) {
  const [err, setErr] = useState(false);
  if (!src || err) {
    return (
      <div className={`${className} flex items-center justify-center bg-surface-2`}>
        <span className="label">No photo</span>
      </div>
    );
  }
  return (
    <div className={`${className} overflow-hidden bg-surface-2`}>
      <img
        src={src}
        alt={alt || ''}
        loading="lazy"
        onError={() => setErr(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
