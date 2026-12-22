import React, { useState, useEffect } from 'react';
import CodeSandbox from './CodeSandbox';
import { API_URL } from '../../../config/api.js';
import { getLocalNode, getNextLocalNode, markNodeCompletedLocally, getCompletedNodeIds } from '../data/localCatalog.js';
import { useAuth } from '../../../core/AuthContext.jsx';

const API_BASE = API_URL;

/**
 * Lesson Stage — renders whatever lesson the node actually has.
 *
 * Data order: server lesson (GET /nodes/:id) when it exists, otherwise the
 * local content catalog (data/localCatalog.js). If neither has a lesson the
 * stage says so honestly instead of showing placeholder content. Steps are
 * Learn -> Check yourself (quiz, when present) -> Practice (sandbox, when
 * the lesson ships starter code) -> Complete.
 */

// Minimal, safe markdown-ish renderer for server content_markdown:
// headings, fenced code, bullet lists and paragraphs. Text is rendered as
// React text nodes (never innerHTML), so lesson content cannot inject HTML.
function renderMarkdown(md) {
  if (!md) return null;
  // The seed markdown ends with a "## Check yourself" section containing
  // quiz questions AND answers. Never render it in the Learn step —
  // the quiz step is where answers are revealed.
  const visible = String(md).split(/^##\s+Check yourself\s*$/m)[0];
  const blocks = [];
  const lines = visible.split('\n');
  let code = null;
  let list = null;
  const flushList = () => {
    if (list) {
      blocks.push(
        <ul key={blocks.length} style={{ paddingLeft: '20px', lineHeight: 1.6 }}>
          {list.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      );
      list = null;
    }
  };
  lines.forEach((line) => {
    if (line.trim().startsWith('```')) {
      if (code === null) {
        flushList();
        code = [];
      } else {
        blocks.push(<div key={blocks.length} className="cs-code-snippet">{code.join('\n')}</div>);
        code = null;
      }
      return;
    }
    if (code !== null) {
      code.push(line);
      return;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)/);
    if (heading) {
      flushList();
      blocks.push(
        <h3 key={blocks.length} style={{ fontSize: '1.15rem', fontWeight: 900, marginTop: '22px' }}>
          {heading[2].replace(/\*\*/g, '')}
        </h3>
      );
      return;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      list = list || [];
      list.push(line.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '').replace(/`/g, ''));
      return;
    }
    flushList();
    if (line.trim()) {
      blocks.push(
        <p key={blocks.length} style={{ lineHeight: 1.6 }}>
          {line.replace(/\*\*/g, '').replace(/`/g, '')}
        </p>
      );
    }
  });
  flushList();
  if (code !== null && code.length) {
    blocks.push(<div key={blocks.length} className="cs-code-snippet">{code.join('\n')}</div>);
  }
  return blocks;
}

