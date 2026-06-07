# Deploy — Cloudflare Pages (frontend) + Render (API)

The frontend is static (Cloudflare Pages). The Express API runs on Render.
The API key lives **only** as a Render environment variable — it is never in
the repo or the frontend bundle.

## 1. Backend → Render (do this first, you need its URL)

1. Go to [render.com](https://render.com) → sign in with GitHub.
2. **New → Blueprint** → pick the `worldcup2026` repo. Render reads `render.yaml`.
3. When prompted for env vars, set **`API_FOOTBALL_KEY`** to your key.
4. Click **Apply**. Wait for the build, then copy the service URL, e.g.
   `https://worldcup2026-api.onrender.com`.
5. Verify: open `https://<that-url>/api/health` → should return `{"ok":true,...}`.

## 2. Frontend → Cloudflare Pages

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git** → pick `worldcup2026`.
2. Build settings:
   - **Root directory:** `client`
   - **Framework preset:** Vite
   - **Build command:** `npm install && npm run build`
   - **Build output directory:** `dist`
3. Add an environment variable (Settings → Environment variables):
   - **`VITE_API_BASE`** = your Render URL (e.g. `https://worldcup2026-api.onrender.com`)
     — no trailing slash, no `/api`.
4. **Save and Deploy.** You get a URL like `https://worldcup2026.pages.dev`.

## How it fits together
- Cloudflare serves the React app; it calls `VITE_API_BASE + /api/*` on Render.
- The server already sends permissive CORS, so the Pages origin can call it.
- `client/public/_redirects` makes client-side routing work on Pages.

## Notes / limits
- **Render free tier sleeps after ~15 min idle** → first request wakes it (~30s).
  Upgrade the plan in `render.yaml` to `starter` for always-on.
- **Squad/stat refresh + enrichment** run on the Render box. Use Render's
  dashboard **Shell** tab: `npm run enrich:players`, `npm run import:logos`, etc.
- Re-deploys rebuild from the repo, so committed data (`server/data/`) ships with it.
