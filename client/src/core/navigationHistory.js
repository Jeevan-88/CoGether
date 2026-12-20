/**
 * CoGether Unified Navigation & History Architecture
 *
 * Provides:
 * 1. Synchronized HTML5 browser history stack (pushState, replaceState, popstate).
 * 2. Proper Back & Forward button behavior across CoGether Home, Co-Watch, Series,
 *    Content Details, and Watch Rooms.
 * 3. Safe fallback hierarchy: clicking Back never leaves CoGether or redirects to Google.
 * 4. State preservation for scroll position, category, filters, and search queries.
 */

const LISTENERS = new Set();
// Index of the current entry *within this document's* in-app stack.
// It lives in history.state (not sessionStorage): a fresh document /
// deep link / login redirect starts at 0, so Back fallbacks never
// consume a stale index from an earlier page load and dump the user
// on the homepage or login screen.
let currentIndex = 0;
let closingOverlay = null;
if (typeof window !== 'undefined') {
  const st = window.history.state;
  if (st && typeof st.coGetherIndex === 'number') {
    currentIndex = st.coGetherIndex;
  } else {
    try {
      window.history.replaceState({ ...(st || {}), coGetherIndex: 0 }, document.title, window.location.pathname + window.location.search + window.location.hash);
    } catch (e) {}
  }
}
function stampIndex() {
  try { sessionStorage.setItem('cogether_nav_index', String(currentIndex)); } catch (e) {}
}
export function currentNavIndex() { return currentIndex; }
export function canGoBackInternal() { return currentIndex > 0; }

/** Push a raw URL as a new in-app stack entry. */
export function pushUrl(url, extraState = {}) {
  if (typeof window === 'undefined') return;
  if (url === window.location.pathname + window.location.search) return;
  currentIndex += 1; stampIndex();
  window.history.pushState({ ...extraState, coGetherIndex: currentIndex }, document.title, url);
  notifyListeners(parseCurrentRoute());
}
/** Replace current entry (auth success, deep-link fallback) — no new stack entry. */
export function replaceUrl(url, extraState = {}) {
  if (typeof window === 'undefined') return;
  window.history.replaceState({ ...extraState, coGetherIndex: currentIndex }, document.title, url);
  notifyListeners(parseCurrentRoute());
}
/**
 * In-app Back: pop the real stack when there is a previous in-app page;
 * otherwise (direct deep link) replace with the hierarchical parent so
 * the user stays in the app instead of leaving / landing on home+login.
 */
export function goBackOr(fallbackUrl) {
  if (typeof window === 'undefined') return;
  if (currentIndex > 0) { window.history.back(); return; }
  replaceUrl(fallbackUrl);
  window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
}
/** Modals/overlays get their own stack entry (same URL) so browser Back closes them in place. */
export function pushOverlay(name) {
  if (typeof window === 'undefined') return;
  if (window.history.state?.overlay === name) return;
  currentIndex += 1; stampIndex();
  window.history.pushState(
    { ...(window.history.state || {}), overlay: name, coGetherIndex: currentIndex },
    document.title, window.location.pathname + window.location.search);
}
export function closeOverlay(name, closeFn) {
  if (typeof window !== 'undefined' && window.history.state?.overlay === name) {
    if (closingOverlay === name) return; // onLoginSuccess+onClose double-call guard
    closingOverlay = name;
    window.history.back(); // popstate handler closes it, staying on the same page
    return;
  }
  closeFn?.();
}

/**
 * Maps tab names to canonical URL modes
 */
export const TAB_TO_MODE = {
  home: null,
  cinemaHub: 'cowatch',
  gamesHub: 'coplay',
  coshop: 'coshop',
  studyHub: 'costudy'
};

export const MODE_TO_TAB = {
  cowatch: 'cinemaHub',
  watch: 'cinemaHub',
  cinema: 'cinemaHub',
  coplay: 'gamesHub',
  games: 'gamesHub',
  coshop: 'coshop',
  shop: 'coshop',
  costudy: 'studyHub',
  study: 'studyHub'
};

/**
 * Parses route state from current window.location
 */
