/**
 * CoPlay room P0 e2e: persistent room bar, invite deep link, chat across
 * contexts, camera/mic OFF by default and working when explicitly
 * enabled (fake media), built-in + self-hosted iframe games render
 * (not a gray "refused to connect" box).
 *
 * Backend: if E2E_BASE_URL is set, a backend must already be running at
 * the origin the client build points to. Otherwise this spec spawns
 * server/server.js on :3001 (the client's local default) with CORS for
 * the preview origin from playwright.config.js.
 *
 * Run: npx playwright test e2e/coplay-room.spec.js
 */
const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SCREENSHOT_DIR = path.join(__dirname, '..', '..', 'coplay-screenshots');
let backend = null;

test.beforeAll(async () => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  if (process.env.E2E_BASE_URL) return;
  backend = spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], {
    env: {
      ...process.env,
      PORT: '3001',
      AUTO_MIGRATE: 'false',
      CORS_ORIGIN: `http://127.0.0.1:${process.env.E2E_PORT || '4173'}`
    },
    stdio: 'ignore'
  });
  for (let i = 0; i < 40; i += 1) {
    try {
      const r = await fetch('http://127.0.0.1:3001/metrics');
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('backend did not start on :3001');
});

test.afterAll(() => {
  if (backend) backend.kill('SIGTERM');
});

async function newRoomContext(browser) {
  return browser.newContext({
    permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write']
  });
}

test('coplay room: bar visible, media off by default, invite + chat across contexts', async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  const ctx1 = await newRoomContext(browser);
  const page = await ctx1.newPage();

  // Track getUserMedia calls: none may happen before an explicit click.
  await page.addInitScript(() => {
    window.__gumCalls = 0;
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (...args) => {
      window.__gumCalls += 1;
      return orig(...args);
    };
  });

  // Built-in game (Metro Rush) renders in-page, no iframe gray box.
  await page.goto('/coplay?game=lantern-dash');
  const roomBar = page.getByTestId('room-bar');
  await expect(roomBar).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('room-code')).toHaveText(/^duel-[A-Z2-9]{8}$/);
  await expect(page.getByTestId('copy-invite-link')).toBeVisible();
  await expect(page.getByTestId('participants')).toContainText('(you)');
  await expect(page.locator('.game-iframe-mount-point canvas, .game-iframe-mount-point *').first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText('refused to connect');

  // Privacy: cam/mic OFF by default, no getUserMedia on entry.
  await expect(page.getByTestId('toggle-camera')).toContainText('Enable cam');
  await expect(page.getByTestId('toggle-mic')).toContainText('Enable mic');
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => window.__gumCalls)).toBe(0);

  // Voice/server status is honest and visible.
  await expect(page.getByTestId('voice-status')).toContainText(/In room|Connecting|unreachable/);

  // Enable camera explicitly -> local preview stream is live.
  await page.getByTestId('toggle-camera').click();
  await expect(page.getByTestId('toggle-camera')).toContainText('Cam on', { timeout: 45_000 });
  await expect
    .poll(async () => page.evaluate(() => {
      const vids = [...document.querySelectorAll('video')];
      return vids.some((v) => v.srcObject && v.srcObject.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled));
    }), { timeout: 15_000 })
    .toBe(true);

  // Mic toggle on/off. (Generous timeout: fake-device acquisition on a
  // heavily shared CI box can take tens of seconds.)
  await page.getByTestId('toggle-mic').click();
  await expect(page.getByTestId('toggle-mic')).toContainText('Mic on', { timeout: 60_000 });
  await page.getByTestId('toggle-mic').click();
  await expect(page.getByTestId('toggle-mic')).toContainText('Enable mic');

  // Chat: send in room (server echo dedupes the optimistic copy).
  await page.getByTestId('chat-input').fill('hello from host');
  await page.getByTestId('chat-send').click();
  await expect(page.getByTestId('chat-messages')).toContainText('hello from host', { timeout: 15_000 });
  await page.waitForTimeout(1200);
  const hostCopies = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="chat-messages"] .bubble-text')]
      .filter((el) => el.textContent === 'hello from host').length);
  expect(hostCopies).toBe(1);

  // Copy invite link.
  await page.getByTestId('copy-invite-link').click();
  await expect(page.getByTestId('copy-invite-link')).toContainText('copied', { timeout: 20_000 });
  const inviteLink = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
    || await page.getByTestId('invite-link-fallback').inputValue().catch(() => '');
  expect(inviteLink).toMatch(/\/room\/duel-[A-Z2-9]{8}\?mode=coplay&game=lantern-dash/);
  const roomCode = await page.getByTestId('room-code').innerText();

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'room-ui.png'), fullPage: false });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'room-chat-camera.png'), fullPage: false });

  // Friend opens the invite link in a fresh context: same room + game,
  // sees host in participants and the earlier chat (history).
  const ctx2 = await newRoomContext(browser);
  const friend = await ctx2.newPage();
  const friendUrl = inviteLink.replace(/^https?:\/\/[^/]+/, baseURL);
  await friend.goto(friendUrl);
  await expect(friend.getByTestId('room-bar')).toBeVisible({ timeout: 30_000 });
  await expect(friend.getByTestId('room-code')).toHaveText(roomCode);
  await expect(friend.getByTestId('participants')).toContainText('(you)');
  await expect
    .poll(async () => (await friend.getByTestId('participants').innerText()).split('\n').length, { timeout: 20_000 })
    .toBeGreaterThan(1);
  await expect(friend.getByTestId('chat-messages')).toContainText('hello from host', { timeout: 20_000 });

  // Friend media also OFF by default; chat crosses back to host.
  await expect(friend.getByTestId('toggle-camera')).toContainText('Enable cam');
  await friend.getByTestId('chat-input').fill('hi from friend');
  await friend.getByTestId('chat-send').click();
  await expect(page.getByTestId('chat-messages')).toContainText('hi from friend', { timeout: 20_000 });
  await expect(page.getByTestId('participants')).not.toContainText('No one else');

  await friend.screenshot({ path: path.join(SCREENSHOT_DIR, 'room-friend-joined.png'), fullPage: false });
  await ctx1.close();
  await ctx2.close();
});

test('self-hosted iframe game (2048) renders instead of refused gray box', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await newRoomContext(browser);
  const page = await ctx.newPage();
  await page.goto('/coplay?game=2048');
  await expect(page.getByTestId('room-bar')).toBeVisible({ timeout: 30_000 });
  const frame = page.frameLocator('iframe.game-embedded-viewport-frame');
  await expect(frame.locator('body')).toContainText(/2048|New Game|SCORE/i, { timeout: 30_000 });
  await expect(page.locator('body')).not.toContainText('refused to connect');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'room-2048.png'), fullPage: false });
  await ctx.close();
});
