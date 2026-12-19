import React, { useMemo, useState } from 'react';
import { getCourseTree, getCompletedNodeIds } from '../data/localCatalog.js';
import './CourseTree.css';

/**
 * Course tree navigation: District → Course → Lesson.
 * Expand/collapse per branch, per-course progress bars from local
 * completion, and search-by-typing filtering (branches with matches
 * auto-expand while a query is present). Buildings without lessons are
 * shown muted as "coming soon" — never as open courses.
 *
 * 3D-lite (CourseTree.css): district branches are layered canopy cards
 * whose depth/shadow grows with branch progress, lesson rows hang from
 * connector stems, and a canopy bar shows whole-tree completion. Pure
 * CSS transforms in the existing cream/black/theme-colour feel.
 */
export default function CourseTree({ searchQuery = '', onSelectBuilding, onSelectLesson }) {
  // Read fresh each render: server progress merges into local storage
  // asynchronously (CoStudyWorld), and the tree must reflect it.
  const completedIds = getCompletedNodeIds();
  const completedKey = [...completedIds].sort().join(',');
  const tree = useMemo(
    () => getCourseTree(completedIds, searchQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [completedKey, searchQuery]
  );
  const searching = Boolean(searchQuery.trim());
  const totalLessons = tree.reduce((sum, b) => sum + b.lessonCount, 0);
  const totalDone = tree.reduce((sum, b) => sum + b.doneCount, 0);
  const canopyPct = totalLessons ? Math.round((totalDone / totalLessons) * 100) : 0;
  // Default: expand districts that have written lessons.
  const [openDistricts, setOpenDistricts] = useState(null);
  const [openCourses, setOpenCourses] = useState(() => new Set());

  const isDistrictOpen = (branch) =>
    searching ||
    (openDistricts ? openDistricts.has(branch.district.id) : branch.courses.length > 0);
  const toggleDistrict = (branch) => {
    setOpenDistricts((prev) => {
      const base = prev
        ? new Set(prev)
        : new Set(tree.filter((b) => b.courses.length > 0).map((b) => b.district.id));
      if (base.has(branch.district.id)) base.delete(branch.district.id);
      else base.add(branch.district.id);
      return base;
    });
  };
  const isCourseOpen = (slug) => searching || openCourses.has(slug);
  const toggleCourse = (slug) =>
    setOpenCourses((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });

  const bar = (pct) => (
    <span style={{ display: 'block', height: '6px', background: '#E8E2D2', border: '1px solid #0B0B0B', borderRadius: '3px', overflow: 'hidden', marginTop: '4px' }}>
      <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: '#7CB518' }} />
    </span>
  );

  return (
    <aside
      className="ct-root"
      data-testid="costudy-course-tree"
      aria-label="Course tree"
      style={{
        width: '320px', flexShrink: 0, overflowY: 'auto', background: '#FFFDF4',
        borderLeft: '2px solid #0B0B0B', padding: '14px', boxSizing: 'border-box'
      }}
    >
      <div style={{ fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
        🌳 Course Tree
      </div>
      <p style={{ fontSize: '0.75rem', color: '#666', fontWeight: 700, margin: '0 0 12px' }}>
        {searching
          ? `Branches matching “${searchQuery.trim()}”`
          : 'District → course → lesson. Progress is saved on this device.'}
      </p>

      {!searching && totalLessons > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div className="ct-canopy" role="progressbar" aria-valuenow={canopyPct}
            aria-valuemin={0} aria-valuemax={100}
            aria-label={`Course tree progress: ${totalDone} of ${totalLessons} lessons complete`}>
            <div className="ct-canopy-fill" style={{ width: `${canopyPct}%` }} />
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#666', marginTop: '4px' }}>
            🌿 Canopy {totalDone}/{totalLessons} lessons ({canopyPct}%)
          </div>
        </div>
      )}

      {tree.length === 0 && (
        <p style={{ fontWeight: 700, color: '#666' }}>
          No courses or lessons match “{searchQuery.trim()}” yet.
        </p>
      )}

      {tree.map((branch) => (
        <div key={branch.district.id} style={{ marginBottom: '10px' }}>
          <button
            type="button"
            className="ct-branch-btn"
            aria-expanded={isDistrictOpen(branch)}
            onClick={() => toggleDistrict(branch)}
            style={{
              width: '100%', textAlign: 'left', cursor: 'pointer', background: branch.district.theme_color || '#CCFF00',
              border: '2px solid #0B0B0B', borderRadius: '8px', padding: '8px 10px', fontWeight: 900,
              // Canopy depth grows as the branch fills in (3px -> 7px).
              '--ct-depth': `${3 + Math.round(4 * (branch.lessonCount ? branch.doneCount / branch.lessonCount : 0))}px`
            }}
          >
            {isDistrictOpen(branch) ? '▾' : '▸'} {branch.district.name}
            <span style={{ float: 'right', fontSize: '0.72rem' }}>
              {branch.lessonCount ? `${branch.doneCount}/${branch.lessonCount} lessons` : 'coming soon'}
            </span>
          </button>

          {isDistrictOpen(branch) && (
            <div className="ct-branch-body" style={{ marginLeft: '12px', borderLeft: '2px dashed #C9C2AC', paddingLeft: '10px', marginTop: '8px' }}>
              {branch.courses.map((course) => (
                <div key={course.subject.slug} style={{ marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                    <button
                      type="button"
                      aria-expanded={isCourseOpen(course.subject.slug)}
                      aria-label={`Toggle ${course.subject.name} lessons`}
                      onClick={() => toggleCourse(course.subject.slug)}
                      style={{ cursor: 'pointer', background: 'transparent', border: 'none', fontWeight: 900, padding: '2px' }}
                    >
                      {isCourseOpen(course.subject.slug) ? '▾' : '▸'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectBuilding?.(course.building)}
                      style={{ cursor: 'pointer', background: 'transparent', border: 'none', textAlign: 'left', padding: 0, flex: 1 }}
                    >
                      <span style={{ fontWeight: 900, fontSize: '0.88rem' }}>{course.subject.name}</span>
                      <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#777' }}>
                        {course.building.name} · {course.progress.done}/{course.progress.total} done ({course.progress.pct}%)
                      </span>
                      {bar(course.progress.pct)}
                    </button>
                  </div>

                  {isCourseOpen(course.subject.slug) && (
                    <div style={{ marginLeft: '22px', marginTop: '4px' }}>
                      {course.lessons.map((lessonItem) => (
                        <button
                          key={lessonItem.id}
                          type="button"
                          className={`ct-lesson${lessonItem.completed ? ' ct-lesson-done' : ''}`}
                          onClick={() => onSelectLesson?.({
                            type: 'lesson',
                            building: course.building,
                            subject: course.subject,
                            node: { id: lessonItem.id, node_order: lessonItem.node_order, title: lessonItem.nodeTitle }
                          })}
                          style={{
                            display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
                            background: lessonItem.completed ? '#EAF5D2' : 'transparent',
                            border: 'none', borderRadius: '6px', padding: '5px 8px',
                            fontSize: '0.82rem', fontWeight: 700
                          }}
                        >
                          {lessonItem.completed ? '✓' : '○'} {lessonItem.node_order}. {lessonItem.title}
                        </button>
                      ))}
                      {course.lessons.length === 0 && (
                        <span style={{ fontSize: '0.78rem', color: '#888', fontWeight: 700 }}>
                          No lessons match the search in this course.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {!searching && branch.comingSoonBuildings.map((b) => (
                <div
                  key={b.id}
                  style={{ fontSize: '0.8rem', fontWeight: 700, color: '#999', padding: '3px 0 3px 22px' }}
                  title="Lessons not written yet"
                >
                  🏗️ {b.name} — coming soon
                </div>
              ))}
              {!searching && branch.courses.length === 0 && branch.comingSoonBuildings.length === 0 && (
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#999', paddingLeft: '22px' }}>
                  Lessons coming soon.
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </aside>
  );
}
