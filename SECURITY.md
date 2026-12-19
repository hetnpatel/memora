# Memora security notes (audit 2026-12-18)

- **Dependencies:** `npm audit --omit=dev` → 0 vulnerabilities in shipped code. 4 moderate advisories (glob/minimatch) exist only in build tooling (vite-plugin-pwa → workbox-build) and never reach users.
- **Secrets:** the bundle contains only the Supabase *publishable* key (public by design). No service-role/secret keys anywhere in `src/`, `dist/` or config. No source maps are shipped.
- **Data access:** Supabase row-level security on every table; each user reads/writes only their own reviews; buddy profiles are readable only by mutual buddies. Helper functions are callable by signed-in users only.
- **Imported decks:** card HTML has scripts and inline handlers stripped, then renders in a sandboxed iframe with no script permission and its own restrictive CSP.
- **Browser headers** (`public/_headers`, `netlify.toml`): strict Content-Security-Policy (self only, plus the Supabase project; `wasm-unsafe-eval` for the SQLite engine), `frame-ancestors 'none'`, `nosniff`, strict referrer, Permissions-Policy (microphone for Audio mode only), COOP, HSTS. Verified the whole app runs under this policy with no violations.
- **Local data:** cards, progress and your name stay in this browser's storage; only review history syncs, and only when signed in.
- **Known gaps:** no rate limiting beyond Supabase defaults; built-in Supabase email is low-volume.
