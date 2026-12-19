/**
 * CoStudy deep-audit regression tests (Sprint 4).
 *
 * Behavioural catalog checks live in
 * client/src/modules/costudy/data/localCatalog.test.mjs; this suite pins
 * the UI/server fixes that have no DOM harness here, by asserting the
 * exact guards exist in source (same style as cowatch_rights_ledger).
 *
 * Run: node test/costudy_audit_regressions.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

console.log('CoStudy audit regressions suite');

check('quiz cannot be skipped to completion (+100 XP for 0%)', () => {
  const s = read('client/src/modules/costudy/components/LessonStage.jsx');
  assert.match(s, /quizGateOpen = !quiz\.length \|\| quizChecked \|\| completed/);
  assert.match(s, /if \(completed \|\| !quizGateOpen\) return/);
  assert.match(s, /stepLocked\(s\.id\)/);
  assert.match(s, /disabled=\{!quizChecked\}/);
});

check('server lesson merge keeps sandbox/summary from local catalog', () => {
  const s = read('client/src/modules/costudy/components/LessonStage.jsx');
  assert.match(s, /sandbox_starter_code:\s*\n?\s*json\.lesson\.sandbox_starter_code \|\| localLesson\?\.sandbox_starter_code/);
  assert.match(s, /summary: json\.lesson\.summary \|\| localLesson\?\.summary/);
});

check('learn step never renders quiz answers from seed markdown', () => {
  const s = read('client/src/modules/costudy/components/LessonStage.jsx');
  assert.match(s, /split\(\/\^##\\s\+Check yourself/);
  const { buildLessonMarkdown, CATALOG } = require('../server/services/costudy/seedCatalog');
  const md = buildLessonMarkdown(CATALOG.courses[0].nodes[0].lesson);
  assert.match(md, /## Check yourself/); // seed still carries the quiz…
  assert.match(md, /Answer:/);            // …which is why the client strips it
});

check('next-lesson navigation wired LessonStage -> CoStudyWorld', () => {
  const stage = read('client/src/modules/costudy/components/LessonStage.jsx');
  const world = read('client/src/modules/costudy/CoStudyWorld.jsx');
  assert.match(stage, /getNextLocalNode\(nodeId\)/);
  assert.match(stage, /Next lesson:/);
  assert.match(world, /onSelectNode=\{handleSelectNode\}/);
});

check('guest XP survives reload; completion XP counted once', () => {
  const s = read('client/src/modules/costudy/CoStudyWorld.jsx');
  assert.match(s, /localDone \* 100/);
  assert.match(s, /countedNodesRef\.current\.has\(nodeId\)/);
});

check('city map: touch pan, drag-click suppression, lesson-match search, merge floor', () => {
  const s = read('client/src/modules/costudy/components/LearningCityMap.jsx');
  assert.match(s, /onPointerDown=\{handlePointerDown\}/);
  assert.ok(!/onMouseDown/.test(s), 'mouse-only pan is back');
  assert.match(s, /dragDistanceRef\.current > 6/);
  assert.match(s, /lessonMatchBuildingIds/);
  assert.match(s, /overlay\(LOCAL_BUILDINGS, apiBuildings\)/);
  const css = read('client/src/modules/costudy/CoStudyLayout.css');
  assert.match(css, /touch-action: none/);
});

check('mobile: map/tree stack, code snippets keep formatting, dvh height', () => {
  const css = read('client/src/modules/costudy/CoStudyLayout.css');
  assert.match(css, /\.cs-city-layout \{\s*\n\s*flex-direction: column;/);
  assert.match(css, /\.ct-root \{[^}]*width: 100% !important;/s);
  assert.match(css, /\.cs-code-snippet \{\s*\n\s*white-space: pre;/);
  assert.match(css, /height: 100dvh/);
  assert.match(css, /\.cs-nodes-grid \{\s*\n\s*grid-template-columns: 1fr;/);
});

check('sandbox Reset works in lesson practice mode; Tab indents', () => {
  const s = read('client/src/modules/costudy/components/CodeSandbox.jsx');
  assert.match(s, /activeProblem\?\.starter_code \?\? initialCode/);
  assert.match(s, /e\.key !== 'Tab'/);
});

check('building interior: MASTERED counts, progress clamped, no-building guard', () => {
  const s = read('client/src/modules/costudy/components/BuildingInteriorView.jsx');
  assert.match(s, /serverStatus\.get\(node\.id\) === 'MASTERED'/);
  assert.match(s, /Math\.min\(100, Math\.round\(\(completedCount/);
  assert.match(s, /else setLoading\(false\);/);
});

check('server: node details leak no solutions/test cases; roadmap has_lesson', () => {
  const s = read('services/costudy/learningRepository.js');
  const details = s.slice(s.indexOf('async getNodeDetails'), s.indexOf('async getProblemById'));
  assert.ok(!/solution_code|test_cases_json/.test(
    details.replace(/\/\/[^\n]*/g, '')), 'client payload still selects answers');
  assert.match(s, /EXISTS \(SELECT 1 FROM costudy\.lessons l WHERE l\.node_id = n\.id\) AS has_lesson/);
  assert.match(s, /status = 'MASTERED'\s*\n\s*AND EXCLUDED\.status = 'COMPLETED' THEN 'MASTERED'/);
  assert.match(s, /filter\(\(r\) => r\.status === 'COMPLETED' \|\| r\.status === 'MASTERED'\)/);
});