export default function LessonStage({ nodeId, subject, onNodeComplete, onBackToRoadmap, onSelectNode }) {
  const { user, accessToken } = useAuth();
  const [nodeData, setNodeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeStep, setActiveStep] = useState('LEARN');
  const [answers, setAnswers] = useState({});
  const [quizChecked, setQuizChecked] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setActiveStep('LEARN');
    setAnswers({});
    setQuizChecked(false);
    setCompleted(getCompletedNodeIds().has(nodeId));

    async function loadNode() {
      let data = null;
      try {
        const res = await fetch(`${API_BASE}/api/v1/costudy/nodes/${nodeId}`);
        const json = await res.json().catch(() => null);
        if (json?.success && json.lesson) {
          // Server lessons carry content_markdown; the local catalog copy
          // of the same lesson carries sections/quiz/reading time. Merge
          // so seeding the server never removes the quiz step.
          const localLesson = getLocalNode(nodeId)?.lesson;
          data = {
            ...json,
            source: 'server',
            lesson: {
              ...json.lesson,
              sections: json.lesson.sections || localLesson?.sections,
              quiz: json.lesson.quiz || localLesson?.quiz,
              reading_time_minutes:
                json.lesson.reading_time_minutes || localLesson?.reading_time_minutes,
              key_takeaways:
                json.lesson.key_takeaways?.length
                  ? json.lesson.key_takeaways
                  : localLesson?.key_takeaways,
              // A server row seeded before the sandbox existed must not
              // remove the Practice step the local catalog ships.
              sandbox_starter_code:
                json.lesson.sandbox_starter_code || localLesson?.sandbox_starter_code,
              summary: json.lesson.summary || localLesson?.summary
            }
          };
        }
      } catch {
        // API unreachable — local catalog below covers it.
      }
      if (!data) data = getLocalNode(nodeId);
      if (!cancelled) {
        setNodeData(data);
        setLoading(false);
      }
    }
    if (nodeId) loadNode();
    else setLoading(false);
    return () => { cancelled = true; };
  }, [nodeId]);

  if (loading) {
    return (
      <div className="cs-lesson-stage" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>Loading lesson…</div>
      </div>
    );
  }

  const { node, lesson } = nodeData || {};

  if (!lesson) {
    return (
      <div className="cs-lesson-stage" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: '480px', padding: '24px' }}>
          <div style={{ fontSize: '2.4rem', marginBottom: '8px' }}>🚧</div>
          <div style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: '8px' }}>
            {node?.title || 'This lesson'} is coming soon
          </div>
          <p style={{ color: '#555', lineHeight: 1.5 }}>
            We haven’t written this lesson yet, so there’s nothing to study here
            today. Pick a node marked “Lesson ready” on the roadmap instead.
          </p>
          <button className="cs-node-action-btn" onClick={onBackToRoadmap}>
            ← Back to roadmap
          </button>
        </div>
      </div>
    );
  }

  const quiz = Array.isArray(lesson.quiz) ? lesson.quiz : [];
  const hasSandbox = Boolean(lesson.sandbox_starter_code);
  const steps = [
    { id: 'LEARN', label: 'Learn', icon: '📖' },
    ...(quiz.length ? [{ id: 'QUIZ', label: 'Check yourself', icon: '🧩' }] : []),
    ...(hasSandbox ? [{ id: 'PRACTICE', label: 'Practice', icon: '💻' }] : []),
    { id: 'COMPLETE', label: 'Complete', icon: '🏆' }
  ];
  const quizScore = quiz.filter((q, i) => answers[i] === q.answerIndex).length;
  const allAnswered = quiz.length > 0 && quiz.every((_, i) => answers[i] !== undefined);
  // Completion requires actually taking the quiz (checked answers),
  // unless the lesson was already completed on an earlier visit.
  // Previously the stepper/next buttons let learners skip straight to
  // Complete, posting a 0% score while still collecting +100 XP.
  const quizGateOpen = !quiz.length || quizChecked || completed;
  const stepLocked = (stepId) =>
    !quizGateOpen && (stepId === 'PRACTICE' || stepId === 'COMPLETE');
  const nextLesson = getNextLocalNode(nodeId);
  const stepPct = Math.round(((steps.findIndex((x) => x.id === activeStep) + 1) / steps.length) * 100);

  const handleComplete = () => {
    if (completed || !quizGateOpen) return; // no double XP / skipped quiz
    // Local completion always works (offline/guest fallback).
    markNodeCompletedLocally(nodeId);
    setCompleted(true);
    // Persist server-side for signed-in users (all catalog nodes are
    // seeded server-side now). Guests keep device-local progress only;
    // the API requires a non-guest token and writes only own progress.
    if (accessToken && !user?.isGuest) {
      const pct = quiz.length ? Math.round((quizScore / quiz.length) * 100) : 100;
      fetch(`${API_BASE}/api/v1/costudy/nodes/${nodeId}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ status: 'COMPLETED', score: pct, masteryPct: pct })
      }).catch(() => {});
    }
    if (onNodeComplete) onNodeComplete(nodeId, { quizScore, quizTotal: quiz.length });
  };

  const nextStep = () => {
    const idx = steps.findIndex((s) => s.id === activeStep);
    if (idx >= 0 && idx < steps.length - 1) setActiveStep(steps[idx + 1].id);
  };

  return (
    <div className="cs-lesson-stage">
      <div className="cs-stepper-ribbon">
        <button
          onClick={onBackToRoadmap}
          style={{
            background: '#FAF7EE', border: '1.5px solid #0B0B0B', borderRadius: '4px',
            padding: '4px 8px', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', marginRight: '6px'
          }}
        >
          ← Roadmap
        </button>
        {steps.map((s, idx) => (
          <div
            key={s.id}
            className={`cs-step-tab ${activeStep === s.id ? 'active' : ''} ${completed && s.id === 'COMPLETE' ? 'done' : ''}`}
            style={stepLocked(s.id) ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
            aria-disabled={stepLocked(s.id) || undefined}
            title={stepLocked(s.id) ? 'Answer the quiz first' : undefined}
            onClick={() => { if (!stepLocked(s.id)) setActiveStep(s.id); }}
          >
            <span className="cs-step-number">{idx + 1}</span>
            <span>{stepLocked(s.id) ? '🔒' : s.icon} {s.label}</span>
          </div>
        ))}
      </div>

      <div className="cs-lesson-progress" aria-hidden="true"><i style={{ width: `${stepPct}%` }} /></div>
      <div className="cs-stage-body">
        {activeStep === 'LEARN' && (
          <div className="cs-stage-split-left" style={{ maxWidth: '880px', margin: '0 auto' }}>
            <div className="cs-lesson-article">
              <span className="cs-quest-tag">
                {subject?.name || node?.subject_name || 'CoStudy'} • Lesson {node?.node_order || ''}
              </span>
              <h1>{lesson.title || node?.title}</h1>
              <div style={{ fontSize: '0.85rem', color: '#666', fontWeight: 700, marginBottom: '16px' }}>
                ~{lesson.reading_time_minutes || node?.estimated_minutes || 8} minutes
                {completed ? ' • ✓ Completed' : ''}
              </div>
              {lesson.summary && <p style={{ fontSize: '1rem', lineHeight: 1.6 }}>{lesson.summary}</p>}

              {Array.isArray(lesson.key_takeaways) && lesson.key_takeaways.length > 0 && (
                <div className="cs-lesson-takeaway-card">
                  <h3>⚡ Key takeaways</h3>
                  <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.88rem', lineHeight: 1.55 }}>
                    {lesson.key_takeaways.map((t, i) => <li key={i} style={{ marginBottom: '4px' }}>{t}</li>)}
                  </ul>
                </div>
              )}

              <div style={{ fontSize: '0.95rem', color: '#222' }}>
                {Array.isArray(lesson.sections) && lesson.sections.length > 0
                  ? lesson.sections.map((section, i) => (
                      <div key={i}>
                        <h3 style={{ fontSize: '1.15rem', fontWeight: 900, marginTop: '24px' }}>{section.heading}</h3>
                        <p style={{ lineHeight: 1.65 }}>{section.body}</p>
                        {section.code && <div className="cs-code-snippet">{section.code}</div>}
                      </div>
                    ))
                  : renderMarkdown(lesson.content_markdown)}
              </div>

              <div className="cs-lesson-cta">
                <button className="cs-node-action-btn" onClick={nextStep}>
                  {quiz.length ? 'Check yourself →' : hasSandbox ? 'Try it in the sandbox →' : 'Finish lesson →'}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeStep === 'QUIZ' && (
          <div className="cs-stage-split-left" style={{ maxWidth: '880px', margin: '0 auto' }}>
            <div className="cs-lesson-article">
              <span className="cs-quest-tag">CHECK YOURSELF</span>
              <h1>Quick quiz</h1>
              {quiz.map((q, qi) => (
                <div key={qi} style={{ marginBottom: '22px' }}>
                  <p style={{ fontWeight: 800, marginBottom: '8px' }}>{qi + 1}. {q.question}</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {q.options.map((option, oi) => {
                      const selected = answers[qi] === oi;
                      const showResult = quizChecked;
                      const isRight = oi === q.answerIndex;
                      return (
                        <button
                          key={oi}
                          onClick={() => { setAnswers((a) => ({ ...a, [qi]: oi })); setQuizChecked(false); }}
                          className="cs-quiz-option"
                          style={{
                            textAlign: 'left', cursor: 'pointer',
                            fontWeight: 600, fontSize: '0.9rem',
                            border: '2px solid #0B0B0B',
                            background: showResult && isRight ? '#C8F169'
                              : showResult && selected && !isRight ? '#FFD6D6'
                              : selected ? '#CCFF00' : '#FFF'
                          }}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {quizChecked && (
                    <p style={{ fontSize: '0.85rem', color: '#444', marginTop: '8px', lineHeight: 1.5 }}>
                      {answers[qi] === q.answerIndex ? '✓ ' : '✗ '}{q.explanation}
                    </p>
                  )}
                </div>
              ))}
              {quizChecked && (
                <p style={{ fontWeight: 900 }}>
                  Score: {quizScore}/{quiz.length}
                  {quizScore === quiz.length ? ' — perfect!' : ' — review the explanations above, then continue.'}
                </p>
              )}
              <div className="cs-lesson-cta">
                <button
                  className="cs-node-action-btn"
                  disabled={!allAnswered}
                  style={{ opacity: allAnswered ? 1 : 0.5 }}
                  onClick={() => setQuizChecked(true)}
                >
                  Check answers
                </button>
                <button
                  className="cs-node-action-btn"
                  disabled={!quizChecked}
                  style={{ opacity: quizChecked ? 1 : 0.5 }}
                  title={quizChecked ? undefined : 'Check your answers first'}
                  onClick={nextStep}
                >
                  {hasSandbox ? 'Practice in sandbox →' : 'Finish lesson →'}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeStep === 'PRACTICE' && hasSandbox && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '8px 24px', background: '#FAF7EE', borderBottom: '1.5px solid #0B0B0B', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 900, fontSize: '0.85rem' }}>
                PRACTICE — edit the code, run it, break it, fix it.
              </span>
              <button className="cs-node-action-btn" onClick={nextStep}>Finish lesson →</button>
            </div>
            <div style={{ flex: 1 }}>
              <CodeSandbox key={nodeId} initialCode={lesson.sandbox_starter_code} />
            </div>
          </div>
        )}

        {activeStep === 'COMPLETE' && (
          <div className="cs-stage-split-left" style={{ maxWidth: '880px', margin: '0 auto' }}>
            <div className="cs-lesson-article" style={{ textAlign: 'center', padding: '48px 36px' }}>
              <div style={{ fontSize: '4rem', marginBottom: '10px' }}>{completed ? '🏆' : '🎯'}</div>
              <span className="cs-quest-tag">{completed ? 'LESSON COMPLETE' : 'ALMOST THERE'}</span>
              <h1 style={{ margin: '10px 0' }}>{lesson.title || node?.title}</h1>
              <p style={{ maxWidth: '520px', margin: '0 auto 24px auto', color: '#444', lineHeight: 1.55 }}>
                {completed
                  ? (nextLesson
                      ? 'Nice work — this lesson is marked complete on your roadmap. The next lesson in this course is ready when you are.'
                      : 'Nice work — this lesson is marked complete, and it was the last one in this course. Pick another building on the city map.')
                  : 'Mark this lesson complete to track it on your roadmap, then head back and pick the next node.'}
              </p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                {!completed && (
                  <button className="cs-node-action-btn" style={{ fontSize: '0.95rem', padding: '10px 24px' }} onClick={handleComplete}>
                    ✓ Mark complete (+100 XP)
                  </button>
                )}
                {completed && nextLesson && onSelectNode && (
                  <button
                    className="cs-node-action-btn"
                    style={{ fontSize: '0.95rem', padding: '10px 24px' }}
                    onClick={() => onSelectNode(nextLesson.node, { subject: nextLesson.subject })}
                  >
                    Next lesson: {nextLesson.node.title} →
                  </button>
                )}
                <button className="cs-node-action-btn" style={{ fontSize: '0.95rem', padding: '10px 24px' }} onClick={onBackToRoadmap}>
                  Return to roadmap →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