export function parseCurrentRoute() {
  if (typeof window === 'undefined') {
    return { tab: 'home', category: 'Movies', platform: null, content: null, room: null, auth: null };
  }

  const params = new URLSearchParams(window.location.search);
  const pathname = window.location.pathname.toLowerCase();

  let tab = 'home';
  if (pathname === '/coshop' || pathname === '/shop') {
    tab = 'coshop';
  } else if (pathname === '/coplay' || pathname === '/games' || pathname === '/play') {
    tab = 'gamesHub';
  } else if (pathname === '/cowatch' || pathname === '/watch' || pathname === '/cinema') {
    tab = 'cinemaHub';
  } else if (pathname === '/costudy' || pathname === '/study') {
    tab = 'studyHub';
  }

  const modeParam = params.get('mode') || params.get('tab');
  if (modeParam && MODE_TO_TAB[modeParam.toLowerCase()]) {
    tab = MODE_TO_TAB[modeParam.toLowerCase()];
  } else if (modeParam && ['cinemaHub', 'gamesHub', 'coshop', 'studyHub', 'home'].includes(modeParam)) {
    tab = modeParam;
  }

  if (pathname.startsWith('/room/') && (params.get('game') || params.get('service') === 'games')) {
    tab = 'gamesHub';
  }

  // Invite token in path /invite/<token>
  let inviteToken = null;
  if (pathname.includes('/invite/')) {
    inviteToken = pathname.split('/invite/')[1]?.split('/')[0]?.split('?')[0] || null;
  } else if (params.get('invite')) {
    inviteToken = params.get('invite');
  }

  // Discord-style room deep link: /room/<code>?mode=coplay&game=<id>
  // (path casing preserved — socket room ids are case-sensitive, so read
  // it from the raw pathname, not the lowercased one).
  let pathRoom = null;
  const rawPath = window.location.pathname;
  if (rawPath.startsWith('/room/')) {
    pathRoom = decodeURIComponent(rawPath.split('/room/')[1]?.split('/')[0] || '') || null;
  }
  const room = pathRoom || params.get('room') || null;
  // Legacy invite links used ?service=games&room=<code> (no mode) and
  // landed in the video room; treat service= as the mode alias it meant.
  const serviceParam = params.get('service');
  // Division names in invite URLs (?mode=cowatch&room=…&movie=…) must
  // normalize to the room modes App routes on — otherwise reload falls
  // through to the legacy StreamPulse VideoRoom and hides the movie.
  const ROOM_MODE_ALIAS = { cowatch: 'watch', cinema: 'watch', coplay: 'games', shop: 'coshop', study: 'costudy' };
  const rawRoomMode = (params.get('roomMode') || params.get('mode') || serviceParam || (room ? 'video' : null) || '').toLowerCase() || null;
  const roomMode = rawRoomMode ? (ROOM_MODE_ALIAS[rawRoomMode] || rawRoomMode) : null;
  const game = params.get('game') || null;
  const watchRoom = params.get('watchRoom') === 'true' || Boolean(room && tab === 'cinemaHub');

  const category = params.get('category') || (tab === 'cinemaHub' ? 'Movies' : null);
  const platform = params.get('platform') || null;
  const content = params.get('content') || null;
  const setup = params.get('setup') || null;
  const auth = params.get('auth') || null;
  const pricing = params.get('pricing') === 'true';

  return {
    tab,
    category: category || 'Movies',
    platform,
    content,
    setup,
    room,
    roomMode,
    game,
    watchRoom,
    inviteToken,
    auth,
    pricing
  };
}

/**
 * Builds canonical URL string from route state
 */
export function buildUrl(route) {
  const params = new URLSearchParams();

  const mode = TAB_TO_MODE[route.tab];
  if (mode) {
    params.set('mode', mode);
  }

  if (route.tab === 'cinemaHub') {
    if (route.category && route.category !== 'Movies') {
      params.set('category', route.category);
    }
    if (route.platform) {
      params.set('platform', route.platform);
    }
    if (route.content) {
      params.set('content', route.content);
    }
    if (route.setup) {
      params.set('setup', route.setup);
    }
    if (route.watchRoom) {
      params.set('watchRoom', 'true');
    }
  }

  if (route.room) {
    params.set('room', route.room);
    if (route.roomMode) params.set('roomMode', route.roomMode);
  }

  if (route.auth) {
    params.set('auth', route.auth);
  }

  if (route.pricing) {
    params.set('pricing', 'true');
  }

  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

/**
 * Pushes a new route state into the browser history stack
 */
export function pushRoute(nextRoute) {
  if (typeof window === 'undefined') return;

  const currentRoute = parseCurrentRoute();
  const newUrl = buildUrl(nextRoute);
  const currentUrl = window.location.pathname + window.location.search;

  if (newUrl === currentUrl) return;

  currentIndex += 1; stampIndex();
  window.history.pushState(
    { ...nextRoute, coGetherIndex: currentIndex },
    document.title,
    newUrl
  );

  notifyListeners(nextRoute);
}

/**
 * Replaces current route state without adding history entry
 */
export function replaceRoute(nextRoute) {
  if (typeof window === 'undefined') return;

  const newUrl = buildUrl(nextRoute);
  window.history.replaceState(
    { ...nextRoute, coGetherIndex: currentIndex },
    document.title,
    newUrl
  );

  notifyListeners(nextRoute);
}

/**
 * Navigates back internally within CoGether.
 * If history stack has previous internal page, calls window.history.back().
 * If stack has no internal previous page (e.g. direct link entry), falls back
 * hierarchically to parent CoGether page instead of ever exiting to Google!
 */
export function navigateBackSafe(fallbackParentRoute = null) {
  if (typeof window === 'undefined') return;

  if (currentIndex > 0) {
    window.history.back(); // popstate syncs currentIndex from state
    return;
  }

  // Fallback hierarchy if no browser history entry exists
  const current = parseCurrentRoute();
  let target = fallbackParentRoute;

  if (!target) {
    if (current.watchRoom || current.room) {
      // Exit Watch Room -> Return to content details or category
      target = { ...current, watchRoom: false, room: null };
    } else if (current.content || current.setup) {
      // Close details modal -> Return to category
      target = { ...current, content: null, setup: null };
    } else if (current.category && current.category !== 'Movies') {
      // Category -> Co-Watch Movies Home
      target = { tab: 'cinemaHub', category: 'Movies', platform: null };
    } else if (current.tab !== 'home') {
      // Service -> CoGether Home
      target = { tab: 'home', category: 'Movies', platform: null };
    } else {
      // Already at Home: Stay safe at Home
      target = { tab: 'home' };
    }
  }

  replaceRoute(target);
}

/**
 * Subscribe to popstate and internal route changes
 */
export function subscribeToRoute(callback) {
  LISTENERS.add(callback);
  return () => {
    LISTENERS.delete(callback);
  };
}

function notifyListeners(route) {
  LISTENERS.forEach((cb) => {
    try {
      cb(route);
    } catch (err) {
      console.warn('Navigation listener error:', err);
    }
  });
}

// Global popstate listener for browser Back and Forward buttons
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    closingOverlay = null;
    if (e.state && typeof e.state.coGetherIndex === 'number') {
      currentIndex = e.state.coGetherIndex; stampIndex();
    } else {
      currentIndex = 0; stampIndex();
    }

    const route = parseCurrentRoute();
    notifyListeners(route);
  });
}
