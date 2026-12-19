# CoGether Cinema Sync Companion Extension

Synchronizes playback **state** (play, pause, seek, position, rate) between a
CoWatch party room and your streaming tab on **Netflix**, **Prime Video**,
**Disney+ / Hotstar**, **Crunchyroll**, and **YouTube** — where each viewer
watches on their own authorized account. It never fetches, proxies, or
decrypts media and does not bypass DRM.

---

## How to install (Chrome, Edge, Brave)

1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this `extension` folder.

## How to use with CoWatch

1. Sign in to CoGether, create or join a CoWatch party room, and note the
   room code (e.g. `CW-XXXXXXXXXX`). You must be the host or a joined member.
2. In CoWatch, use the **CoGether Extension sync** panel to create an
   extension token (shown once; expires in 30 days; revoke anytime).
   Never paste your account access token into the extension.
3. Click the **CoGether Sync** toolbar icon and enter:
   - the room code,
   - the CoGether server URL (https, or `http://localhost:3001` for local dev),
   - the extension token (`cgext_…`) for the same account.
4. Click **Connect to Party**, then open the same title on your own
   streaming account. Play/pause/seek syncs across the room; in a
   host-only room only the host's controls apply.

The extension polls
`GET /api/v1/cowatch/rooms/:code/extension-sync` every 2 seconds and posts
local play/pause/seek events to the same endpoint, authenticated with
`Authorization: Bearer <token>` (header only, never in the URL).

Your extension token is stored in `chrome.storage.local` on this device
only. It is scoped to extension-sync only (it cannot act as your
account), expires, and can be revoked in CoWatch at any time. Treat it
like a password until then. Enter a new token to replace it; it is
never displayed back.
