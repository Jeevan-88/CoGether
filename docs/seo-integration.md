# CoGether SEO + integration checks (Sprint 4)

Last updated: 2026-12-19. No visual/UI change was made: everything below is
`<head>` metadata, two static text files, tests and this doc.

## How SEO works here

The app is a Vite + React SPA with no router library — routes are pathname +
query state (`client/src/App.jsx`, `client/src/core/navigationHistory.js`).
Before this change every page shared one static `<title>` and had no
description, canonical, OpenGraph, robots or structured data.

- `client/src/seo/routeMeta.js` — single source of truth: per-route title,
  description, robots, canonical path, aliases, sitemap priority.
- `client/src/seo/SeoManager.jsx` — mounted once from `client/src/main.jsx`
  (App.jsx untouched). Applies title/description/robots/canonical/OpenGraph/
  Twitter/JSON-LD on load, on back/forward (`popstate`), and on in-app
  navigation (wraps `history.pushState`/`replaceState` once, since those
  fire no event). Renders nothing.
- `client/index.html` — static copies of the home tags + JSON-LD so crawlers
  and no-JS clients see correct metadata before/without hydration, plus a
  `<noscript>` block with one `<h1>` and links to the four divisions.
- `client/src/seo/generateSitemap.mjs` — regenerates
  `client/public/sitemap.xml` from routeMeta
  (`node client/src/seo/generateSitemap.mjs`). It lives there because
  `scripts/*` is gitignored except for an allowlist.
- `test/seo_meta.test.js` fails if index.html, sitemap.xml or robots.txt
  drift from routeMeta.

### Per-page metadata

| Route | Title | Robots | In sitemap |
|---|---|---|---|
| `/` | CoGether — Watch, Play, Shop & Study Together Online | index, follow | yes (1.0) |
| `/coplay` | CoPlay — Play Games Online With Friends \| CoGether | index, follow | yes (0.9) |
| `/cowatch` | CoWatch — Watch Movies Together Online \| CoGether | index, follow | yes (0.9) |
| `/coshop` | CoShop — Shop Together Online With Friends \| CoGether | index, follow | yes (0.8) |
| `/costudy` | CoStudy — Learn Together With Online Courses \| CoGether | index, follow | yes (0.8) |
| `/privacy` | Privacy Policy \| CoGether | index, follow | yes (0.3) |
| `/terms` | Terms of Service \| CoGether | index, follow | yes (0.3) |
| `/login`, `/signup`, `/forgot-password` | own titles | noindex, follow | no |
| `/reset-password`, `/verify-email`, `/dashboard`, `/admin(/coshop)` | own titles | noindex, follow | no |
| `/?pricing=true` (Keypass modal) | CoGether Master Keypass — ₹49/month Premium \| CoGether | noindex, follow; canonical `/` | no |
| `/invite/*`, `/room/*` | Join a Room \| CoGether | noindex, follow; canonical `/` | no |
| unknown routes | Page Not Found \| CoGether | noindex, follow; canonical `/404` | no |

Aliases canonicalise to the division: `/games`,`/play` → `/coplay`;
`/watch`,`/cinema` → `/cowatch`; `/shop` → `/coshop`; `/study` → `/costudy`.
Every page gets OpenGraph (`website`, site name, title, description, URL,
image `/cogether-exact-hero.png`, an existing 1024×512 asset) and a Twitter
`summary_large_image` card. Canonical origin is `https://www.cogether.tech`.

Premium/Keypass has no standalone route — it is a modal (`?pricing=true`) —
so it gets its own title/description for users and shares but canonicalises
home and stays out of the sitemap, so the query variant never duplicates the
home page in search. The ₹49/month figure mirrors the pricing modal UI; no
price is claimed in structured data.

### robots.txt / sitemap.xml

`client/public/robots.txt` allows everything, disallows only private
per-user spaces (`/admin`, `/dashboard`, `/invite/`, `/room/`,
`/reset-password`, `/verify-email`) and points at the sitemap. Auth pages
are deliberately *not* disallowed: they carry `noindex`, and a crawler must
fetch a page to see its noindex. `sitemap.xml` lists exactly the 7 real
indexable URLs above — no auth, admin, invite or query URLs.

Vercel note: `vercel.json` rewrites `/(.*)` to `/index.html`, but existing
static files in the build output take precedence over rewrites, so
`/robots.txt` and `/sitemap.xml` (copied from `client/public/` to
`client/dist/`) are served as themselves. Verified locally against
`vite preview` by the Playwright spec below; re-verify once after the next
production deploy with `curl https://www.cogether.tech/robots.txt`.

### Structured data (honest)

One JSON-LD graph per page: `Organization` + `WebSite` everywhere, plus
`WebApplication` on home and the four divisions (correct
`applicationCategory` per division). Deliberately absent: `aggregateRating`,
reviews, offers/prices, user counts — none are verifiable public facts about
CoGether today, and inventing them would be a fake claim.

### Performance hints

`index.html` preconnects Google Fonts (already there; the font CSS URL
already uses `display=swap`) and adds `preconnect` + `dns-prefetch` for
`https://api.cogether.tech`, the production API origin in
`client/src/config/api.js`. No `<img>` lives in files owned by this change,
so no image loading attributes were touched (see audit below).

## Semantic / alt-text audit (2026-12-19, report only for division files)

Static scan of `client/src/**/*.jsx` (97 files):

- 91 `<img>` elements, **0 missing `alt`**. 7 have empty `alt=""`: six are
  avatars (decorative next to a name — acceptable, could use the person's
  name) and one is the CoShop product image in
  `modules/coshop/components/ProductCard.jsx` — that one is meaningful
  content and should be `alt={product name}`. **Owner: CoShop.**
