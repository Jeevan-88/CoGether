/**
 * CoWatch rights-ledger consistency (Sprint 3).
 *
 * The catalog, discovery endpoint data, client gating, and extension
 * token flow must agree:
 *  1. Client VERIFIED_YOUTUBE_EMBEDS == server VERIFIED_YOUTUBE_EMBEDS.
 *  2. Every YouTube id embedded in client CoWatch source (excluding
 *     tests) is on that allowlist — unverified ids cannot re-enter
 *     the bundle. Same for the server discovery curated ledger.
 *  3. Client movie catalog == server movie catalog (titles + status):
 *     20 verified playable public-domain, 20 gated licensed, and no
 *     licensed entry carries a playable source anywhere.
 *  4. Extension token migration + client/extension wiring exist and
 *     the extension never asks for the account access token.
 *
 * Run: node test/cowatch_rights_ledger.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const rightsGate = require('../server/services/cowatch/rightsGate');
const { CURATED_YOUTUBE_STREAMS } = require('../server/services/cowatch/discoveryService');
const serverCatalog = require('../server/data/movieCatalog.json');

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(full);
  }
  return out;
}

const YT_ID_PATTERNS = [
  /ytId:\s*'([\w-]{11})'/g,
  /trailerYtId:\s*'([\w-]{11})'/g,
  /watch\?v=([\w-]{11})/g,
  /youtube\.com\/embed\/([\w-]{11})/g,
  /i\.ytimg\.com\/vi\/([\w-]{11})\//g
];

function embeddedYouTubeIds(text) {
  const ids = new Set();
  for (const re of YT_ID_PATTERNS) {
    for (const m of text.matchAll(re)) ids.add(m[1]);
  }
  return ids;
}

console.log('CoWatch rights-ledger consistency suite');

check('client and server verified-embed allowlists agree exactly', () => {
  const clientSource = read('client/src/modules/cowatch/cowatchPlayback.js');
  const block = clientSource.match(/VERIFIED_YOUTUBE_EMBEDS = Object\.freeze\(\{([\s\S]*?)\}\);/);
  assert.ok(block, 'client allowlist not found');
  const clientIds = [...block[1].matchAll(/'?([\w-]{11})'?:\s*'(OPEN_LICENSE_CC_BY|OFFICIAL_CHANNEL_EMBED)'/g)]
    .map((m) => [m[1], m[2]]);
  const serverEntries = Object.entries(rightsGate.VERIFIED_YOUTUBE_EMBEDS).sort();
  assert.deepStrictEqual(clientIds.sort(), serverEntries);
  assert.strictEqual(serverEntries.length, 13);
});

check('every YouTube id in client CoWatch source is allowlisted', () => {
  const files = walk(path.join(root, 'client/src/modules/cowatch'));
  const offenders = [];
  for (const file of files) {
    for (const id of embeddedYouTubeIds(fs.readFileSync(file, 'utf8'))) {
      if (!rightsGate.isVerifiedYouTubeId(id)) {
        offenders.push(`${path.relative(root, file)}: ${id}`);
      }
    }
  }
  assert.deepStrictEqual(offenders, []);
});

check('discovery curated ledger: 13 verified playable, 11 gated with no source', () => {
  assert.strictEqual(CURATED_YOUTUBE_STREAMS.length, 24);
  const playable = CURATED_YOUTUBE_STREAMS.filter((c) => c.ytId);
  const gated = CURATED_YOUTUBE_STREAMS.filter((c) => c.gated);
  assert.strictEqual(playable.length, 13);
  assert.strictEqual(gated.length, 11);
  for (const c of playable) assert.ok(rightsGate.isVerifiedYouTubeId(c.ytId), c.title);
  for (const c of gated) {
    assert.strictEqual(c.ytId, null, c.title);
    assert.strictEqual(c.poster, null, c.title);
    assert.ok(!c.id.includes('yt-'), c.title);
  }
  // No unverified id hides anywhere in the discovery source file.
  for (const id of embeddedYouTubeIds(read('server/services/cowatch/discoveryService.js'))) {
    assert.ok(rightsGate.isVerifiedYouTubeId(id), `discoveryService embeds unverified ${id}`);
  }
});

check('client catalog == server catalog: 20 playable + 20 gated, no licensed sources', () => {
  const clientSource = read('client/src/modules/cowatch/movieCatalog.js');
  const clientTitles = [...clientSource.matchAll(/"title":\s*"([^"]+)"/g)]
    .map((m) => JSON.parse(`"${m[1]}"`)); // decode \uXXXX escapes like the bundler does
  const clientStatuses = [...clientSource.matchAll(/"playableStatus":\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(clientTitles.length, 40);
  assert.deepStrictEqual(clientTitles, serverCatalog.map((m) => m.title));
  assert.deepStrictEqual(clientStatuses, serverCatalog.map((m) => m.playableStatus));
  assert.strictEqual(serverCatalog.filter((m) => m.playableStatus === 'verified_playable').length, 20);
  for (const m of serverCatalog.filter((x) => x.playableStatus !== 'verified_playable')) {
    assert.strictEqual(m.mediaUrl, null, m.title);
    assert.ok(!/youtube\.com\/watch/.test(m.sourcePageUrl || ''), `${m.title} leaks video id`);
    const gated = rightsGate.gateMovieCatalogEntry(m);
    assert.strictEqual(gated.gated, true, m.title);
    assert.strictEqual(gated.mediaUrl, null, m.title);
  }
  for (const m of serverCatalog.filter((x) => x.playableStatus === 'verified_playable')) {
    assert.match(m.mediaUrl, /^https:\/\/archive\.org\/download\/.+\.mp4/, m.title);
    assert.strictEqual(rightsGate.gateMovieCatalogEntry(m).playableInRoom, true, m.title);
  }
});

check('extension token migration is numbered, hashed-at-rest, expiring, revocable', () => {
  const migrations = fs.readdirSync(path.join(root, 'packages/database/migrations'))
    .filter((f) => f.endsWith('.sql')).sort();
  const mine = migrations.filter((f) => f.includes('cowatch_extension_tokens'));
  assert.strictEqual(mine.length, 1);
  assert.match(mine[0], /^\d{3}_/);
  const sql = read(`packages/database/migrations/${mine[0]}`);
  assert.match(sql, /cowatch\.extension_tokens/);
  assert.match(sql, /token_hash VARCHAR\(64\) NOT NULL UNIQUE/);
  assert.match(sql, /expires_at TIMESTAMPTZ NOT NULL/);
  assert.match(sql, /revoked_at TIMESTAMPTZ/);
  assert.match(sql, /REFERENCES identity\.users\(id\) ON DELETE CASCADE/);
  assert.ok(!/raw_token|plain/i.test(sql));
});

check('extension asks for scoped token, never the account access token', () => {
  const popup = read('extension/popup.html');
  assert.match(popup, /Extension Token/);
  assert.match(popup, /cgext_/);
  assert.ok(!/Your CoGether access token/.test(popup));
  const background = read('extension/background.js');
  assert.match(background, /extensionToken/);
  assert.ok(!/config\.accessToken/.test(background));
  const panel = read('client/src/modules/cowatch/components/ExtensionTokenPanel.jsx');
  assert.match(panel, /\/api\/v1\/cowatch\/extension-tokens/);
  assert.ok(!/localStorage|sessionStorage/.test(panel), 'token must not be persisted client-side');
});

console.log(`\nCoWatch rights-ledger results: ${passed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
