import React, { useState, useEffect, useRef } from 'react';
import { API_URL } from '../../../config/api.js';
import { LOCAL_DISTRICTS, LOCAL_BUILDINGS, buildingLessonCount, getLocalCourse, getCompletedNodeIds, searchCatalog, searchTokens, normalizeSearchText } from '../data/localCatalog.js';

const API_BASE = API_URL;

function getIconEmoji(iconStr, defaultEmoji = '🏛️') {
  if (!iconStr) return defaultEmoji;
  const map = {
    Terminal: '💻',
    Zap: '⚡',
    Shield: '🛡️',
    Globe: '🌐',
    Code2: '🧑‍💻',
    Database: '🗄️',
    Radio: '📡',
    Cpu: '🧠',
    Layers: '🥞',
    Server: '🖥️',
    Boxes: '📦',
    FileCode: '📄',
    FileCode2: '📄',
    Palette: '🎨',
    Settings: '⚙️',
    Sigma: '📐',
    BarChart: '📊',
    Wifi: '📶',
    Binary: '🔢',
    GitBranch: '🌿',
    Lock: '🔒',
    Award: '🏆',
    FolderTree: '🌳',
    FormInput: '📝',
    Video: '🎥',
    Eye: '👁️'
  };
  if (map[iconStr]) return map[iconStr];
  // Unknown icon names from the API are identifiers, not emoji: showing
  // the raw string ("FolderTree") as a giant glyph breaks the card.
  return [...String(iconStr)].length <= 2 ? iconStr : defaultEmoji;
}

/**
 * 2D Interactive Learning City Map
 * Renders 15 Knowledge Districts, Road Networks, Buildings, and Ambient Life.
 */
