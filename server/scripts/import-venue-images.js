#!/usr/bin/env node
// Fetch a photo for each of the 16 venues from Wikipedia and store the URL on
// the venue JSON.  npm run import:venues
//
// Uses Wikipedia's pageimages API (free, no key) — the lead photo of each
// stadium's article.

const path = require('path');
const axios = require('axios');
const { listVenues, writeJSON, VENUES_DIR } = require('../utils/storage');

// Wikipedia article title overrides where the stadium name doesn't resolve.
const TITLE_OVERRIDE = {
  'USA-KC': 'Arrowhead Stadium',
  'MEX-BBVA': 'Estadio BBVA',
};

const UA = 'WorldCup2026Lab/1.0 (study project)';

async function fetchImage(title) {
  // 1. pageimages API — the page's designated lead photo
  try {
    const { data } = await axios.get('https://en.wikipedia.org/w/api.php', {
      params: {
        action: 'query', format: 'json', formatversion: 2,
        prop: 'pageimages', piprop: 'thumbnail', pithumbsize: 900,
        titles: title, redirects: 1,
      },
      headers: { 'User-Agent': UA }, timeout: 15000,
    });
    const s = data.query?.pages?.[0]?.thumbnail?.source;
    if (s) return s;
  } catch { /* fall through */ }

  // 2. Fallback — Wikipedia's REST summary thumbnail. Smaller, but it's the
  // exact URL Wikipedia itself serves, so it always loads.
  try {
    const { data } = await axios.get(
      'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')),
      { headers: { 'User-Agent': UA }, timeout: 15000 },
    );
    return data.thumbnail?.source || null;
  } catch { /* fall through */ }

  return null;
}

(async () => {
  const venues = listVenues();
  console.log(`[venues] fetching photos for ${venues.length} stadiums...`);
  let ok = 0, miss = 0;
  for (const v of venues) {
    const title = TITLE_OVERRIDE[v.id] || v.name;
    const img = await fetchImage(title);
    if (img) { v.image = img; ok++; console.log(`  ✓ ${v.name}`); }
    else { miss++; console.log(`  ? ${v.name} — no photo found`); }
    writeJSON(path.join(VENUES_DIR, `${v.id}.json`), v);
  }
  console.log(`[venues] done — ${ok} photos, ${miss} missing.`);
})();
