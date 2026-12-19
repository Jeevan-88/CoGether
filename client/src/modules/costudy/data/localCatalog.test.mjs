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
  getLocalCurriculum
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
  assert.equal(buildingLessonCount({ slug: 'react-building', id: 'bld_react' }), 0);
  assert.ok(buildingLessonCount({ slug: 'html-building', id: 'bld_html' }) >= 4);
  assert.equal(getLocalRoadmap('react-building'), null);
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
