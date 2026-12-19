// CoStudy local catalog integrity tests.
// Run: node --test client/src/modules/costudy/data/localCatalog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_DISTRICTS,
  LOCAL_BUILDINGS,
  LOCAL_COURSES,
  getLocalCourse,
  getLocalRoadmap,
  getLocalNode,
  buildingLessonCount,
  totalLocalLessons,
  searchCatalog,
  getLocalCurriculum,
  getCourseTree,
  courseProgress,
  planProgressMerge,
  syncLocalProgressToServer,
  getCompletedNodeIds,
  markNodeCompletedLocally
} from './localCatalog.js';

test('city structure mirrors the seed: 15 districts, 28 buildings, all placed', () => {
  assert.equal(LOCAL_DISTRICTS.length, 15);
  assert.equal(LOCAL_BUILDINGS.length, 28);
  const districtIds = new Set(LOCAL_DISTRICTS.map((d) => d.id));
  for (const b of LOCAL_BUILDINGS) assert.ok(districtIds.has(b.district_id), `${b.id} district`);
  for (const d of LOCAL_DISTRICTS) {
    assert.ok(Number.isFinite(d.grid_x) && Number.isFinite(d.grid_y), `${d.id} grid`);
  }
});

test('every course resolves by subject slug, building id and building slug', () => {
  for (const course of LOCAL_COURSES) {
    for (const key of [course.subject.slug, course.subject.building_id, course.subject.building_slug]) {
      assert.equal(getLocalCourse(key)?.subject.id, course.subject.id, key);
    }
    // Course buildings must exist on the map.
    assert.ok(LOCAL_BUILDINGS.some((b) => b.id === course.subject.building_id));
  }
});

test('navigation chain: building -> roadmap -> node -> lesson with quiz', () => {
  assert.ok(totalLocalLessons() >= 12, 'several real lessons across branches');
  const branches = new Set(LOCAL_COURSES.map((c) => c.subject.district_name));
  assert.ok(branches.size >= 3, 'lessons span multiple districts');
  for (const course of LOCAL_COURSES) {
    const roadmap = getLocalRoadmap(course.subject.building_slug);
    assert.ok(roadmap.nodes.length >= 2);
    assert.deepEqual(
      roadmap.nodes.map((n) => n.node_order),
      roadmap.nodes.map((_, i) => i + 1),
      `${course.subject.slug} node order`
    );
    for (const node of roadmap.nodes) {
      assert.equal(node.has_lesson, true, `${node.id} has lesson`);
      const detail = getLocalNode(node.id);
      assert.ok(detail.lesson.title && detail.lesson.summary);
      assert.ok(detail.lesson.sections.length >= 2, `${node.id} sections`);
      assert.ok(detail.lesson.key_takeaways.length >= 2);
      assert.ok(detail.lesson.quiz.length >= 2, `${node.id} quiz`);
      for (const q of detail.lesson.quiz) {
        assert.ok(q.options.length >= 2);
        assert.ok(q.answerIndex >= 0 && q.answerIndex < q.options.length);
        assert.ok(q.explanation.length > 10);
      }
    }
  }
});

test('ids are unique across courses, nodes and lessons', () => {
  const ids = [];
  for (const c of LOCAL_COURSES) {
    ids.push(c.subject.id);
    for (const n of c.nodes) ids.push(n.id, n.lesson.id);
  }
  assert.equal(new Set(ids).size, ids.length);
});

test('empty buildings report zero lessons (honest coming-soon)', () => {
  assert.equal(buildingLessonCount({ slug: 'k8s-building', id: 'bld_k8s' }), 0);
  assert.ok(buildingLessonCount({ slug: 'html-building', id: 'bld_html' }) >= 4);
  assert.ok(buildingLessonCount({ slug: 'react-building', id: 'bld_react' }) >= 3);
  assert.ok(buildingLessonCount({ slug: 'nodejs-building', id: 'bld_nodejs' }) >= 3);
  assert.equal(getLocalRoadmap('k8s-building'), null);
  assert.equal(getLocalNode('node_does_not_exist'), null);
});

test('search finds courses and lessons by typing', () => {
  const flex = searchCatalog('flexbox');
  assert.ok(flex.some((r) => r.type === 'lesson' && /flexbox/i.test(r.title)));
  const py = searchCatalog('python');
  assert.ok(py.some((r) => r.building.slug === 'python-building'));
  const join = searchCatalog('join');
  assert.ok(join.some((r) => r.node?.id === 'node_sql_02'));
  assert.deepEqual(searchCatalog('zzzz-nothing'), []);
  assert.deepEqual(searchCatalog(''), []);
});

