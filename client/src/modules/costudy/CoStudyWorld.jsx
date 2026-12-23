import React, { useState } from 'react';
import { useAuth } from '../../core/AuthContext.jsx';
import { API_URL } from '../../config/api.js';
import './CoStudyLayout.css';
import LearningCityMap from './components/LearningCityMap';
import CourseTree from './components/CourseTree';
import StickmanStory from './components/StickmanStory';
import BuildingInteriorView from './components/BuildingInteriorView';
import LessonStage from './components/LessonStage';
import SemesterCampusModal from './components/SemesterCampusModal';
import MergedCameraView from './MergedCameraView';
import CogetherAvatarRenderer from '../auth/CogetherAvatarRenderer.jsx';
import { searchCatalog, totalLocalLessons, syncLocalProgressToServer, getCompletedNodeIds, knownNodeIds, mergeCompletedNodeIds } from './data/localCatalog.js';
import { loadStudyMode, saveStudyMode, newRoomCode, connectSharedStudy } from './data/sharedStudy.js';

/**
 * CoStudy World — 2D Learning City & Gamified CSE Knowledge World
 * Master container managing HUD, View States, and Learning Loops.
 */
export default function CoStudyWorld({ onBackToHome, onSelectService, onOpenProfile, onOpenAuth } = {}) {
  const { user, profile, accessToken, guestRemainingSeconds } = useAuth();
  const fullName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
  const displayName =
    profile?.displayName ||
    profile?.display_name ||
    fullName ||
    profile?.username ||
    user?.name ||
    (user && !user.isGuest ? 'Member' : 'Guest');
  // Current view state: 'CITY_MAP', 'BUILDING_INTERIOR', 'LESSON_STAGE', 'STUDY_ROOM'
  const [currentView, setCurrentView] = useState('TREE');

  // Selected building & node
  const [selectedBuilding, setSelectedBuilding] = useState({
    id: 'bld_html',
    slug: 'html-building',
    name: 'HTML Building',
    district_id: 'dist_web'
  });
  const [selectedNode, setSelectedNode] = useState(null);
  const [subjectContext, setSubjectContext] = useState(null);

  // Search & Modals
  const [searchQuery, setSearchQuery] = useState('');
  const [showCampusModal, setShowCampusModal] = useState(false);

  // Gamification Player Stats (hydrated from /api/v1/costudy/progress when authenticated)
  const [playerStats, setPlayerStats] = useState(() => {
    // Guest/device-local completions count toward XP too; previously the
    // HUD reset to 0 XP on every reload despite saved local progress.
    // Signed-in server stats replace this when they arrive.
    const known = knownNodeIds();
    const localDone = [...getCompletedNodeIds()].filter((id) => known.has(id)).length;
    const xp = localDone * 100;
    return {
    level: 1 + Math.floor(xp / 200),
    xp,
    streakDays: 0,
    activeMission: `${totalLocalLessons()} lessons open across the city`
    };
  });

  // Solo / Together — together shares progress with a partner both ways.
  const [studyMode, setStudyMode] = useState(() => loadStudyMode());
  const [shared, setShared] = useState({ connected: false, partner: null, feed: [] });
  const [joinCode, setJoinCode] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const sharedRef = React.useRef(null);
  const applySharedCompletion = React.useCallback((nodeId, from, title) => {
    const before = getCompletedNodeIds();
    if (before.has(nodeId)) return;
    mergeCompletedNodeIds([nodeId]);
    if (countedNodesRef.current && !countedNodesRef.current.has(nodeId)) {
      countedNodesRef.current.add(nodeId);
      setPlayerStats((prev) => { const xp = prev.xp + 100; return { ...prev, xp, level: 1 + Math.floor(xp / 200) }; });
    }
    setShared((prev) => ({ ...prev, feed: [`${from} finished ${title || 'a lesson'} — +100 XP for both `, ...prev.feed].slice(0, 4) }));
  }, []);
  React.useEffect(() => {
    saveStudyMode(studyMode.mode, studyMode.room);
    if (studyMode.mode !== 'together' || !studyMode.room) { setShared((p) => ({ ...p, connected: false, partner: null })); return undefined; }
    let dead = false;
    connectSharedStudy({
      room: studyMode.room, username: displayName, getCompleted: getCompletedNodeIds,
      onStatus: (c) => { if (!dead) setShared((p) => ({ ...p, connected: c })); },
      onPartner: (p) => { if (!dead) setShared((prev) => ({ ...prev, partner: p.online ? (p.name || prev.partner || 'Partner') : null })); },
      onProgress: (p) => applySharedCompletion(p.nodeId, p.from || 'Partner', p.title),
      onState: (p) => { (p.completedNodeIds || []).forEach((id) => applySharedCompletion(id, p.from || 'Partner', 'a lesson')); }
    }).then((conn) => { if (dead) conn.disconnect(); else sharedRef.current = conn; });
    return () => { dead = true; sharedRef.current?.disconnect(); sharedRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studyMode.mode, studyMode.room]);

  React.useEffect(() => {
    if (!accessToken || user?.isGuest) return;
    let cancelled = false;
    fetch(`${API_URL}/api/v1/costudy/progress`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      credentials: 'include'
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.success) {
          // Two-way merge: server completions sync down (cross-device)
          // and guest/device-local completions push up to the account,
          // so signing in never loses progress made as a guest.
          syncLocalProgressToServer({
            fetchFn: (...args) => fetch(...args),
            apiBase: API_URL,
            accessToken,
            serverNodeIds: data.completedNodeIds
          }).catch(() => {});
        }
        if (!cancelled && data?.success && data?.progress) {
          setPlayerStats((prev) => ({
            ...prev,
            xp: Number(data.progress.xp) || 0,
            streakDays: Number(data.progress.streakDays || data.progress.streak_days) || 0,
            level: Number(data.progress.level) || 1
          }));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [accessToken, user?.isGuest]);

  // Navigate to Building Interior
  const handleSelectBuilding = (building) => {
    setSelectedBuilding(building);
    setCurrentView('BUILDING_INTERIOR');
  };

  // Navigate to Lesson Stage
  const handleSelectNode = (node, roadmapData) => {
    setSelectedNode(node);
    setSubjectContext(roadmapData?.subject || null);
    setCurrentView('LESSON_STAGE');
  };

  // Node completed handler: +100 XP once per node per session (the
  // initial XP already counts previously completed local nodes).
  const countedNodesRef = React.useRef(null);
  if (countedNodesRef.current === null) {
    countedNodesRef.current = new Set(getCompletedNodeIds());
  }
  const handleNodeComplete = (nodeId) => {
    if (countedNodesRef.current.has(nodeId)) return;
    countedNodesRef.current.add(nodeId);
    setPlayerStats((prev) => {
      const xp = prev.xp + 100;
      return { ...prev, xp, level: 1 + Math.floor(xp / 200) };
    });
    if (studyMode.mode === 'together') {
      sharedRef.current?.emitProgress(nodeId, selectedNode?.title);
      setShared((prev) => ({ ...prev, feed: [`You finished ${selectedNode?.title || 'a lesson'} — partner gets it too `, ...prev.feed].slice(0, 4) }));
    }
  };

  // Selection from University Semester Modal. The curriculum API returns
  // building_id but no building_slug — fall back to the id (the roadmap
  // endpoint and local catalog both resolve ids), never to a hardcoded
  // building, which used to send every subject to the HTML Building.
  const handleSelectSubjectFromCampus = (subject) => {
    setSelectedBuilding({
      id: subject.building_id,
      slug: subject.building_slug || subject.building_id,
      subject_slug: subject.subject_slug || subject.slug,
      name: subject.building_name || subject.name,
      district_id: subject.district_id || null
    });
    setCurrentView('BUILDING_INTERIOR');
  };

  // Search results (courses + lessons) from the local catalog.
  const searchResults = searchQuery.trim() ? searchCatalog(searchQuery) : [];
  const handleSearchResult = (result) => {
    setSearchQuery('');
    setSelectedBuilding(result.building);
    if (result.type === 'lesson' && result.node) {
      setSelectedNode(result.node);
      setSubjectContext(result.subject || null);
      setCurrentView('LESSON_STAGE');
    } else {
      setCurrentView('BUILDING_INTERIOR');
    }
  };

  return (
    <div className="costudy-root">
      {/* ────────────────── TOP HUD ────────────────── */}
      <header className="cs-hud">
        {/* Brand & Badge */}
        <div className="cs-hud-brand">
          <div
            className="cs-brand-badge"
            onClick={() => setCurrentView('TREE')}
            title="Return to the Tree"
          >
            <span aria-hidden="true">○</span>
            <span>CO-STUDY TREE</span>
          </div>
          <span className="cs-brand-tag">CSE CITY</span>
        </div>

        {/* Center: Mission Pill & City Search */}
        <div className="cs-hud-center">
          <div className="cs-mission-pill" title="Current Active Objective">
            <span className="cs-mission-dot" />
            <span style={{ color: '#888' }}>MISSION:</span>
            <span>{playerStats.activeMission}</span>
          </div>

          <div className="cs-search-input-wrap" style={{ position: 'relative' }}>
            <span className="cs-search-icon"></span>
            <input
              type="text"
              className="cs-search-input"
              placeholder="Search courses or lessons — try “flexbox”, “python”, “join”…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length) handleSearchResult(searchResults[0]);
                if (e.key === 'Escape') setSearchQuery('');
              }}
            />
            {searchQuery.trim() && (
              <div
                style={{
                  position: 'absolute', top: 'calc(100% + 8px)', left: 0, right: 0, zIndex: 50,
                  background: '#FFFDF4', border: '2px solid #0B0B0B', borderRadius: '10px',
                  boxShadow: '4px 4px 0 #0B0B0B', overflow: 'hidden', minWidth: 'min(300px, 88vw)'
                }}
              >
                {searchResults.length === 0 ? (
                  <div style={{ padding: '12px 14px', fontSize: '0.82rem', fontWeight: 700, color: '#666' }}>
                    No course or lesson matches “{searchQuery.trim()}” yet.
                  </div>
                ) : (
                  searchResults.map((result, i) => (
                    <button
                      key={`${result.type}-${result.title}-${i}`}
                      onClick={() => handleSearchResult(result)}
                      style={{
                        display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
                        padding: '10px 14px', background: 'transparent', border: 'none',
                        borderTop: i ? '1px solid #E8E2D2' : 'none'
                      }}
                    >
                      <span style={{ fontWeight: 900, fontSize: '0.86rem', color: '#0B0B0B' }}>
                        {result.type === 'lesson' ? ' ' : ' '}{result.title}
                      </span>
                      <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#777' }}>
                        {result.subtitle}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Actions & Player Stats */}
        <div className="cs-hud-actions">
          <div className="cs-stat-chip" title="Continuous Study Streak">
            <span aria-hidden="true">○</span>
            <span>{playerStats.streakDays}D STREAK</span>
          </div>

          <div className="cs-stat-chip" title="Knowledge XP">
            <span aria-hidden="true">○</span>
            <span>{playerStats.xp} XP</span>
          </div>

          <button
            className="cs-btn-academic"
            onClick={() => setShowCampusModal(true)}
            title="Open B.Tech CSE University Curriculum"
          >
            <span aria-hidden="true">○</span>
            <span>B.Tech CSE Campus</span>
          </button>

          <button
            className="cs-btn-studyroom"
            onClick={() => setCurrentView(currentView === 'STUDY_ROOM' ? 'TREE' : 'STUDY_ROOM')}
            title="Launch Duo Camera Co-Working Study Desk"
          >
            <span aria-hidden="true">○</span>
            <span>{currentView === 'STUDY_ROOM' ? 'Exit Room' : 'Duo Study Room'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (user && !user.isGuest) {
                if (onOpenProfile) onOpenProfile();
              } else if (onOpenAuth) {
                onOpenAuth('signup');
              }
            }}
            title={user && !user.isGuest ? 'Open Profile, Avatar & Account Deletion' : 'Guest Preview — Sign Up Free'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '5px 12px 5px 6px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.18)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 700
            }}
          >
            <div style={{ width: '26px', height: '26px', borderRadius: '50%', overflow: 'hidden', background: '#1e293b', flexShrink: 0 }}>
              <CogetherAvatarRenderer config={profile?.avatarConfig || profile?.avatar_config} size={26} animated={false} />
            </div>
            <span>
              {user && !user.isGuest
                ? `${displayName}${profile?.username ? ` (@${profile.username})` : ''}`
                : `Guest${guestRemainingSeconds != null ? ` ${Math.floor(guestRemainingSeconds / 60)}:${String(guestRemainingSeconds % 60).padStart(2, '0')}` : ''}`}
            </span>
          </button>
        </div>
      </header>

      {/* ────────────────── BODY AREA ────────────────── */}
      <main className="cs-body-area">
        {/* Breadcrumb Navigation Bar */}
        <div className="cs-subnav-bar">
          <div className="cs-breadcrumb">
            <span
              className="cs-crumb-link"
              onClick={() => setCurrentView('TREE')}
            >
               Doors & Tree
            </span>

            {currentView !== 'CITY_MAP' && selectedBuilding && (
              <>
                <span className="cs-crumb-separator">/</span>
                <span
                  className={currentView === 'BUILDING_INTERIOR' ? 'cs-crumb-active' : 'cs-crumb-link'}
                  onClick={() => setCurrentView('BUILDING_INTERIOR')}
                >
                  {selectedBuilding.name}
                </span>
              </>
            )}

            {currentView === 'LESSON_STAGE' && selectedNode && (
              <>
                <span className="cs-crumb-separator">/</span>
                <span className="cs-crumb-active">
                  Lesson {selectedNode.node_order}: {selectedNode.title}
                </span>
              </>
            )}

            {currentView === 'STUDY_ROOM' && (
              <>
                <span className="cs-crumb-separator">/</span>
                <span className="cs-crumb-active">Shared Virtual Study Desk</span>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#777' }}>
              {selectedBuilding?.name ? selectedBuilding.name.toUpperCase() : 'LEARNING CITY'}
            </span>
          </div>
        </div>

        <div className="cs-mode-bar" role="group" aria-label="Study mode">
          <div className="cs-mode-toggle">
            <button type="button" className={studyMode.mode === 'solo' ? 'on' : ''} onClick={() => setStudyMode((m) => ({ ...m, mode: 'solo' }))}> Solo</button>
            <button type="button" className={studyMode.mode === 'together' ? 'on' : ''}
              onClick={() => setStudyMode((m) => ({ mode: 'together', room: m.room || newRoomCode() }))}> Together</button>
          </div>
          {studyMode.mode === 'together' ? (
            <div className="cs-shared-box">
              <span className={`cs-shared-dot${shared.connected ? ' live' : ''}`} />
              <b>{shared.partner ? `${shared.partner} is studying with you` : shared.connected ? 'Waiting for partner…' : 'Connecting…'}</b>
              <span className="cs-shared-room">room {studyMode.room}</span>
              <button type="button" onClick={() => {
                navigator.clipboard?.writeText(`${window.location.origin}/costudy?studyRoom=${studyMode.room}`);
                setCopiedInvite(true); setTimeout(() => setCopiedInvite(false), 2000);
              }}>{copiedInvite ? '✓ copied' : ' invite link'}</button>
              <form onSubmit={(e) => { e.preventDefault(); const c = joinCode.trim().toLowerCase(); if (/^[a-z0-9-]{4,32}$/.test(c)) { setStudyMode({ mode: 'together', room: c }); setJoinCode(''); } }}>
                <input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="join code" aria-label="Join room code" />
                <button type="submit">Join</button>
              </form>
              <button type="button" onClick={() => setCurrentView('STUDY_ROOM')}> camera</button>
            </div>
          ) : (
            <span className="cs-mode-note">your progress, your pace — switch to Together and every lesson counts for both</span>
          )}
          {shared.feed.length > 0 && <div className="cs-shared-feed">{shared.feed.map((f, i) => <span key={i}>{f}</span>)}</div>}
        </div>

        {/* 0. Doors -> huge sketchy tree (home) */}
        {currentView === 'TREE' && (
          <StickmanStory
            onSelectBuilding={handleSelectBuilding}
            onOpenCity={() => setCurrentView('CITY_MAP')}
            onOpenRoom={() => setCurrentView('STUDY_ROOM')}
          />
        )}

        {/* 1. 2D City Map View */}
        {currentView === 'CITY_MAP' && (
          <div className="cs-city-layout" style={{ display: 'flex', flex: 1, minHeight: 0, width: '100%' }}>
            <div className="cs-city-map-wrap" style={{ flex: 1, minWidth: 0, display: 'flex' }}>
              <LearningCityMap
                searchQuery={searchQuery}
                onSelectBuilding={handleSelectBuilding}
              />
            </div>
            <CourseTree
              searchQuery={searchQuery}
              onSelectBuilding={handleSelectBuilding}
              onSelectLesson={handleSearchResult}
            />
          </div>
        )}

        {/* 2. Building Interior Campus Roadmap */}
        {currentView === 'BUILDING_INTERIOR' && (
          <BuildingInteriorView
            building={selectedBuilding}
            onSelectNode={handleSelectNode}
            onBackToCity={() => setCurrentView('TREE')}
          />
        )}

        {/* 3. 10-Step Lesson Stage */}
        {currentView === 'LESSON_STAGE' && (
          <LessonStage
            key={selectedNode?.id || 'node_html_01'}
            nodeId={selectedNode?.id || 'node_html_01'}
            subject={subjectContext}
            onNodeComplete={handleNodeComplete}
            onSelectNode={handleSelectNode}
            onBackToRoadmap={() => setCurrentView('BUILDING_INTERIOR')}
          />
        )}

        {/* 4. Duo Camera Study Room */}
        {currentView === 'STUDY_ROOM' && (
          <div style={{ flex: 1, width: '100%', height: '100%', overflow: 'hidden' }}>
            <MergedCameraView
              roomId={selectedBuilding?.slug ? `study-${selectedBuilding.slug}` : 'study-room-live'}
              username={displayName}
              onLeave={() => setCurrentView('TREE')}
            />
          </div>
        )}
      </main>

      <nav className="cs-mobile-nav" aria-label="CoStudy">
        <button type="button" className={currentView === 'TREE' ? 'on' : ''} onClick={() => setCurrentView('TREE')}><span aria-hidden="true">○</span>Tree</button>
        <button type="button" className={currentView === 'CITY_MAP' ? 'on' : ''} onClick={() => setCurrentView('CITY_MAP')}><span aria-hidden="true">○</span>City</button>
        <button type="button" onClick={() => setShowCampusModal(true)}><span aria-hidden="true">○</span>Campus</button>
        <button type="button" className={currentView === 'STUDY_ROOM' ? 'on' : ''} onClick={() => setCurrentView('STUDY_ROOM')}><span aria-hidden="true">○</span>Friend</button>
      </nav>

      {/* University Campus Modal (B.Tech CSE 1-8 Semesters) */}
      {showCampusModal && (
        <SemesterCampusModal
          onClose={() => setShowCampusModal(false)}
          onSelectSubject={handleSelectSubjectFromCampus}
        />
      )}
    </div>
  );
}
