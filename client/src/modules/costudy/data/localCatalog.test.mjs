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
  courseProgress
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
  assert.equal(buildingLessonCount({ slug: 'typescript-building', id: 'bld_typescript' }), 0);
  assert.ok(buildingLessonCount({ slug: 'html-building', id: 'bld_html' }) >= 4);
  assert.ok(buildingLessonCount({ slug: 'react-building', id: 'bld_react' }) >= 3);
  assert.ok(buildingLessonCount({ slug: 'nodejs-building', id: 'bld_nodejs' }) >= 3);
  assert.equal(getLocalRoadmap('typescript-building'), null);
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

test('wave 2: 9 courses / 26 lessons with integrity across all of them', () => {
  assert.equal(LOCAL_COURSES.length, 9);
  assert.equal(totalLocalLessons(), 26);
  const slugs = LOCAL_COURSES.map((c) => c.subject.slug);
  for (const slug of ['react-basics', 'nodejs-apis']) assert.ok(slugs.includes(slug), slug);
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
  // Honest coming-soon: TypeScript building has no course yet.
  assert.ok(web.comingSoonBuildings.some((b) => b.slug === 'typescript-building'));
  // Filtered tree only keeps matching branches.
  const filtered = getCourseTree(done, 'binary search');
  assert.ok(filtered.length >= 1 && filtered.every((b) => b.courses.length > 0));
  assert.ok(filtered.some((b) => b.courses.some((c) => c.subject.slug === 'data-structures')));
  assert.deepEqual(getCourseTree(done, 'zzzz-nothing'), []);
  const react = getLocalCourse('react-building');
  assert.deepEqual(courseProgress(react, new Set()), { done: 0, total: 3, pct: 0 });
});