- Only 14 of 91 images set `loading=`; none set `decoding=`/`fetchPriority`.
  Below-the-fold division imagery would benefit from `loading="lazy"`.
  **Owners: division teams** (not changed here to avoid visual/perf
  regressions in files owned by parallel workers).
- `<h1>` counts: landing, each standalone page and CoWatch hub have exactly
  one. Multiple `<h1>` in one file: `modules/auth/AuthModal.jsx` (8,
  mostly mutually-exclusive modes), `modules/coplay/CoPlayGamesHub.jsx` (3),
  `modules/costudy/components/LessonStage.jsx` (3). Where more than one can
  render at once, demote extras to `<h2>`. **Owners: auth/CoPlay/CoStudy.**
- `<html lang="en">` was already set. The `<noscript>` fallback adds the
  only guaranteed `<h1>` + division links for no-JS crawlers.

## Integration / dead-link checks

- Static scan: every internal link target written in `client/src`
  (`href`/`to`/`handleNavigate`/`onNavigate`) resolves to a route App.jsx
  renders. `/lessons`, `/apply`, `/health` appear only inside CoStudy lesson
  code samples, not as links. `/extension/cogether-extension.zip` exists in
  `client/public/extension/`.
- Playwright `e2e/seo-integration.spec.js` (new; existing
  `e2e/smoke.spec.js` untouched): per-route title/description/canonical/
  robots/OG/Twitter/JSON-LD for 13 routes incl. alias, pricing and unknown;
  title+description uniqueness; pushState navigation updates the title;
  `/robots.txt` + `/sitemap.xml` served with exactly the 7 URLs; dead-link
  crawl of `/`, the 4 divisions, `/privacy`, `/terms`, `/login`, `/signup`
  (internal anchors must be known routes; static-file links must return
  200; external links are counted, not fetched — their availability is not
  ours to gate on). Auth pages render with correct noindex meta; actual
  sign-in requires a running backend and is covered by the auth suites, not
  this spec.
- `node test/seo_meta.test.js` — 19 checks: uniqueness, lengths, canonical
  origin, alias/noindex/pricing/unknown resolution, sitemap XML shape and
  exact URL set, robots rules, index.html sync, JSON-LD parse + no fake
  claims, asset existence, performance hints.

Results (2026-12-19, this machine, other Sprint 4 workers active in
parallel): `test/seo_meta.test.js` 19/19 passed; new Playwright spec
**17/17 passed in 3.3 min** including the build (dead-link crawl 28.4s,
robots/sitemap 0.2s, slowest route `/?pricing=true` 20.4s); existing smoke
suite **11/11 passed in 1.1 min** against the same build — no regressions.
Zero dead internal links found. One earlier run on the default port 4173
failed 5 tests with empty titles because `playwright.config.js` reuses an
existing server (`reuseExistingServer`) and another worker was rebuilding
`client/dist` underneath it; rerunning on a unique `E2E_PORT` passed
cleanly. When running Playwright in parallel in this repo, always set a
unique `E2E_PORT`. The Playwright spec runs against a production build
served by `vite preview` with **no backend** (same contract as the smoke
suite): it proves rendering, meta and link integrity, not API-backed flows.

## How to view the integrated site (honest status, 2026-12-19)

- **Production — https://www.cogether.tech**: the currently deployed site.
  Repo evidence only: root `vercel.json` builds `client/` and rewrites
  `/api/*` to `https://api.cogether.tech` and SPA routes to `/index.html`;
  README names Vercel as the frontend host. Whether the Vercel project
  auto-deploys on push to `main` is a Vercel project setting that is **not
  in this repo** and was not verified here — so this sprint's changes are
  *not* live until the commit is pushed *and* a Vercel deploy of it
  completes. Nothing in this change deploys anything.
- **Staging — not viewable yet**: per `docs/staging-handover.md`, the
  Lightsail instance exists but no app is deployed and no DNS is changed;
  `api-staging`/`turn-staging` DNS, TURN ports, SSH restriction and
  on-instance secret entry (database/Redis/email/Google) are still pending.
  There is no staging URL to open today.
- **Local — the way to see this sprint's integrated work now**:
  ```bash
  npm install                 # once, repo root
  npm run dev                 # Vite dev server, http://127.0.0.1:5173
  # optional backend for auth/rooms (needs .env — see README Quick Start):
  cd server && npm install && npm start   # API + Socket.IO on :3001
  ```
  Production-bundle check exactly as Playwright runs it:
  ```bash
  npm run build
  npm --prefix client run preview -- --port 4173 --host 127.0.0.1
  # open http://127.0.0.1:4173  (also /robots.txt and /sitemap.xml)
  ```
  Without the backend, pages render and SEO meta is correct, but sign-in,
  rooms and catalog APIs will fail — that is expected, not a regression.
- **Tests**: `node test/seo_meta.test.js`,
  `npx playwright test e2e/seo-integration.spec.js`,
  `npm run test:e2e:smoke` (existing 11 smoke tests).

## Known limits / follow-ups

- SPA meta is client-applied: crawlers that render JS (Google) see per-route
  tags; non-rendering scrapers see the static home tags on every route.
  True per-route static HTML would need prerendering/SSR — a bigger change
  than this sprint, and it must preserve the existing UI exactly.
- After the next production deploy: submit `sitemap.xml` in Google Search
  Console, verify `/robots.txt` + `/sitemap.xml` return 200 (not the SPA
  shell), and check one division URL's canonical in Search Console.
- A dedicated 1200×630 OG image would crop better than the current
  1024×512 hero; needs a design asset, not code.
