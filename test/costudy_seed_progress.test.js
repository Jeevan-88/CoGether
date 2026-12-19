/**
 * CoStudy catalog seed + per-user progress API (simulation: no PG/Redis).
 *
 * Covers: seed counts (11 courses / 32 lessons / 32 nodes / 15 districts /
 * 28 buildings), seed idempotency against an in-memory upsert store,
 * server/client catalog parity, progress auth (401 unauthenticated and
 * guest), ownership (spoofed userId 403, reads/writes always token user),
 * payload validation, unknown node 404, and rate limiting.
 *
 * Run: node test/costudy_seed_progress.test.js
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const assert = require('assert');
const {
  CATALOG, buildLessonMarkdown, validateCatalog, seedCostudyCatalog
} = require('../server/services/costudy/seedCatalog');
const { createCostudyProgressRouter, validateProgressBody } = require('../server/routes/costudy');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

// In-memory store honouring INSERT ... ON CONFLICT (id) DO UPDATE:
// rows keyed by table + first param (id); re-seeding overwrites in place.
function makeFakeDb() {
  const tables = new Map();
  const calls = [];
  return {
    tables, calls,
    async query(text, params = []) {
      calls.push({ text, params });
      const m = text.match(/INSERT INTO (costudy\.\w+)/);
      assert.ok(m, `unexpected SQL: ${text.slice(0, 60)}`);
      assert.match(text, /ON CONFLICT \(id\) DO UPDATE/, 'every seed write must be an upsert');
      const table = m[1];
      if (!tables.has(table)) tables.set(table, new Map());
      tables.get(table).set(params[0], params);
      return { rows: [], rowCount: 1 };
    }
  };
}

function makeRepository() {
  const progress = new Map(); // `${userId}:${nodeId}` -> row
  const knownNodes = new Set(
    CATALOG.courses.flatMap((c) => c.nodes.map((n) => n.id))
  );
  return {
    progress,
    async recordNodeProgress(userId, nodeId, { status, score, masteryPct }) {
      if (!knownNodes.has(nodeId)) {
        const err = new Error('FK violation'); err.code = '23503'; throw err;
      }
      const row = { user_id: userId, node_id: nodeId, status, score, mastery_pct: masteryPct };
      progress.set(`${userId}:${nodeId}`, row);
      return row;
    },
    async getUserCityProgress(userId) {
      const rows = [...progress.values()].filter((r) => r.user_id === userId);
      return {
        userId, completedNodes: rows, unlocks: [],
        totalScore: rows.reduce((s, r) => s + r.score, 0)
      };
    }
  };
}

// Direct router invocation (mirrors test/cowatch_extension_sync.test.js).
function makeFetch(deps) {
  const router = createCostudyProgressRouter(deps);
  return (url, opts = {}) => new Promise((resolve) => {
    const u = new URL(url, 'http://test');
    const headers = Object.fromEntries(
      Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const req = {
      method: (opts.method || 'GET').toUpperCase(),
      url: u.pathname.replace(/^\/api\/v1\/costudy/, '') || '/',
      path: u.pathname, query: Object.fromEntries(u.searchParams),
      body: opts.body ? JSON.parse(opts.body) : {},
      headers, cookies: {}, ip: '127.0.0.1', get: () => undefined
    };
    let status = 200;
    const res = {
      status(code) { status = code; return res; },
      setHeader() { return res; },
      json(data) { resolve({ status, json: async () => data }); }
    };
    router(req, res, () => resolve({ status: 404, json: async () => ({ error: 'NO_ROUTE' }) }));
  });
}

// Test auth: header x-test-user / x-test-guest stands in for a verified
// token (the real authenticateToken is exercised by auth suites).
const testAuth = (req, res, next) => {
  const id = req.headers['x-test-user'];
  req.user = id ? { id, sub: id, isGuest: req.headers['x-test-guest'] === '1' } : null;
  next();
};
const allowAll = async () => ({ allowed: true });

(async () => {
  console.log('CoStudy seed + progress suite');

  await check('catalog snapshot parity with client catalog (11 courses / 32 lessons)', async () => {
    const client = await import('../client/src/modules/costudy/data/localCatalog.js');
    assert.strictEqual(CATALOG.courses.length, 11);
    assert.strictEqual(client.LOCAL_COURSES.length, 11);
    assert.strictEqual(CATALOG.districts.length, 15);
    assert.strictEqual(CATALOG.buildings.length, 28);
    assert.deepStrictEqual(validateCatalog(), []);
    const serverNodes = new Map();
    for (const c of CATALOG.courses) for (const n of c.nodes) serverNodes.set(n.id, { c, n });
    assert.strictEqual(serverNodes.size, 32);
    assert.strictEqual(client.totalLocalLessons(), 32);
    for (const course of client.LOCAL_COURSES) {
      const serverCourse = CATALOG.courses.find((c) => c.subject.id === course.subject.id);
      assert.ok(serverCourse, `${course.subject.id} missing server-side`);
      assert.strictEqual(serverCourse.subject.slug, course.subject.slug);
      assert.strictEqual(serverCourse.subject.building_id, course.subject.building_id);
      for (const node of course.nodes) {
        const { n } = serverNodes.get(node.id) || {};
        assert.ok(n, `${node.id} missing server-side`);
        assert.strictEqual(n.lesson.id, node.lesson.id);
        assert.strictEqual(n.lesson.title, node.lesson.title);
        assert.strictEqual(n.lesson.sections.length, node.lesson.sections.length);
        assert.strictEqual(n.lesson.quiz.length, node.lesson.quiz.length);
      }
    }
  });

  await check('lesson markdown carries sections, code and quiz', () => {
    const lesson = CATALOG.courses[0].nodes[0].lesson;
    const md = buildLessonMarkdown(lesson);
    assert.match(md, /^# /);
    assert.match(md, /## Check yourself/);
    assert.ok(md.length > 500);
  });

  await check('seed is idempotent: second run updates in place, counts stable', async () => {
    const db = makeFakeDb();
    const first = await seedCostudyCatalog({ query: db.query });
    assert.deepStrictEqual(first, { districts: 15, buildings: 28, courses: 11, nodes: 32, lessons: 32 });
    const sizesAfterFirst = [...db.tables.entries()].map(([t, m]) => [t, m.size]);
    const second = await seedCostudyCatalog({ query: db.query });
    assert.deepStrictEqual(second, first);
    assert.deepStrictEqual([...db.tables.entries()].map(([t, m]) => [t, m.size]), sizesAfterFirst);
    assert.strictEqual(db.tables.get('costudy.lessons').size, 32);
    assert.strictEqual(db.tables.get('costudy.subjects').size, 11);
    assert.strictEqual(db.tables.get('costudy.learning_nodes').size, 32);
    // Content-only seed: never touches identity/accounts tables.
    assert.ok(db.calls.every((c) => !/identity\.|password_hash/.test(c.text)));
  });

  await check('progress payload validation', () => {
    assert.strictEqual(validateProgressBody({}).valid, true);
    assert.deepStrictEqual(validateProgressBody({}).value,
      { status: 'COMPLETED', score: 100, masteryPct: 100 });
    assert.strictEqual(validateProgressBody({ status: 'HACKED' }).valid, false);
    assert.strictEqual(validateProgressBody({ score: 101 }).valid, false);
    assert.strictEqual(validateProgressBody({ score: '100' }).valid, false);
    assert.strictEqual(validateProgressBody({ masteryPct: -1 }).valid, false);
    assert.strictEqual(validateProgressBody([]).valid, false);
    assert.strictEqual(validateProgressBody({ status: 'IN_PROGRESS', score: 40.6 }).value.score, 41);
  });

  const repository = makeRepository();
  await (async () => {
      const fetch = makeFetch(
        { authenticateToken: testAuth, repository, consumeRateLimit: allowAll });
      const base = '';
      const as = (user, extra = {}) => ({ headers: { 'x-test-user': user, ...extra } });
      const post = (path, user, body, extra) => fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(user ? as(user, extra).headers : {}) },
        body: JSON.stringify(body)
      });

      await check('unauthenticated progress read/write -> 401 (no anonymous writes)', async () => {
        assert.strictEqual((await fetch(`${base}/api/v1/costudy/progress`)).status, 401);
        assert.strictEqual(
          (await post('/api/v1/costudy/nodes/node_html_01/complete', null, {})).status, 401);
        assert.strictEqual(repository.progress.size, 0);
      });

      await check('guest progress -> 401 (device-local only)', async () => {
        const res = await fetch(`${base}/api/v1/costudy/progress`, as('guest-1', { 'x-test-guest': '1' }));
        assert.strictEqual(res.status, 401);
        assert.strictEqual(
          (await post('/api/v1/costudy/nodes/node_html_01/complete', 'guest-1', {}, { 'x-test-guest': '1' })).status,
          401);
      });

      await check('own progress write + read round-trip', async () => {
        const res = await post('/api/v1/costudy/nodes/node_html_01/complete', 'user-a',
          { status: 'COMPLETED', score: 90, masteryPct: 90 });
        assert.strictEqual(res.status, 200);
        const read = await (await fetch(`${base}/api/v1/costudy/progress`, as('user-a'))).json();
        assert.strictEqual(read.success, true);
        assert.deepStrictEqual(read.completedNodeIds, ['node_html_01']);
        assert.strictEqual(read.totalScore, 90);
        assert.strictEqual(read.progress.xp, 90);
      });

      await check('ownership: other user sees nothing; spoofed userId -> 403', async () => {
        const readB = await (await fetch(`${base}/api/v1/costudy/progress`, as('user-b'))).json();
        assert.deepStrictEqual(readB.completedNodeIds, []);
        const spoofRead = await fetch(`${base}/api/v1/costudy/progress?userId=user-a`, as('user-b'));
        assert.strictEqual(spoofRead.status, 403);
        const spoofWrite = await post('/api/v1/costudy/nodes/node_html_02/complete', 'user-b',
          { userId: 'user-a', status: 'COMPLETED' });
        assert.strictEqual(spoofWrite.status, 403);
        assert.ok(!repository.progress.has('user-a:node_html_02'));
        assert.ok(!repository.progress.has('user-b:node_html_02'));
      });

      await check('validation + unknown node over HTTP', async () => {
        assert.strictEqual(
          (await post('/api/v1/costudy/nodes/node_html_01/complete', 'user-a', { score: 999 })).status, 400);
        assert.strictEqual(
          (await post('/api/v1/costudy/nodes/Bad-Id!/complete', 'user-a', {})).status, 400);
        const unknown = await post('/api/v1/costudy/nodes/node_nope_99/complete', 'user-a', {});
        assert.strictEqual(unknown.status, 404);
        assert.strictEqual((await unknown.json()).error, 'NODE_NOT_FOUND');
      });
  })();

  await (async () => {
      const fetch = makeFetch({ authenticateToken: testAuth, repository,
        consumeRateLimit: async () => ({ allowed: false }) });
      const base = '';
      await check('progress rate limited -> 429', async () => {
        const res = await fetch(`${base}/api/v1/costudy/progress`,
          { headers: { 'x-test-user': 'user-a' } });
        assert.strictEqual(res.status, 429);
      });
  })();

  console.log(`\nCoStudy seed+progress: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
