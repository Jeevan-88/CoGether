/**
 * CoStudy catalog seed: 15 districts, 28 buildings, 11 courses (subjects),
 * 32 learning nodes and 32 lessons, upserted idempotently into the
 * costudy.* tables created by migration 011.
 *
 * Why: migration 011 seeds the city shell but only ONE lesson; the real
 * lesson content lived only in the client catalog
 * (client/src/modules/costudy/data/localCatalog.js + moreCourses.js).
 * catalog.json is a snapshot of that client catalog (same ids, so server
 * progress rows line up with local progress). test/
 * costudy_seed_progress.test.js asserts parity with the client catalog so
 * the two cannot drift silently; regenerate the snapshot from
 * LOCAL_DISTRICTS / LOCAL_BUILDINGS / LOCAL_COURSES after content edits.
 *
 * Idempotency: every write is INSERT ... ON CONFLICT (id) DO UPDATE, so
 * re-running refreshes content in place and never duplicates rows or
 * touches user_progress. No accounts/passwords are seeded here (that is
 * packages/database/seed.js, which requires env-supplied passwords).
 *
 * Run manually:  node server/services/costudy/seedCatalog.js
 * (requires a real DATABASE_URL; refuses the dev simulation store).
 * The server also runs it once after migrations on boot when a real
 * database is configured (see seedCostudyCatalogOnBoot + server.js);
 * a seed failure is logged, never fatal — the client local catalog
 * remains the fallback.
 */

const CATALOG = require('./catalog.json');

function buildLessonMarkdown(lesson) {
  const parts = [`# ${lesson.title}`];
  if (lesson.summary) parts.push(lesson.summary);
  for (const section of lesson.sections || []) {
    parts.push(`## ${section.heading}\n\n${section.body}`);
    if (section.code) parts.push('```\n' + section.code + '\n```');
  }
  if (Array.isArray(lesson.quiz) && lesson.quiz.length) {
    const quiz = lesson.quiz.map((q, i) => {
      const options = q.options.map((o, j) => `${String.fromCharCode(65 + j)}. ${o}`).join('\n');
      const answer = q.options[q.answerIndex];
      return `${i + 1}. ${q.question}\n${options}\n\nAnswer: ${answer}. ${q.explanation || ''}`.trim();
    });
    parts.push(`## Check yourself\n\n${quiz.join('\n\n')}`);
  }
  return parts.join('\n\n');
}

function validateCatalog(catalog = CATALOG) {
  const errors = [];
  const nodeIds = new Set();
  const lessonIds = new Set();
  for (const course of catalog.courses || []) {
    if (!course.subject?.id || !course.subject?.slug || !course.subject?.building_id) {
      errors.push('course subject missing id/slug/building_id');
    }
    for (const node of course.nodes || []) {
      if (nodeIds.has(node.id)) errors.push(`duplicate node ${node.id}`);
      nodeIds.add(node.id);
      if (!node.lesson?.id) errors.push(`node ${node.id} has no lesson`);
      else {
        if (lessonIds.has(node.lesson.id)) errors.push(`duplicate lesson ${node.lesson.id}`);
        lessonIds.add(node.lesson.id);
        if (!node.lesson.sections?.length) errors.push(`lesson ${node.lesson.id} has no sections`);
      }
    }
  }
  return errors;
}

/**
 * Upsert the whole catalog through an injectable query(text, params)
 * (pg Pool/Client query, or a fake in simulation tests).
 * Returns { districts, buildings, courses, nodes, lessons } counts.
 */
