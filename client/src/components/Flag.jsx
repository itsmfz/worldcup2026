// Real flag images via flagcdn.com (free, no key) — emoji flags don't render
// on Windows, so we never rely on them.

// UK home nations need flagcdn's subdivision codes.
const CODE_OVERRIDE = { ENG: 'gb-eng', SCO: 'gb-sct', WAL: 'gb-wls', NIR: 'gb-nir' };

export function flagCode(iso, code) {
  if (code && CODE_OVERRIDE[code]) return CODE_OVERRIDE[code];
  return (iso || '').toLowerCase() || null;
}

export default function Flag({ iso, code, className = '', style, silhouette = false }) {
  const fc = flagCode(iso, code);
  if (!fc) return null;
  return (
    <img
      src={`https://flagcdn.com/${fc}.svg`}
      alt=""
      loading="lazy"
      className={className}
      style={{
        display: 'inline-block',
        objectFit: 'cover',
        ...(silhouette
          ? { filter: 'grayscale(1) contrast(0.6)', opacity: 0.09, pointerEvents: 'none' }
          : {}),
        ...style,
      }}
    />
  );
}
