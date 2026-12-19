import React, { useState, useEffect } from 'react';
import { API_URL } from '../../../config/api.js';
import { getLocalRoadmap, getCompletedNodeIds } from '../data/localCatalog.js';

const API_BASE = API_URL;

/**
 * Building Interior & Campus Roadmap View.
 *
 * Merges the server roadmap (when the API has one) with the local content
 * catalog: local nodes carry the actual lessons, server nodes contribute
 * completion status. Buildings with no lessons yet get an honest
 * "coming soon" interior instead of an error screen or a blank grid.
 */
export default function BuildingInteriorView({ building, onSelectNode, onBackToCity }) {
  const [roadmap, setRoadmap] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadRoadmap() {
      setLoading(true);
      const identifier = building?.subject_slug || building?.slug || building?.id;
      const local = getLocalRoadmap(identifier) || getLocalRoadmap(building?.id);
      let server = null;
      try {
        const res = await fetch(`${API_BASE}/api/v1/costudy/subjects/${identifier}/roadmap`);
        const data = await res.json().catch(() => null);
        if (data?.success && data.subject) server = data;
      } catch {
        // Offline / API down: local catalog still renders the building.
      }
      if (cancelled) return;

      const completedLocal = getCompletedNodeIds();
      let merged = null;
      if (local || server) {
        const base = local || server;
        const serverStatus = new Map((server?.nodes || []).map((n) => [n.id, n.status]));
        const nodesById = new Map();
        // Local nodes first (they carry lessons), then any server-only nodes.
        for (const node of [...(local?.nodes || []), ...(server?.nodes || [])]) {
          if (!nodesById.has(node.id)) {
            nodesById.set(node.id, {
              ...node,
              has_lesson: node.has_lesson ?? Boolean(local?.nodes?.find((n) => n.id === node.id)?.has_lesson),
              status:
                completedLocal.has(node.id)
                  || serverStatus.get(node.id) === 'COMPLETED'
                  || serverStatus.get(node.id) === 'MASTERED'
                  ? 'COMPLETED'
                  : node.status || 'NOT_STARTED'
            });
          }
        }
        merged = {
          subject: { ...server?.subject, ...base.subject },
          nodes: [...nodesById.values()].sort((a, b) => (a.node_order || 0) - (b.node_order || 0)),
          quest: server?.quest || null
        };
      }
      setRoadmap(merged);
      setLoading(false);
    }
    if (building) loadRoadmap();
    else setLoading(false);
    return () => { cancelled = true; };
  }, [building]);

  if (loading) {
    return (
      <div className="cs-interior-view" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>Entering {building?.name || 'Building'}…</div>
      </div>
    );
  }

  // Honest empty state: building exists on the map, lessons not written yet.
  if (!roadmap || roadmap.nodes.length === 0) {
    return (
      <div className="cs-interior-view" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: '520px', padding: '24px' }}>
          <div style={{ fontSize: '2.6rem', marginBottom: '8px' }}>🏗️</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 900, marginBottom: '8px' }}>
            {building?.name || 'This building'} — lessons coming soon
          </div>
          <p style={{ color: '#555', lineHeight: 1.55 }}>
            {building?.category ? `${building.category}. ` : ''}
            This building is on the city map, but its lessons haven’t been
            written yet. Buildings with a green “lessons ready” badge on the
            map are open for study today.
          </p>
          <button className="cs-node-action-btn" style={{ marginTop: '12px' }} onClick={onBackToCity}>
            ← Return to City Map
          </button>
        </div>
      </div>
    );
  }

  const { subject, nodes, quest } = roadmap;
  const readyNodes = nodes.filter((n) => n.has_lesson);
  // Count only ready nodes so server-only/stale rows cannot push
  // progress past 100%.
  const completedCount = readyNodes.filter((n) => n.status === 'COMPLETED').length;
  const progressPct = readyNodes.length
    ? Math.min(100, Math.round((completedCount / readyNodes.length) * 100))
    : 0;

  return (
    <div className="cs-interior-view">
      <div className="cs-interior-hero">
        <div className="cs-interior-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <span
              className="cs-district-badge"
              style={{ backgroundColor: subject.district_color || '#CCFF00', color: '#0B0B0B' }}
            >
              {subject.district_name || 'CoStudy'}
            </span>
            {subject.syllabus_code && (
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#666' }}>
                CODE: {subject.syllabus_code}
              </span>
            )}
          </div>

          <h1>{subject.name}</h1>
          <p style={{ maxWidth: '640px', fontSize: '0.95rem', color: '#444', lineHeight: 1.4, margin: 0 }}>
            {subject.description}
          </p>

          <div className="cs-interior-meta">
            <span className="cs-stat-chip">📍 {readyNodes.length} lesson{readyNodes.length === 1 ? '' : 's'} ready</span>
            <span className="cs-stat-chip">⚡ {readyNodes.length * 100} XP available</span>
            <span className="cs-stat-chip">✓ {completedCount}/{readyNodes.length} completed</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0} aria-valuemax={100}
            aria-label="Course progress"
            style={{ height: '10px', maxWidth: '420px', background: '#E8E2D2', border: '2px solid #0B0B0B', borderRadius: '5px', overflow: 'hidden', marginTop: '10px' }}
          >
            <div style={{ height: '100%', width: `${progressPct}%`, background: '#7CB518' }} />
          </div>
        </div>

        {quest && (
          <div className="cs-interior-quest-box">
            <span className="cs-quest-tag">ACTIVE DISTRICT QUEST</span>
            <div className="cs-quest-title">{quest.title}</div>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#FF3366', marginBottom: '6px' }}>
              ROLE: {quest.theme_name}
            </div>
            <div className="cs-quest-brief">{quest.brief}</div>
            <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 900 }}>REWARD: +{quest.reward_xp} XP</span>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, background: '#0B0B0B', color: '#CCFF00', padding: '2px 6px', borderRadius: '4px' }}>
                🏅 {quest.badge_title}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="cs-roadmap-container">
        <div className="cs-roadmap-header">
          <span>🌳</span>
          <span>Learning Path</span>
          <span style={{ fontSize: '0.8rem', color: '#666', fontWeight: 700, marginLeft: 'auto' }}>
            Work top to bottom — each lesson builds on the last
          </span>
        </div>

        <div className="cs-nodes-grid">
          {nodes.map((node) => {
            const isCompleted = node.status === 'COMPLETED';
            const isReady = Boolean(node.has_lesson);
            return (
              <div
                key={node.id}
                className={`cs-node-card ${isCompleted ? 'completed' : ''}`}
                style={isReady ? undefined : { opacity: 0.65, cursor: 'default' }}
                onClick={isReady ? () => onSelectNode(node, roadmap) : undefined}
                title={isReady ? node.title : 'Lesson coming soon'}
              >
                <div>
                  <div className="cs-node-top">
                    <span className="cs-node-num-badge">{String(node.node_order || '').padStart(2, '0')}</span>
                    <span
                      style={{
                        fontSize: '0.7rem', fontWeight: 900,
                        background: isCompleted ? '#C8F169' : isReady ? '#CCFF00' : '#ECE7DA',
                        border: '1px solid #0B0B0B', padding: '2px 8px',
                        borderRadius: '4px', textTransform: 'uppercase'
                      }}
                    >
                      {isCompleted ? '✓ Completed' : isReady ? 'Lesson ready' : 'Coming soon'}
                    </span>
                  </div>
                  <h3 className="cs-node-title" style={{ marginTop: '10px' }}>{node.title}</h3>
                  <p className="cs-node-desc">{node.description}</p>
                </div>

                <div className="cs-node-footer">
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#666' }}>
                    {node.estimated_minutes ? `⏱️ ~${node.estimated_minutes} mins` : node.location_type || ''}
                  </span>
                  {isReady && (
                    <button
                      className="cs-node-action-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectNode(node, roadmap);
                      }}
                    >
                      {isCompleted ? 'REVIEW' : 'START LESSON →'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