async function seedCostudyCatalog({ query, catalog = CATALOG } = {}) {
  if (typeof query !== 'function') throw new Error('seedCostudyCatalog requires a query function');
  const errors = validateCatalog(catalog);
  if (errors.length) throw new Error(`Invalid CoStudy catalog: ${errors.join('; ')}`);

  const nodeCountByBuilding = new Map();
  for (const course of catalog.courses) {
    nodeCountByBuilding.set(
      course.subject.building_id,
      (nodeCountByBuilding.get(course.subject.building_id) || 0) + course.nodes.length
    );
  }

  for (const d of catalog.districts) {
    await query(
      `INSERT INTO costudy.districts (id, slug, name, theme_color, accent_color, description, order_index, icon, position_x, position_y)
       VALUES ($1,$2,$3,$4,'#0B0B0B',$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug, name=EXCLUDED.name,
         theme_color=EXCLUDED.theme_color, description=EXCLUDED.description,
         order_index=EXCLUDED.order_index, icon=EXCLUDED.icon`,
      [d.id, d.slug, d.name, d.theme_color, d.description, d.order_index, d.icon, d.grid_x, d.grid_y]
    );
  }

  for (const b of catalog.buildings) {
    await query(
      `INSERT INTO costudy.buildings (id, district_id, slug, name, category, total_nodes, icon, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET district_id=EXCLUDED.district_id, slug=EXCLUDED.slug,
         name=EXCLUDED.name, category=EXCLUDED.category, icon=EXCLUDED.icon, status=EXCLUDED.status`,
      [b.id, b.district_id, b.slug, b.name, b.category, nodeCountByBuilding.get(b.id) || 0, b.icon, b.status || 'AVAILABLE']
    );
  }

  let nodes = 0;
  let lessons = 0;
  for (const course of catalog.courses) {
    const s = course.subject;
    await query(
      `INSERT INTO costudy.subjects (id, building_id, slug, name, description, syllabus_code, icon)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET building_id=EXCLUDED.building_id, name=EXCLUDED.name,
         description=EXCLUDED.description, syllabus_code=EXCLUDED.syllabus_code, icon=EXCLUDED.icon`,
      [s.id, s.building_id, s.slug, s.name, s.description, s.syllabus_code, s.icon]
    );
    for (const node of course.nodes) {
      await query(
        `INSERT INTO costudy.learning_nodes (id, subject_id, node_order, slug, title, location_type, description, estimated_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET subject_id=EXCLUDED.subject_id, node_order=EXCLUDED.node_order,
           slug=EXCLUDED.slug, title=EXCLUDED.title, location_type=EXCLUDED.location_type,
           description=EXCLUDED.description, estimated_minutes=EXCLUDED.estimated_minutes`,
        [node.id, s.id, node.node_order, node.slug, node.title, node.location_type, node.description, node.estimated_minutes]
      );
      nodes += 1;
      const lesson = node.lesson;
      await query(
        `INSERT INTO costudy.lessons (id, node_id, title, summary, content_markdown, key_takeaways, sandbox_starter_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET node_id=EXCLUDED.node_id, title=EXCLUDED.title,
           summary=EXCLUDED.summary, content_markdown=EXCLUDED.content_markdown,
           key_takeaways=EXCLUDED.key_takeaways, sandbox_starter_code=EXCLUDED.sandbox_starter_code`,
        [lesson.id, node.id, lesson.title, lesson.summary, buildLessonMarkdown(lesson),
         lesson.key_takeaways || [], lesson.sandbox_starter_code || null]
      );
      lessons += 1;
    }
  }

  return {
    districts: catalog.districts.length,
    buildings: catalog.buildings.length,
    courses: catalog.courses.length,
    nodes,
    lessons
  };
}

/**
 * Boot-time seed (called from server.js after migrations). No-op in the
 * dev simulation store; transactional on a dedicated pool client when a
 * real database is configured. Never throws — returns counts or null.
 */
async function seedCostudyCatalogOnBoot(db) {
  const { logger } = require('../../../packages/observability');
  if (!db || db.isSimulated || !db.pool) {
    logger.info('CoStudy catalog seed skipped (no real database configured)');
    return null;
  }
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const counts = await seedCostudyCatalog({ query: (t, p) => client.query(t, p) });
    await client.query('COMMIT');
    logger.info('CoStudy catalog seeded', counts);
    return counts;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('CoStudy catalog seed failed (client local catalog remains fallback)', { error: err.message });
    return null;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  (async () => {
    const { db } = require('../../../packages/database');
    if (db.isSimulated || !db.pool) {
      console.error('Refusing to seed: no real database configured (set DATABASE_URL). Simulation store left untouched.');
      process.exit(1);
    }
    const counts = await seedCostudyCatalogOnBoot(db);
    if (!counts) process.exit(1);
    console.log(`CoStudy catalog seeded: ${counts.courses} courses, ${counts.lessons} lessons ` +
      `(${counts.districts} districts, ${counts.buildings} buildings, ${counts.nodes} nodes). Idempotent — safe to re-run.`);
    await db.close().catch(() => {});
    process.exit(0);
  })();
}

module.exports = { CATALOG, buildLessonMarkdown, validateCatalog, seedCostudyCatalog, seedCostudyCatalogOnBoot };
