import React from 'react';
import { Users, LogOut, LayoutDashboard } from 'lucide-react';
import CogetherAvatarRenderer from '../../modules/auth/CogetherAvatarRenderer.jsx';
import './Navbar.css';

export default function Navbar({
  activeTab,
  onTabChange,
  user,
  profile,
  onOpenAuth,
  onOpenSignup,
  onOpenProfile,
  onOpenDashboard,
  onOpenSocial,
  onLogout,
  unreadCount = 0,
  isScrolled,
  scrollProgress = 0,
  hideNavbar = false
}) {
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 800;

  // Aspect ratio of tight-cropped 8K 3D logo: 1076 / 5496 = 0.1957788
  const logoAspect = 1076 / 5496;

  // Phase 1: Logo flies from center to navbar in first 35% of scroll (scrollProgress 0 -> 0.35)
  const logoProgress = Math.min(scrollProgress / 0.35, 1);

  // Target navbar logo center coordinates inside 80px fixed header
  const containerOffset = Math.max((winW - 1440) / 2, 0);
  const navPaddingLeft = winW <= 1100 ? 16 : 32;
  const navLogoTargetHeight = winW <= 640 ? 30 : winW <= 1100 ? 52 : 62;
  const navLogoTargetWidth = navLogoTargetHeight / logoAspect; // ~357.5px wide
  const navLogoTargetX = containerOffset + navPaddingLeft + (navLogoTargetWidth / 2);
  const navLogoTargetY = 40; // center of 80px fixed header

  // Hero center initial coordinates
  const heroImgCenterX = winW / 2;
  const heroImgCenterY = winH / 2;

  // Interpolated center X & Y as user scrolls during Phase 1
  const currentCenterX = heroImgCenterX + logoProgress * (navLogoTargetX - heroImgCenterX);
  const currentCenterY = heroImgCenterY + logoProgress * (navLogoTargetY - heroImgCenterY);

  // Hero initial width & height
  const heroInitialWidth = Math.min(winW * 0.85, 1150);
  const heroInitialHeight = heroInitialWidth * logoAspect;

  // Scale factor: scales down from 1 to targetScale
  const targetScale = navLogoTargetHeight / heroInitialHeight;
  const currentScale = 1 - (logoProgress * (1 - targetScale));

  const currentW = heroInitialWidth * currentScale;
  const currentH = heroInitialHeight * currentScale;

  const posX = currentCenterX - (currentW / 2);
  const posY = currentCenterY - (currentH / 2);

  const isAuthenticated = Boolean(user || profile);
  const isGuest = Boolean(user?.isGuest);
  const displayName =
    profile?.displayName ||
    profile?.display_name ||
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') ||
    profile?.username ||
    user?.name ||
    user?.email?.split('@')[0] ||
    (isGuest ? 'Guest' : 'Member');

  const avatarConfig = profile?.avatarConfig || profile?.avatar_config;

  return (
    <header className={`cogether-navbar ${isScrolled ? 'scrolled-header-active' : ''} ${hideNavbar ? 'navbar-transparent-coshop' : ''}`}>
      {/* SINGLE CONTINUOUS 8K 3D LOGO: Flies up to top-left navbar header during Phase 1 */}
      <img
        src="/cogether-transparent-hd.png?v=11"
        alt="CoGether"
        fetchpriority="high"
        decoding="async"
        className="cogether-single-animated-logo"
        onClick={() => {
          if (scrollProgress > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
          else onTabChange('home');
        }}
        style={{
          position: 'fixed',
          left: `${posX}px`,
          top: `${posY}px`,
          width: `${currentW}px`,
          height: `${currentH}px`,
          zIndex: hideNavbar ? 0 : 1,
          cursor: 'pointer',
          objectFit: 'contain',
          pointerEvents: hideNavbar ? 'none' : 'auto',
          opacity: hideNavbar ? 0 : 1,
          transition: 'opacity 0.4s ease, transform 0.4s ease'
        }}
      />

      <div className="navbar-container">
        {/* Upper-Left: Brand logo spacer & conditional authenticated profile control */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div className="navbar-brand-logo" onClick={() => onTabChange('home')} />
        </div>

        {/* Pixar-style nav links: uppercase, spaced, pure white */}
        <nav className="nav-menu-links">
          <button
            className={`nav-menu-btn ${activeTab === 'watch' ? 'active' : ''}`}
            onClick={() => onTabChange('watch')}
          >
            Co-Watch
          </button>
          <button
            className={`nav-menu-btn ${activeTab === 'games' ? 'active' : ''}`}
            onClick={() => onTabChange('games')}
          >
            Co-Play
          </button>
          <button
            className={`nav-menu-btn ${activeTab === 'shop' || activeTab === 'coshop' ? 'active' : ''}`}
            onClick={() => onTabChange('coshop')}
          >
            Co-Shop
          </button>
          <button
            className={`nav-menu-btn ${activeTab === 'study' || activeTab === 'costudy' || activeTab === 'studyHub' ? 'active' : ''}`}
            onClick={() => onTabChange('costudy')}
          >
            Co-Study
          </button>
        </nav>

        {/* Right actions: strictly authentication-aware */}
        <div className="nav-right-actions">
          {isAuthenticated && !isGuest ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="btn-dashboard-pill"
                onClick={onOpenDashboard || (() => { window.location.href = '/dashboard'; })}
                title="Go to Account Dashboard & Member Pass"
              >
                <div className="nav-avatar-circle">
                  {(displayName || 'U')[0].toUpperCase()}
                </div>
                <span className="nav-display-name">{displayName}</span>
              </button>

              <button
                type="button"
                className="btn-signout-rect"
                onClick={onLogout}
                title="Sign out of your account"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="btn-login-rect"
                onClick={onOpenAuth}
                data-testid="nav-login-btn"
              >
                Log In
              </button>
              <button
                type="button"
                className="btn-signup-rect"
                onClick={onOpenSignup || onOpenAuth}
                data-testid="nav-signup-btn"
              >
                Sign Up
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
