// CoStudy mega catalog integrity tests.
// Run: node --test client/src/modules/costudy/data/megaCatalog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MEGA_CAREERS,
  MEGA_SUBJECTS,
  SUBJECT_COUNT,
  subjectsForCareer
} from './megaCatalog.js';

const EMOJI = /\p{Extended_Pictographic}/u;

test('at least 440 subjects across at least 22 career roads', () => {
  assert.ok(MEGA_SUBJECTS.length >= 440, `${MEGA_SUBJECTS.length} subjects`);
  assert.equal(SUBJECT_COUNT, MEGA_SUBJECTS.length);
  assert.ok(MEGA_CAREERS.length >= 22, `${MEGA_CAREERS.length} careers`);
});

test('subject ids and titles are all distinct', () => {
  assert.equal(new Set(MEGA_SUBJECTS.map((s) => s.id)).size, MEGA_SUBJECTS.length);
  assert.equal(new Set(MEGA_SUBJECTS.map((s) => s.title)).size, MEGA_SUBJECTS.length);
  assert.equal(new Set(MEGA_CAREERS.map((c) => c.id)).size, MEGA_CAREERS.length);
});

test('every career has at least 12 subjects, in step order', () => {
  const subjectById = new Map(MEGA_SUBJECTS.map((s) => [s.id, s]));
  for (const career of MEGA_CAREERS) {
    assert.ok(career.subjects.length >= 12, `${career.id}: ${career.subjects.length}`);
    assert.ok(career.label && career.sub && career.color && career.icon, career.id);
    // Icon is a short text code, never an emoji.
    assert.match(career.icon, /^[A-Z]{2,5}$/, `${career.id} icon`);
    assert.ok(!EMOJI.test(career.icon), `${career.id} icon emoji`);
    const subjects = subjectsForCareer(career.id);
    assert.deepEqual(subjects.map((s) => s.id), career.subjects, career.id);
    assert.deepEqual(
      subjects.map((s) => s.step),
      subjects.map((_, i) => i + 1),
      `${career.id} steps`
    );
    for (const id of career.subjects) {
      assert.equal(subjectById.get(id)?.career, career.id, id);
    }
  }
  assert.deepEqual(subjectsForCareer('no-such-career'), []);
});

test('aviation, civil, AI, cyber and space roads are present', () => {
  const ids = MEGA_CAREERS.map((c) => c.id);
  for (const id of ['aviation', 'civil', 'ai', 'cyber', 'space']) {
    assert.ok(ids.includes(id), id);
    assert.ok(subjectsForCareer(id).length >= 12, id);
  }
  const labels = MEGA_CAREERS.map((c) => c.label.toLowerCase()).join(' ');
  for (const word of ['aviation', 'civil', 'ai', 'cyber', 'space']) {
    assert.ok(labels.includes(word), word);
  }
});

test('every subject is complete: level, chapters, projects, demand, layman', () => {
  const levels = new Set(['Foundation', 'Intermediate', 'Advanced', 'Career Ready']);
  for (const s of MEGA_SUBJECTS) {
    assert.ok(s.title.length > 3, s.id);
    assert.ok(levels.has(s.level), `${s.id} level ${s.level}`);
    assert.ok(Number.isInteger(s.chapters) && s.chapters >= 1, `${s.id} chapters`);
    assert.ok(Number.isInteger(s.projects) && s.projects >= 1, `${s.id} projects`);
    assert.ok(['Very High', 'High', 'Steady'].includes(s.demand), `${s.id} demand`);
    assert.ok(typeof s.layman === 'string' && s.layman.length > 20, `${s.id} layman`);
    assert.ok(!s.layman.includes('\n'), `${s.id} layman is one line`);
    assert.ok(!EMOJI.test(s.layman), `${s.id} layman emoji`);
  }
  // Layman lines are templated by domain but never identical.
  assert.equal(new Set(MEGA_SUBJECTS.map((s) => s.layman)).size, MEGA_SUBJECTS.length);
});

test('economy: first 3 per career free, then 40-90, earn is 100', () => {
  for (const career of MEGA_CAREERS) {
    for (const s of subjectsForCareer(career.id)) {
      if (s.step <= 3) assert.equal(s.cost, 0, `${s.id} should be free`);
      else assert.ok(s.cost >= 40 && s.cost <= 90, `${s.id} cost ${s.cost}`);
      assert.equal(s.earn, 100, s.id);
    }
  }
});

test('curriculum order: foundations first, interview/job last', () => {
  for (const career of MEGA_CAREERS) {
    const subjects = subjectsForCareer(career.id);
    assert.equal(subjects[0].level, 'Foundation', career.id);
    assert.equal(subjects.at(-1).level, 'Career Ready', career.id);
    assert.match(subjects.at(-1).title, /interview|career|portfolio/i, career.id);
  }
});