export default function LearningCityMap({ onSelectBuilding, searchQuery = '' }) {
  const [districts, setDistricts] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pan & Zoom camera state - centered on Web & Programming districts
  const [camera, setCamera] = useState({ x: -750, y: 0, zoom: 0.82 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, camX: 0, camY: 0 });
  const dragDistanceRef = useRef(0);
  const viewportRef = useRef(null);

  useEffect(() => {
    async function loadCity() {
      // Local catalog is the floor: the city renders even if the API is
      // down or the DB is unseeded. Server data, when present, replaces it
      // (district grid positions are assigned client-side either way —
      // the API returns position_x/position_y, not map-canvas coords).
      const withGrid = (list) =>
        list.map((d, idx) => ({
          ...d,
          grid_x: d.grid_x ?? 100 + (idx % 4) * 580,
          grid_y: d.grid_y ?? 100 + Math.floor(idx / 4) * 520
        }));
      try {
        setLoading(true);
        const [distRes, bldRes] = await Promise.all([
          fetch(`${API_BASE}/api/v1/costudy/districts`).then((r) => r.json()),
          fetch(`${API_BASE}/api/v1/costudy/buildings`).then((r) => r.json())
        ]);
        const apiDistricts = distRes.success ? distRes.districts || [] : [];
        const apiBuildings = bldRes.success ? bldRes.buildings || [] : [];
        // Local catalog is the floor: server rows overlay by id, so a
        // partially seeded API cannot make districts/buildings vanish.
        const overlay = (local, api) => {
          const byId = new Map(local.map((row) => [row.id, row]));
          for (const row of api) byId.set(row.id, { ...byId.get(row.id), ...row });
          return [...byId.values()];
        };
        setDistricts(withGrid(overlay(LOCAL_DISTRICTS, apiDistricts)));
        setBuildings(overlay(LOCAL_BUILDINGS, apiBuildings));
        if (!apiDistricts.length && !apiBuildings.length) {
          setError('Live city data unavailable — showing the built-in catalog.');
        }
      } catch (err) {
        console.error('Failed to load learning city map data:', err);
        setDistricts(withGrid(LOCAL_DISTRICTS));
        setBuildings(LOCAL_BUILDINGS);
        setError('Live city data unavailable — showing the built-in catalog.');
      } finally {
        setLoading(false);
      }
    }
    loadCity();
  }, []);

  // Pan handlers (Pointer Events: mouse + touch + pen; previously
  // mouse-only, so the map could not be panned on phones at all).
  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    setIsDragging(true);
    dragDistanceRef.current = 0;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      camX: camera.x,
      camY: camera.y
    };
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    dragDistanceRef.current = Math.max(dragDistanceRef.current, Math.hypot(dx, dy));
    setCamera((prev) => ({
      ...prev,
      x: dragStartRef.current.camX + dx,
      y: dragStartRef.current.camY + dy
    }));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  // Zoom handlers
  const handleZoom = (delta) => {
    setCamera((prev) => {
      const nextZoom = Math.min(Math.max(prev.zoom + delta, 0.45), 1.5);
      return { ...prev, zoom: nextZoom };
    });
  };

  const resetCamera = () => {
    setCamera({ x: -750, y: 0, zoom: 0.82 }); // same framing as first load
  };

  // Jump camera directly to a district
  const jumpToDistrict = (district) => {
    const gx = district.grid_x ?? 100;
    const gy = district.grid_y ?? 100;
    setCamera({ x: -gx * 0.9 + 400, y: -gy * 0.9 + 250, zoom: 1.0 });
  };

  // Filter buildings if user typed search query: tokenised, and a
  // building whose *lessons* match (e.g. "css grid", "typescript union")
  // stays on the map instead of the whole city emptying out.
  const q = searchQuery.trim().toLowerCase();
  const tokens = searchTokens(searchQuery);
  const lessonMatchBuildingIds = tokens.length
    ? new Set(searchCatalog(searchQuery, 100).map((r) => r.building?.id))
    : null;
  const filteredBuildings = buildings.filter((b) => {
    if (!tokens.length) return true;
    if (lessonMatchBuildingIds.has(b.id)) return true;
    const haystack = normalizeSearchText(
      [b.name, b.slug, b.category, b.district_name].filter(Boolean).join(' '));
    return tokens.every((t) => haystack.includes(t));
  });
  const completedIds = getCompletedNodeIds();

  return (
    <div
      className="cs-map-viewport"
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* 2D Infinite City World Canvas */}
      <div
        className="cs-city-world-canvas"
        style={{
          transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`
        }}
      >
        {/* Road Grid Lines */}
        <div className="cs-road-network">
          <div className="cs-road-h" style={{ top: '680px' }}>
            {Array.from({ length: 30 }).map((_, i) => (
              <div key={i} className="cs-road-dash-h" />
            ))}
          </div>
          <div className="cs-road-h" style={{ top: '1350px' }}>
            {Array.from({ length: 30 }).map((_, i) => (
              <div key={i} className="cs-road-dash-h" />
            ))}
          </div>
          <div className="cs-road-v" style={{ left: '950px' }}>
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="cs-road-dash-v" />
            ))}
          </div>
          <div className="cs-road-v" style={{ left: '1950px' }}>
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="cs-road-dash-v" />
            ))}
          </div>
        </div>

        {/* 15 Knowledge Districts */}
        {districts.map((dist, idx) => {
          const districtBuildings = filteredBuildings.filter(
            (b) => b.district_id === dist.id
          );

          return (
            <div
              key={dist.id}
              className="cs-district-zone"
              style={{
                left: `${dist.grid_x ?? 100 + (idx % 4) * 580}px`,
                top: `${dist.grid_y ?? 100 + Math.floor(idx / 4) * 520}px`,
                width: '480px',
                minHeight: '380px',
                borderTopColor: dist.theme_color || '#CCFF00',
                borderTopWidth: '8px'
              }}
            >
              <div className="cs-district-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '1.4rem' }}>{getIconEmoji(dist.icon, '🏛️')}</span>
                  <div>
                    <div className="cs-district-name">{dist.name}</div>
                    <div style={{ fontSize: '0.72rem', color: '#666' }}>
                      {dist.description}
                    </div>
                  </div>
                </div>
                <span
                  className="cs-district-badge"
                  style={{
                    backgroundColor: dist.theme_color || '#CCFF00',
                    color: '#0B0B0B'
                  }}
                >
                  DISTRICT {String(idx + 1).padStart(2, '0')}
                </span>
              </div>

              {/* District Buildings Grid */}
              <div className="cs-district-buildings-grid">
                {districtBuildings.map((bld) => {
                  const lessonCount = buildingLessonCount(bld);
                  const isOpen = lessonCount > 0;
                  const course = isOpen ? getLocalCourse(bld.slug || bld.id) : null;
                  const doneCount = course
                    ? course.nodes.filter((n) => completedIds.has(n.id)).length
                    : 0;
                  const pct = lessonCount ? Math.round((doneCount / lessonCount) * 100) : 0;

                  return (
                    <div
                      key={bld.id}
                      className={`cs-building-card ${isOpen ? 'active-target' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        // A pan that ends on a building is not a tap.
                        if (dragDistanceRef.current > 6) return;
                        onSelectBuilding(bld);
                      }}
                      title={isOpen ? `${bld.name} — ${lessonCount} lessons ready` : `${bld.name} — lessons coming soon`}
                    >
                      <div className="cs-bld-top">
                        <span className="cs-bld-icon">{getIconEmoji(bld.icon, '🏢')}</span>
                        <span
                          className="cs-bld-status-badge"
                          style={{ background: isOpen ? '#CCFF00' : '#E8E2D2' }}
                        >
                          {isOpen ? `${lessonCount} LESSON${lessonCount === 1 ? '' : 'S'} READY` : 'COMING SOON'}
                        </span>
                      </div>
                      <div>
                        <div className="cs-bld-title">{bld.name}</div>
                        <div className="cs-bld-meta">
                          <span>{bld.category || 'Course'}</span>
                          <span>{isOpen ? `${doneCount}/${lessonCount} done` : 'Not open yet'}</span>
                        </div>
                      </div>
                      <div className="cs-bld-bar-track">
                        <div className="cs-bld-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {(loading || error || (q && filteredBuildings.length === 0)) && (
        <div
          style={{
            position: 'absolute', top: '14px', left: '50%', transform: 'translateX(-50%)',
            zIndex: 5, background: '#0B0B0B', color: '#FAF7EE', borderRadius: '999px',
            padding: '7px 16px', fontSize: '0.78rem', fontWeight: 800, pointerEvents: 'none',
            maxWidth: '92%', textAlign: 'center'
          }}
        >
          {loading
            ? 'Loading the learning city…'
            : q && filteredBuildings.length === 0
              ? `No buildings match “${searchQuery.trim()}” — try a lesson name in the search results above.`
              : error}
        </div>
      )}

      {/* Quick Jump District Dock */}
      <div className="cs-district-dock">
        <span style={{ fontSize: '0.75rem', fontWeight: 900, marginRight: '4px' }}>
          CITY DISTRICTS:
        </span>
        {districts.map((d) => (
          <button
            key={d.id}
            className="cs-dock-pill"
            onClick={() => jumpToDistrict(d)}
          >
            {getIconEmoji(d.icon, '🏛️')} {d.name.replace(' District', '')}
          </button>
        ))}
      </div>

      {/* Floating Map Pan/Zoom Controls */}
      <div className="cs-map-controls">
        <button
          className="cs-map-btn"
          onClick={() => handleZoom(0.15)}
          title="Zoom In"
        >
          +
        </button>
        <button
          className="cs-map-btn"
          onClick={() => handleZoom(-0.15)}
          title="Zoom Out"
        >
          −
        </button>
        <button
          className="cs-map-btn"
          onClick={resetCamera}
          title="Reset View"
          style={{ fontSize: '0.8rem' }}
        >
          RESET
        </button>
      </div>
    </div>
  );
}
