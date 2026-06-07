// Local dev → '/api' (Vite proxies to :4000). Hosted (Cloudflare Pages) →
// set VITE_API_BASE to the Render backend URL at build time.
const BASE = (import.meta.env.VITE_API_BASE || '') + '/api';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const j = await res.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => req('/health'),
  teams: () => req('/teams'),
  team: (code) => req(`/teams/${code}`),
  savePlayer: (code, player) => req(`/teams/${code}/player`, { method: 'PUT', body: JSON.stringify(player) }),
  deletePlayer: (code, id) => req(`/teams/${code}/player/${id}`, { method: 'DELETE' }),
  syncTeam: (code) => req(`/teams/${code}/sync`, { method: 'POST' }),
  predictedSquad: (code) => req(`/teams/${code}/predicted`),

  fixtures: () => req('/fixtures'),
  fixturesGroup: (g) => req(`/fixtures/group/${g}`),
  liveFixtures: () => req('/fixtures/live'),

  venues: () => req('/venues'),
  h2h: (t1, t2) => req(`/h2h?team1=${t1}&team2=${t2}`),

  simulate: (body) => req('/simulate', { method: 'POST', body: JSON.stringify(body) }),
  simHistory: () => req('/simulate/history'),

  forecast: (body) => req('/forecast', { method: 'POST', body: JSON.stringify(body) }),
  lastForecast: () => req('/forecast'),

  standings: () => req('/standings'),
  elo: () => req('/elo'),
  refreshSquads: () => req('/admin/refresh-squads', { method: 'POST' }),

  parseImage: async (file) => {
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch(`${BASE}/parse-image`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error((await res.json()).error || `HTTP ${res.status}`);
    return res.json();
  },
};
