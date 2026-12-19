# Memora security notes (audit 2026-12-18)

- **Dependencies:** `npm audit --omit=dev` → 0 vulnerabilities in shipped code. 4 moderate advisories (glob/minimatch) exist only in build tooling (vite-plugin-pwa → workbox-build) and never reach users.
- **Secrets:** the bundle contains only the Supabase *publishable* key (public by design). No service-role/secret keys anywhere in `src/`, `dist/` or config. No source maps are shipped.
- **Data access:** Supabase row-level security on every table; each user reads/writes only their own reviews; buddy profiles are readable only by mutual buddies. Helper functions are callable by signed-in users only.
- **Imported decks:** card HTML has scripts and inline handlers stripped, then renders in a sandboxed iframe with no script permission and its own restrictive CSP.
- **Browser headers** (`public/_headers`, `netlify.toml`): strict Content-Security-Policy (self only, plus the Supabase project; `wasm-unsafe-eval` for the SQLite engine), `frame-ancestors 'none'`, `nosniff`, strict referrer, Permissions-Policy (microphone for Audio mode only), COOP, HSTS. Verified the whole app runs under this policy with no violations.
- **Local data:** cards, progress and your name stay in this browser's storage; only review history syncs, and only when signed in.
- **Hardening (2026-12-18, round 2):**
  - Deck HTML now passes through DOMPurify before rendering (removes scripts, event handlers, forms, frames, meta/base/link tags; only blob:/data: media may load), on top of the no-script sandbox.
  - Email sign-in uses the PKCE flow, so no access token ever appears in the page address.
  - Import limits: packages over 6 GB or 300,000 files are refused, collections over 2 GB refused, single media files over 80 MB skipped, media names flattened.
  - Backup restore validates every review row and only accepts known settings with the right types.
  - Database constraints reject malformed rows (key length, timing ranges, sources, code format, self-buddying); anonymous role has no table access.
  - Extra headers: X-Frame-Options DENY, Cross-Origin-Resource-Policy same-origin, X-Permitted-Cross-Domain-Policies none.
- **Known gaps:** no rate limiting beyond Supabase defaults; built-in Supabase email is low-volume; Supabase's leaked-password check is off (Memora uses emailed links, not passwords).