test('local curriculum maps semesters to real buildings', () => {
  const { semesters } = getLocalCurriculum();
  assert.equal(semesters.length, 8);
  const courses = semesters.flatMap((s) => s.courses);
  assert.ok(courses.length >= 5);
  for (const c of courses) {
    assert.ok(c.building_slug && c.building_id);
    assert.ok(getLocalCourse(c.building_slug), `${c.building_slug} resolves`);
  }
});

test('wave 3: 11 courses / 32 lessons with integrity across all of them', () => {
  assert.equal(LOCAL_COURSES.length, 11);
  assert.equal(totalLocalLessons(), 32);
  const slugs = LOCAL_COURSES.map((c) => c.subject.slug);
  for (const slug of ['react-basics', 'nodejs-apis', 'typescript-basics', 'docker-basics']) assert.ok(slugs.includes(slug), slug);
  // Every lesson: original-content shape (summary, sections, takeaways, quiz).
  for (const course of LOCAL_COURSES) {
    for (const node of course.nodes) {
      assert.ok(node.lesson.summary.length > 40, node.id);
      assert.ok(node.lesson.sections.every((sec) => sec.heading && sec.body.length > 60), node.id);
      const questions = node.lesson.quiz.map((q) => q.question);
      assert.equal(new Set(questions).size, questions.length, `${node.id} quiz questions unique`);
    }
  }
});

test('search-by-typing reaches new lessons (multi-token)', () => {
  assert.ok(searchCatalog('usestate').some((r) => r.node?.id === 'node_react_02'));
  assert.ok(searchCatalog('binary search').some((r) => r.node?.id === 'node_dsa_03'));
  assert.ok(searchCatalog('css grid').some((r) => r.node?.id === 'node_css_03'));
  assert.ok(searchCatalog('environment variables').some((r) => r.node?.id === 'node_node_03'));
  assert.deepEqual(searchCatalog('react zzzz'), []);
});

test('course tree: districts -> courses -> lessons, progress, coming-soon', () => {
  const done = new Set(['node_html_01', 'node_html_02']);
  const tree = getCourseTree(done);
  assert.equal(tree.length, 15, 'all districts present as branches');
  const web = tree.find((b) => b.district.slug === 'web');
  const html = web.courses.find((c) => c.subject.slug === 'html-foundations');
  assert.equal(html.progress.done, 2);
  assert.equal(html.progress.total, 4);
  assert.equal(html.progress.pct, 50);
  assert.equal(html.lessons.filter((l) => l.completed).length, 2);
  // Wave 3 filled the TypeScript building; honest coming-soon remains
  // for buildings without lessons (Kubernetes in the Cloud District).
  assert.ok(web.courses.some((c) => c.subject.slug === 'typescript-basics'));
  const cloud = tree.find((b) => b.district.slug === 'cloud');
  assert.ok(cloud.courses.some((c) => c.subject.slug === 'docker-basics'));
  assert.ok(cloud.comingSoonBuildings.some((b) => b.slug === 'k8s-building'));
  // Filtered tree only keeps matching branches.
  const filtered = getCourseTree(done, 'binary search');
  assert.ok(filtered.length >= 1 && filtered.every((b) => b.courses.length > 0));
  assert.ok(filtered.some((b) => b.courses.some((c) => c.subject.slug === 'data-structures')));
  assert.deepEqual(getCourseTree(done, 'zzzz-nothing'), []);
  const react = getLocalCourse('react-building');
  assert.deepEqual(courseProgress(react, new Set()), { done: 0, total: 3, pct: 0 });
});

test('wave 3 lessons are searchable by typing (typescript + docker)', () => {
  assert.ok(searchCatalog('typescript union').some((r) => r.node?.id === 'node_ts_03'));
  assert.ok(searchCatalog('dockerfile').some((r) => r.node?.id === 'node_docker_02'));
  assert.ok(searchCatalog('volumes compose').some((r) => r.node?.id === 'node_docker_03'));
  assert.equal(buildingLessonCount({ slug: 'typescript-building', id: 'bld_typescript' }), 3);
  assert.equal(buildingLessonCount({ slug: 'docker-building', id: 'bld_docker' }), 3);
});