check('semester modal closes on Escape', () => {
  const s = read('client/src/modules/costudy/components/SemesterCampusModal.jsx');
  assert.match(s, /e\.key === 'Escape'/);
});

// Guest -> account -> second device, through the real progress router
// and the real client merge planner (in-memory repository).
(async () => {
  try {
    const { createCostudyProgressRouter } = require('../server/routes/costudy');
    const client = await import('../client/src/modules/costudy/data/localCatalog.js');
    const progress = new Map();
    const repository = {
      async recordNodeProgress(userId, nodeId, v) {
        const row = { user_id: userId, node_id: nodeId, status: v.status, score: v.score };
        progress.set(`${userId}:${nodeId}`, row);
        return row;
      },
      async getUserCityProgress(userId) {
        const rows = [...progress.values()].filter((r) => r.user_id === userId);
        return { completedNodes: rows, unlocks: [], totalScore: rows.reduce((a, r) => a + r.score, 0) };
      }
    };
    const router = createCostudyProgressRouter({
      authenticateToken: (req, _res, next) => {
        req.user = req.headers['x-user'] ? { id: req.headers['x-user'] } : null;
        next();
      },
      repository,
      consumeRateLimit: async () => ({ allowed: true })
    });
    const call = (method, url, user, body) => new Promise((resolve) => {
      const u = new URL(url, 'http://test');
      const req = {
        method, url: u.pathname.replace(/^\/api\/v1\/costudy/, '') || '/',
        path: u.pathname, query: {}, body: body || {},
        headers: user ? { 'x-user': user } : {}, cookies: {}, ip: '127.0.0.1', get: () => undefined
      };
      let status = 200;
      const res = {
        status(c) { status = c; return res; },
        setHeader() { return res; },
        json(data) { resolve({ status, data }); }
      };
      router(req, res, () => resolve({ status: 404, data: {} }));
    });

    // Device A as guest completes TS+Docker; account already has HTML
    // (completed earlier on device B).
    await call('POST', '/api/v1/costudy/nodes/node_html_01/complete', 'user-a', {});
    const serverIds = (await call('GET', '/api/v1/costudy/progress', 'user-a')).data.completedNodeIds;
    const plan = client.planProgressMerge(['node_ts_01', 'node_docker_02'], serverIds);
    assert.deepStrictEqual(plan.toPush.sort(), ['node_docker_02', 'node_ts_01']);
    for (const id of plan.toPush) {
      const r = await call('POST', `/api/v1/costudy/nodes/${id}/complete`, 'user-a',
        { status: 'COMPLETED', score: 100, masteryPct: 100 });
      assert.strictEqual(r.status, 200);
    }
    // Second device reads the union; another user still sees nothing.
    const deviceB = (await call('GET', '/api/v1/costudy/progress', 'user-a')).data;
    assert.deepStrictEqual(deviceB.completedNodeIds.sort(),
      ['node_docker_02', 'node_html_01', 'node_ts_01']);
    const other = (await call('GET', '/api/v1/costudy/progress', 'user-b')).data;
    assert.deepStrictEqual(other.completedNodeIds, []);
    passed++; console.log('  PASS guest->account merge reaches second device (router e2e)');
  } catch (err) {
    failed++; console.log(`  FAIL guest->account merge e2e: ${err.message}`);
  }
  console.log(`\nCoStudy audit regressions: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
