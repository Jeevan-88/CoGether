import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './core/AuthContext.jsx';
import Navbar from './components/common/Navbar.jsx';
import LandingPage from './modules/landing/LandingPage.jsx';
import ErrorBoundary from './core/errorTracker.jsx';
import analytics from './core/analytics.js';

import { SocialProvider, useSocial } from './core/SocialContext.jsx';
import IncomingGameInviteBanner from './modules/social/IncomingGameInviteBanner.jsx';
import InstallPrompt from './components/common/InstallPrompt.jsx';
import {
  parseCurrentRoute,
  pushRoute,
  replaceRoute,
  navigateBackSafe,
  subscribeToRoute,
  pushUrl,
  replaceUrl,
  goBackOr,
  pushOverlay,
  closeOverlay,
  canGoBackInternal
} from './core/navigationHistory.js';

// Route/modal-level code splitting: division hubs (three.js, MediaPipe,
// catalogs), rooms, auth/profile/pricing modals and standalone pages load
// on demand instead of in the initial bundle. Landing + Navbar stay eager
// so the home page paints immediately. WatchPartyRoom/SignupPage/LoginPage
// were imported but never rendered here and are no longer pulled in.
const VideoRoom = lazy(() => import('./modules/videoroom/VideoRoom.jsx'));
const CoWatchCinemaHub = lazy(() => import('./modules/cowatch/CoWatchCinemaHub.jsx'));
const CoPlayGamesHub = lazy(() => import('./modules/coplay/CoPlayGamesHub.jsx'));
const CoShopHub = lazy(() => import('./modules/coshop/CoShopHub.jsx'));
const CoStudyWorld = lazy(() => import('./modules/costudy/CoStudyWorld.jsx'));
const MergedCameraView = lazy(() => import('./modules/costudy/MergedCameraView.jsx'));
const AuthModal = lazy(() => import('./modules/auth/AuthModal.jsx'));
const ProfileModal = lazy(() => import('./modules/auth/ProfileModal.jsx'));
const OnboardingModal = lazy(() => import('./modules/auth/OnboardingModal.jsx'));
const InviteLandingView = lazy(() => import('./modules/invites/InviteLandingView.jsx'));
const PricingModal = lazy(() => import('./modules/pricing/PricingModal.jsx'));
const FriendsModal = lazy(() => import('./modules/social/FriendsModal.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage.jsx'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage.jsx'));
const TermsPage = lazy(() => import('./pages/TermsPage.jsx'));
const AdminPublisherPage = lazy(() => import('./pages/AdminPublisherPage.jsx'));

const routeFallback = (
  <div
    role="status"
    aria-label="Loading"
    style={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      background: 'var(--bg-page, #ffffff)',
      color: '#64748b',
      fontFamily: 'inherit',
      fontSize: '14px',
      fontWeight: 600,
      letterSpacing: '0.04em'
    }}
  >
    Loading…
  </div>
);

function MainApp() {
  const { user, profile, preferences, isAuthenticated, restoreSession, logout, isGuestExpired } = useAuth();
  const { isSocialModalOpen, setIsSocialModalOpen, unreadSummary } = useSocial();

  const [activeTab, setActiveTab] = useState(() => {
    try {
      const r = parseCurrentRoute();
      return r.tab || 'home';
    } catch (e) {
      return 'home';
    }
  }); // 'home' | 'cinemaHub' | 'gamesHub' | 'coshop' | 'studyHub'
  const [activeRoom, setActiveRoom] = useState(null);
  const [activeInviteToken, setActiveInviteToken] = useState(null);
  const [showAuth, setShowAuth] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname === '/login' || window.location.pathname === '/signup';
    }
    return false;
  });
  const [authModalMode, setAuthModalMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname === '/signup' ? 'signup' : 'signin';
    }
    return 'signin';
  });
  const [showProfile, setShowProfile] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [isCoshopActive, setIsCoshopActive] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [currentPath, setCurrentPath] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));

  
  useEffect(() => {
    if (currentPath === '/login') {
      setAuthModalMode('signin');
      setShowAuth(true);
    } else if (currentPath === '/signup') {
      setAuthModalMode('signup');
      setShowAuth(true);
    } else if (currentPath === '/coshop' || currentPath === '/shop') {
      setActiveTab('coshop');
    } else if (currentPath === '/coplay' || currentPath === '/games' || currentPath === '/play') {
      setActiveTab('gamesHub');
    } else if (currentPath === '/cowatch' || currentPath === '/watch' || currentPath === '/cinema') {
      setActiveTab('cinemaHub');
    } else if (currentPath === '/costudy' || currentPath === '/study') {
      setActiveTab('studyHub');
    }
    analytics.trackPageView(currentPath);
    // New destination starts at the top (auth modal routes keep position).
    if (currentPath !== '/login' && currentPath !== '/signup') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [currentPath]);

  const handleNavigate = (path, { replace = false } = {}) => {
    if (replace) replaceUrl(path); else pushUrl(path);
    const cleanPath = path.split('?')[0];
    setCurrentPath(cleanPath);
    analytics.trackPageView(cleanPath);
    try {
      const r = parseCurrentRoute();
      setActiveTab(r.tab || 'home');
    } catch (e) {}
  };

  useEffect(() => {
    const handleScroll = () => {
      const heroHeight = window.innerHeight * 1.2;
      const progress = Math.min(window.scrollY / heroHeight, 1);
      setScrollProgress(progress);

      const coshopWrapper = document.querySelector('.sticky-pinned-coshop-stage-wrapper');
      if (coshopWrapper) {
        const rect = coshopWrapper.getBoundingClientRect();
        const isActive = rect.top <= 10 && rect.bottom >= window.innerHeight - 10;
        setIsCoshopActive(isActive && window.innerWidth > 768); // mobile homepage keeps logo + nav visible
      } else {
        setIsCoshopActive(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    // Google OAuth callback returns with ?auth=success only. Access tokens
    // must never be accepted from the URL (login-CSRF / token leakage);
    // the HttpOnly refresh cookie restores the session instead.
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'success') {
      restoreSession();
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get('token')) {
      // Strip any legacy/injected token parameter without using it.
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const handleRouteChange = (route) => {
      setActiveTab(route.tab || 'home');
      if (route.inviteToken) {
        setActiveInviteToken(route.inviteToken);
      } else {
        setActiveInviteToken(null);
      }

      if (route.room) {
        const canonicalName = profile?.displayName || profile?.username || 'Member';
        setActiveRoom({
          roomId: route.room,
          username: canonicalName,
          mode: route.roomMode || 'video',
          gameId: route.game || null
        });
      } else {
        setActiveRoom(null);
      }

      // Sync overlays with the stack entry we landed on: browser Back
      // from /login, profile, pricing or friends closes them in place
      // instead of leaving them floating over the previous page.
      const overlay = window.history.state?.overlay || null;
      const path = window.location.pathname;
      if (path === '/login' || path === '/signup') {
        setAuthModalMode(path === '/signup' ? 'signup' : 'signin');
        setShowAuth(true);
      } else if (overlay !== 'auth') {
        setShowAuth(false);
      }
      setShowProfile(path === '/dashboard' || overlay === 'profile' || route.auth === 'profile');
      setShowPricing(Boolean(route.pricing) || overlay === 'pricing');
      setIsSocialModalOpen(overlay === 'friends');
    };

    const initialRoute = parseCurrentRoute();
    handleRouteChange(initialRoute);

    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handleLocationChange);
    const unsubscribe = subscribeToRoute(handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      unsubscribe();
    };
  }, [profile, restoreSession, setIsSocialModalOpen]);

  const handleStartRoom = (roomId, username, mode) => {
    const canonicalName = username || profile?.displayName || profile?.username || 'Member';
    pushRoute({ tab: activeTab, room: roomId, roomMode: mode });
    setActiveRoom({ roomId, username: canonicalName, mode });
  };

  const handleLeaveRoom = () => {
    setActiveRoom(null);
    navigateBackSafe({ tab: activeTab || 'home' });
  };

  // PART 7: Route directly from the Four-Service Choice into the selected CoGether experience
  const handleSelectCogetherService = (serviceId) => {
    const normalized = String(serviceId || '').toLowerCase();
    setActiveRoom(null);
    let targetTab = 'home';
    if (normalized === 'coplay' || normalized === 'games') {
      targetTab = 'gamesHub';
    } else if (normalized === 'coshop' || normalized === 'shop') {
      targetTab = 'coshop';
    } else if (normalized === 'cowatch' || normalized === 'watch') {
      targetTab = 'cinemaHub';
    } else if (normalized === 'costudy' || normalized === 'study') {
      targetTab = 'studyHub';
    } else {
      targetTab = 'home';
    }
    setActiveTab(targetTab);
    pushRoute({ tab: targetTab });
  };

  // Render active view content while keeping global modals (AuthModal, ProfileModal, PricingModal) mounted
  const renderMainContent = () => {
    // ── DEDICATED AUTH, LEGAL, & DASHBOARD PAGES ──
    if (currentPath === '/admin' || currentPath === '/admin/coshop') {
      return <AdminPublisherPage onNavigate={handleNavigate} />;
    }
    if (currentPath === '/privacy') {
      return <PrivacyPolicyPage onNavigate={handleNavigate} />;
    }
    if (currentPath === '/terms') {
      return <TermsPage onNavigate={handleNavigate} />;
    }
    if (currentPath === '/forgot-password') {
      return <ForgotPasswordPage onNavigate={handleNavigate} />;
    }
    if (currentPath === '/reset-password') {
      return <ResetPasswordPage onNavigate={handleNavigate} />;
    }
    if (currentPath === '/404') {
      return <NotFoundPage onNavigate={handleNavigate} onSelectService={handleSelectCogetherService} />;
    }

    // Unrecognized route fallback
    if (currentPath === '/verify-email') {
      return <VerifyEmailPage onNavigate={handleNavigate} />;
    }

    const knownPaths = [
      '/', '/coshop', '/shop', '/coplay', '/games', '/play', '/cowatch', '/watch', '/cinema', '/costudy', '/study',
      '/login', '/signup', '/verify-email', '/dashboard', '/forgot-password', '/reset-password', '/privacy', '/terms', '/admin', '/admin/coshop', '/404', '/invite'
    ];
    if (!knownPaths.includes(currentPath) && !currentPath.startsWith('/room/') && !currentPath.startsWith('/invite/')) {
      return <NotFoundPage onNavigate={handleNavigate} onSelectService={handleSelectCogetherService} />;
    }
    // ── INVITE LANDING SCREEN ──
    if (activeInviteToken) {
      return (
        <InviteLandingView
          token={activeInviteToken}
          onJoinRoom={({ roomId, resourceType }) => {
            setActiveInviteToken(null);
            const mode = resourceType === 'watch' ? 'watch' : 'games';
            handleStartRoom(roomId, profile?.displayName || profile?.username || 'Guest', mode);
          }}
          onCancel={() => {
            setActiveInviteToken(null);
            goBackOr('/');
          }}
        />
      );
    }

    // ── ACTIVE ROOMS ──
    if (activeRoom) {
      if (activeRoom.mode === 'shop' || activeRoom.mode === 'coshop') {
        return (
          <CoShopHub
            onBackToHome={handleLeaveRoom}
            onSelectService={handleSelectCogetherService}
            onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
            onOpenAuth={(mode = 'signup') => {
              setAuthModalMode(mode);
              setShowAuth(true);
            }}
            initialUser={user}
            initialRoomId={activeRoom.roomId}
            initialUsername={activeRoom.username}
          />
        );
      }

      if (activeRoom.mode === 'watch' || activeRoom.mode === 'cinema' || activeRoom.mode === 'cowatch') {
        return (
          <CoWatchCinemaHub
            onBackToHome={handleLeaveRoom}
            onSelectService={handleSelectCogetherService}
            onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
            onOpenAuth={(mode = 'signup') => {
              setAuthModalMode(mode);
              setShowAuth(true);
            }}
            initialUser={user}
            initialRoomId={activeRoom.roomId}
            initialUsername={activeRoom.username}
          />
        );
      }

      if (activeRoom.mode === 'games' || activeRoom.mode === 'coplay') {
        return (
          <CoPlayGamesHub
            onBackToHome={handleLeaveRoom}
            onSelectService={handleSelectCogetherService}
            onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
            onOpenAuth={(mode = 'signup') => {
              setAuthModalMode(mode);
              setShowAuth(true);
            }}
            initialUser={user}
            initialRoomId={activeRoom.roomId}
            initialUsername={activeRoom.username}
            initialGameId={activeRoom.gameId}
          />
        );
      }

      if (activeRoom.mode === 'merged' || activeRoom.mode === 'duo' || activeRoom.mode === 'camera') {
        return (
          <MergedCameraView
            roomId={activeRoom.roomId}
            username={activeRoom.username}
            onLeave={handleLeaveRoom}
          />
        );
      }

      return (
        <VideoRoom
          roomId={activeRoom.roomId}
          username={activeRoom.username}
          onLeave={handleLeaveRoom}
        />
      );
    }

    // ── CO-SHOP MASSIVE SOCIAL SHOPPING HUB ──
    if (currentPath === '/coshop' || currentPath === '/shop' || activeTab === 'coshop' || activeTab === 'shop') {
      return (
        <CoShopHub
          onBackToHome={() => {
            handleNavigate('/');
            setActiveTab('home');
          }}
          onSelectService={handleSelectCogetherService}
          onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
          onOpenAuth={(mode = 'signup') => {
            setAuthModalMode(mode);
            setShowAuth(true);
          }}
          initialUser={user}
        />
      );
    }

    // ── CO-WATCH OTT & CINEMA STREAMING HUB ──
    if (currentPath === '/cowatch' || currentPath === '/watch' || currentPath === '/cinema' || activeTab === 'cinemaHub') {
      return (
        <CoWatchCinemaHub
          onBackToHome={() => {
            handleNavigate('/');
            setActiveTab('home');
          }}
          onSelectService={handleSelectCogetherService}
          onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
          onOpenAuth={(mode = 'signup') => {
            setAuthModalMode(mode);
            setShowAuth(true);
          }}
          initialUser={user}
        />
      );
    }

    // ── CO-PLAY MULTIPLAYER GAMES ARCADE HUB ──
    if (currentPath === '/coplay' || currentPath === '/games' || currentPath === '/play' || currentPath === '/dashboard' || activeTab === 'gamesHub') {
      return (
        <CoPlayGamesHub
          onBackToHome={() => {
            handleNavigate('/');
            setActiveTab('home');
          }}
          onSelectService={handleSelectCogetherService}
          onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
          onOpenAuth={(mode = 'signup') => {
            setAuthModalMode(mode);
            setShowAuth(true);
          }}
          initialUser={user}
        />
      );
    }

    // ── CO-STUDY 2D LEARNING CITY & GAMIFIED CSE WORLD ──
    if (currentPath === '/costudy' || currentPath === '/study' || activeTab === 'studyHub' || activeTab === 'costudy' || activeTab === 'study') {
      return (
        <CoStudyWorld
          onBackToHome={() => {
            handleNavigate('/');
            setActiveTab('home');
          }}
          onSelectService={handleSelectCogetherService}
          onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
          onOpenAuth={(mode = 'signup') => {
            setAuthModalMode(mode);
            setShowAuth(true);
          }}
        />
      );
    }

    return (
      <div className="app-container">
        <Navbar
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (tab === 'watch' || tab === 'cowatch') handleSelectCogetherService('cowatch');
            else if (tab === 'games' || tab === 'coplay') handleSelectCogetherService('coplay');
            else if (tab === 'shop' || tab === 'coshop') handleSelectCogetherService('coshop');
            else if (tab === 'study' || tab === 'costudy') handleSelectCogetherService('costudy');
            else if (tab === 'telepresence')
              handleStartRoom(
                'room-' + Math.floor(1000 + Math.random() * 9000),
                profile?.displayName || profile?.username || 'User',
                'merged'
              );
            else handleSelectCogetherService(tab);
          }}
          user={user}
          profile={profile}
          onOpenAuth={() => {
            setAuthModalMode('signin');
            setShowAuth(true);
            handleNavigate('/login');
          }}
          onOpenSignup={() => {
            setAuthModalMode('signup');
            setShowAuth(true);
            handleNavigate('/signup');
          }}
          onOpenProfile={() => { pushOverlay('profile'); setShowProfile(true); }}
          onOpenSocial={() => { pushOverlay('friends'); setIsSocialModalOpen(true); }}
          onOpenDashboard={() => { pushOverlay('profile'); setShowProfile(true); }}
          onLogout={async () => {
            await logout?.();
            handleNavigate('/', { replace: true });
          }}
          unreadCount={unreadSummary?.totalUnread || 0}
          isScrolled={scrollProgress > 0.3}
          scrollProgress={scrollProgress}
          hideNavbar={isCoshopActive}
        />

        <LandingPage
          onStartWatchParty={() => handleSelectCogetherService('cowatch')}
          onStartGames={() => handleSelectCogetherService('coplay')}
          onStartMergedCam={(r, u) => handleStartRoom(r, u, 'merged')}
          onOpenPricing={() => {
            pushOverlay('pricing');
            setShowPricing(true);
          }}
          onOpenSocial={() => { pushOverlay('friends'); setIsSocialModalOpen(true); }}
          unreadCount={unreadSummary?.totalUnread || 0}
          onOpenGamesHub={() => handleSelectCogetherService('coplay')}
          onNavigate={handleNavigate}
          onOpenCinemaHub={() => handleSelectCogetherService('cowatch')}
          onOpenAuth={() => {
            setAuthModalMode('signin');
            setShowAuth(true);
            handleNavigate('/login');
          }}
          onOpenSignup={() => {
            setAuthModalMode('signup');
            setShowAuth(true);
            handleNavigate('/signup');
          }}
        />
      </div>
    );
  };

  return (
    <>
      <Suspense fallback={routeFallback}>{renderMainContent()}</Suspense>
      <IncomingGameInviteBanner onAcceptInvite={() => setActiveTab('gamesHub')} />
      <InstallPrompt />

      {showAuth && (
        <Suspense fallback={null}>
        <AuthModal
          initialMode={authModalMode}
          onClose={() => {
            if (isGuestExpired) return;
            if (window.location.pathname === '/login' || window.location.pathname === '/signup') {
              // Back to wherever the user opened login from; direct
              // /login entry falls back home via replace (no new entry).
              setShowAuth(false);
              goBackOr('/');
            } else {
              closeOverlay('auth', () => setShowAuth(false));
            }
          }}
          onLoginSuccess={() => {
            restoreSession();
            if (window.location.pathname === '/login' || window.location.pathname === '/signup') {
              // Replace the login entry so browser Back never returns
              // to the login page after signing in.
              setShowAuth(false);
              handleNavigate('/coplay', { replace: true }); setActiveTab('gamesHub');
            } else {
              closeOverlay('auth', () => setShowAuth(false));
            }
          }}
          onSelectService={handleSelectCogetherService}
        />
        </Suspense>
      )}

      {showProfile && (
        <Suspense fallback={null}>
          <ProfileModal onClose={() => closeOverlay('profile', () => setShowProfile(false))} />
        </Suspense>
      )}

      {isGuestExpired && (!user || user.isGuest) && !showAuth && !['/login', '/signup', '/verify-email', '/reset-password', '/forgot-password', '/privacy', '/terms', '/admin', '/admin/coshop'].includes(currentPath) && (
        <div
          className="modal-overlay fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-expired-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(6, 7, 11, 0.86)',
            backdropFilter: 'blur(14px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              maxWidth: '430px',
              width: '100%',
              background: 'linear-gradient(160deg, #171923 0%, #0d0f16 100%)',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              borderRadius: '22px',
              padding: '28px',
              textAlign: 'center',
              color: '#f8fafc',
              boxShadow: '0 28px 60px rgba(0, 0, 0, 0.7)'
            }}
          >
            <div style={{ fontSize: '11px', letterSpacing: '0.18em', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', marginBottom: '10px' }}>
              5-Minute Guest Preview Ended
            </div>
            <h2 id="guest-expired-title" style={{ margin: '0 0 10px', fontSize: '22px', fontWeight: 800 }}>
              Sign Up to Keep Using CoGether
            </h2>
            <p style={{ margin: '0 0 22px', fontSize: '14px', lineHeight: 1.55, color: '#cbd5e1' }}>
              Your 5-minute guest preview across CoWatch, CoPlay, CoShop &amp; CoStudy has reached its time limit. Create one free account (with your custom avatar &amp; profile) or log in to continue.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('signup');
                  setShowAuth(true);
                  handleNavigate('/signup');
                }}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#e11d48',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Create Free Account (Sign Up) →
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('signin');
                  setShowAuth(true);
                  handleNavigate('/login');
                }}
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: '12px',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: '#f8fafc',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Log In to Existing Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveRoom(null);
                  setActiveTab('home');
                  handleNavigate('/');
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '12px',
                  marginTop: '4px',
                  cursor: 'pointer'
                }}
              >
                Return to Home Page
              </button>
            </div>
          </div>
        </div>
      )}

      {showPricing && (
        <Suspense fallback={null}>
          <PricingModal
            onClose={() => closeOverlay('pricing', () => setShowPricing(false))}
            onSuccess={() => restoreSession()}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <OnboardingModal
        isOpen={Boolean(
          user &&
          !user.isGuest &&
          user.onboardingCompleted === false &&
          !showAuth &&
          !['/verify-email', '/reset-password', '/forgot-password', '/privacy', '/terms', '/admin', '/admin/coshop'].includes(currentPath)
        )}
        onComplete={() => restoreSession()}
          onSelectService={(svc) => handleSelectCogetherService(svc)}
        />
      </Suspense>

      {isSocialModalOpen && (
        <Suspense fallback={null}>
        <FriendsModal
          onClose={() => closeOverlay('friends', () => setIsSocialModalOpen(false))}
          onLaunchGameDuel={() => {
            setActiveTab('gamesHub');
            closeOverlay('friends', () => setIsSocialModalOpen(false));
          }}
        />
        </Suspense>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SocialProvider>
          <MainApp />
        </SocialProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