test('progress merge plan: guest local + server union, unknown ids dropped', () => {
  const plan = planProgressMerge(
    ['node_ts_01', 'node_html_01', 'node_ts_01', 'node_gone_99', 42, null],
    ['node_html_01', 'node_docker_01', 'junk']
  );
  assert.deepEqual(plan.merged, ['node_docker_01', 'node_html_01', 'node_ts_01']);
  assert.deepEqual(plan.toPush, ['node_ts_01'], 'only local-only known ids need pushing');
  assert.deepEqual(planProgressMerge([], []), { merged: [], toPush: [] });
  assert.deepEqual(planProgressMerge(null, undefined), { merged: [], toPush: [] });
  // Server-only progress (second device) merges down with nothing to push.
  const down = planProgressMerge(new Set(), ['node_css_01']);
  assert.deepEqual(down, { merged: ['node_css_01'], toPush: [] });
});

test('guest→account sync pushes local-only, merges server, survives failures', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  try {
    // Guest completed two lessons on this device.
    markNodeCompletedLocally('node_ts_01');
    markNodeCompletedLocally('node_docker_02');
    const calls = [];
    const fetchFn = async (url, opts) => {
      calls.push({ url, opts });
      // One push fails (network), the other lands.
      if (url.includes('node_docker_02')) throw new Error('offline');
      return { ok: true, status: 200 };
    };
    const result = await syncLocalProgressToServer({
      fetchFn, apiBase: 'https://api.example', accessToken: 'tok',
      serverNodeIds: ['node_html_01'] // already on the account (other device)
    });
    assert.deepEqual(result.pushed, ['node_ts_01']);
    assert.deepEqual(result.failed, ['node_docker_02']);
    assert.equal(calls.length, 2, 'server-known ids are not re-pushed');
    for (const c of calls) {
      assert.match(c.url, /\/api\/v1\/costudy\/nodes\/node_(ts_01|docker_02)\/complete$/);
      assert.equal(c.opts.method, 'POST');
      assert.equal(c.opts.headers.Authorization, 'Bearer tok');
    }
    // Local view is the union and nothing was un-completed by the failure.
    assert.deepEqual(
      [...getCompletedNodeIds()].sort(),
      ['node_docker_02', 'node_html_01', 'node_ts_01']
    );
    // Retry after reconnect: only the failed node is pushed.
    const retry = await syncLocalProgressToServer({
      fetchFn: async () => ({ ok: true, status: 200 }),
      apiBase: '', accessToken: 'tok',
      serverNodeIds: ['node_html_01', 'node_ts_01']
    });
    assert.deepEqual(retry.pushed, ['node_docker_02']);
    assert.deepEqual(retry.failed, []);
    // No token: nothing is pushed, local progress untouched.
    const anon = await syncLocalProgressToServer({
      fetchFn, serverNodeIds: [], localIds: ['node_css_01']
    });
    assert.deepEqual(anon.pushed, []);
    assert.deepEqual(anon.failed, ['node_css_01']);
  } finally {
    delete globalThis.localStorage;
  }
});

test('audit: tree search keeps branch for course+lesson multi-token query', async () => {
  const { getCourseTree: tree, searchCatalog: search, getNextLocalNode, getLocalCurriculum: curr } =
    await import('./localCatalog.js');
  // "typescript" matches the course, "union" the lesson: both the
  // dropdown search and the tree must keep node_ts_03.
  assert.ok(search('typescript union').some((r) => r.node?.id === 'node_ts_03'));
  const filtered = tree(new Set(), 'typescript union');
  assert.ok(filtered.some((b) => b.courses.some(
    (c) => c.subject.slug === 'typescript-basics'
      && c.lessons.some((l) => l.id === 'node_ts_03'))));
  const dockerTree = tree(new Set(), 'docker volumes');
  assert.ok(dockerTree.some((b) => b.courses.some((c) => c.subject.slug === 'docker-basics')));
  // Punctuation tokenisation: people type node.js / css-grid / docker-compose.
  assert.ok(search('node.js environment').some((r) => r.node?.id === 'node_node_03'));
  assert.ok(search('css-grid').some((r) => r.node?.id === 'node_css_03'));
  assert.ok(search('docker-compose volumes').some((r) => r.node?.id === 'node_docker_03'));
  // Next-lesson navigation: mid-course, end-of-course, unknown.
  assert.equal(getNextLocalNode('node_ts_01').node.id, 'node_ts_02');
  assert.equal(getNextLocalNode('node_ts_03'), null);
  assert.equal(getNextLocalNode('node_nope'), null);
  // Curriculum places wave-3 courses (semesters 4 and 5).
  const sems = curr().semesters;
  assert.ok(sems[3].courses.some((c) => c.subject_slug === 'typescript-basics'));
  assert.ok(sems[4].courses.some((c) => c.subject_slug === 'docker-basics'));
});
