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
2. Click the **CoGether Sync** toolbar icon and enter:
   - the room code,
   - the CoGether server URL (https, or `http://localhost:3001` for local dev),
   - your CoGether access token for the same account.
3. Click **Connect to Party**, then open the same title on your own
   streaming account. Play/pause/seek syncs across the room; in a
   host-only room only the host's controls apply.

The extension polls
`GET /api/v1/cowatch/rooms/:code/extension-sync` every 2 seconds and posts
local play/pause/seek events to the same endpoint, authenticated with
`Authorization: Bearer <token>` (header only, never in the URL).

Your token is stored in `chrome.storage.local` on this device only. Treat
it like a password — anyone with it can act as your account until it
expires. Enter a new token to replace it; it is never displayed back.
