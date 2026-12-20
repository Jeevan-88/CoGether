import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { 
  Search, Sparkles, ShoppingBag, Heart, Users, Filter, 
  ArrowRight, Check, Star, ChevronRight, X, Compass, LayoutGrid, SlidersHorizontal, RotateCcw,
  Tag, Play, Camera, Home, ShoppingCart, Gift, Flame, Package, PackagePlus, ExternalLink
} from 'lucide-react';
// Code-split everything not needed for first paint. The 3D showroom pulls
// in three.js (~660 KB) and a multi-MB room GLB; statically importing it
// (plus PDP/cart/room/modals) blocked /coshop's first render for tens of
// seconds on a loaded machine (Sprint 3: 41.1s). Header, search and the
// curated catalog now render from the hub chunk alone; each split chunk
// loads on demand / just after first paint, same placement and feel.
const ProductDetailModal = lazy(() => import('./components/ProductDetailModal.jsx'));
const FilterSidebar = lazy(() => import('./components/FilterSidebar.jsx'));
const AIShoppingAssistantModal = lazy(() => import('./components/AIShoppingAssistantModal.jsx'));
const SharedCartDrawer = lazy(() => import('./components/SharedCartDrawer.jsx'));
const CoShopRoom = lazy(() => import('./components/CoShopRoom.jsx'));
const ProductDetailPage = lazy(() => import('./components/ProductDetailPage.jsx'));
const FullCartPage = lazy(() => import('./components/FullCartPage.jsx'));
const SmartShopPanel = lazy(() => import('./components/SmartShopPanel.jsx'));
const CoShopCircularShowroom = lazy(() =>
  import('./components/CoShopCircularShowroom.jsx').then((m) => ({ default: m.CoShopCircularShowroom }))
);
import CogetherAvatarRenderer from '../auth/CogetherAvatarRenderer.jsx';
import { useAuth } from '../../core/AuthContext.jsx';
import { API_URL } from '../../config/api.js';
import { curatedCategoryData } from './curatedData.js';
import CategoryArt3D from './components/CategoryArt3D.jsx';
import { AFFILIATE_DISCLOSURE, AFFILIATE_LINK_REL } from './affiliate.js';
import { searchCatalogProducts, resolveGoLink, formatIndicativePrice } from './catalog.js';
import { SHOWROOM_CATEGORIES } from './coshopRoomCatalog.js';
import { parseMoney, fmtMoney, STOREFRONT_PRODUCTS, filterProducts } from './storefront.js';
import './CoShopHub.css';

const PILL_TO_SHOWROOM_CATEGORY = {
  'holiday sale': 'beauty',
  gifts: 'home',
  beauty: 'beauty',
  women: 'women',
  men: 'men',
  electronics: 'electronics',
  family: 'baby-toddler',
  sports: 'sporting',
  fitness: 'fitness',
  'food-drinks': 'food-drinks',
  home: 'home',
  'pet-supplies': 'pet-supplies',
  'toys-games': 'toys-games'
};

export default function CoShopHub({
  initialUser,
  initialRoomId,
  initialUsername,
  onBackToHome,
  onSelectService,
  onOpenProfile,
  onOpenAuth
}) {
  const { profile, user, logout, guestRemainingSeconds } = useAuth();
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  // Navigation & View Mode: 'discovery' | 'product' | 'cart' | 'room'
  const [activeView, setActiveView] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') || (initialRoomId ? 'room' : 'discovery');
  });
  const [activeRoomId, setActiveRoomId] = useState(initialRoomId || null);
  const fullName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
  const currentUsername =
    initialUsername ||
    profile?.displayName ||
    profile?.display_name ||
    fullName ||
    profile?.username ||
    initialUser?.name ||
    (user?.isGuest ? 'Guest' : user ? 'Member' : 'Guest');

  // Active viewing product for PDP
  const [viewingProduct, setViewingProduct] = useState({
    id: 'lskd-fusion-legging',
    title: 'O.G. Fusion Ultra High-Rise Full Length Legging Pockets - Black',
    brand: 'LSKD',
    brandRating: 'Retailer listing',
    reviewsCount: 'No ratings shown — check the retailer listing',
    price: 59, currency: 'A$', originalPrice: 95, discount: 0, colour: 'Black',
    sizes: ['2XS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
    images: ['/coshop/products/lskd_legging_main.png', '/coshop/products/lskd_thumb_1.png',
      '/coshop/products/lskd_thumb_2.png', '/coshop/products/lskd_thumb_3.png'],
    description: 'Check the retailer listing for current details and price.',
    retailerName: 'LSKD US', retailerId: 'lskd'
  });
  const [latestCartThumbnail, setLatestCartThumbnail] = useState('');
  const [cartCount, setCartCount] = useState(0);
  const [isCartBouncing, setIsCartBouncing] = useState(false);

  // Search & Catalog State
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [facets, setFacets] = useState({});
  const [loading, setLoading] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // Filter & Sort State
  const [selectedRetailers, setSelectedRetailers] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [priceRange, setPriceRange] = useState({ min: 0, max: 1000000 });
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('relevance');
  const [storeFilter, setStoreFilter] = useState('all');
  const [priceBand, setPriceBand] = useState('all');
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  // Right Navigation Active State ('home' | 'categories' | 'cart' | 'deals' | 'bag' | 'wishlist')
  const [activeNav, setActiveNav] = useState('home');
  const [activeCuratedCategory, setActiveCuratedCategory] = useState('beauty');
  // /go/<slug> resolution: local catalog state immediately, then the
  // server is authoritative (GET /go/<slug>?format=json). While no
  // affiliate tag is configured server-side it reports not-active and
  // the panel shows the honest plain-link state; once the single
  // AMAZON_ASSOCIATE_TAG value is set, the panel links through /go.
  const [goSlug, setGoSlug] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const pathMatch = window.location.pathname.match(/^\/go\/([^/]+)/);
    return params.get('go') || (pathMatch ? decodeURIComponent(pathMatch[1]) : null);
  });
  const [goServerStatus, setGoServerStatus] = useState(null);
  useEffect(() => {
    setGoServerStatus(null);
    if (!goSlug) return undefined;
    let cancelled = false;
    fetch(`${API_URL}/go/${encodeURIComponent(goSlug)}?format=json`)
      .then((r) => r.json().catch(() => null))
      .then((data) => { if (!cancelled && data?.status) setGoServerStatus(data); })
      .catch(() => {}); // API unreachable: local honest state stands.
    return () => { cancelled = true; };
  }, [goSlug]);
  const [showBottomSearchPill, setShowBottomSearchPill] = useState(false);
  // Progressive 3D: mount the showroom (three.js + room GLB + shader
  // compile, a multi-second main-thread task on low-end/software WebGL)
  // only once the browser is idle after first paint, so header, search
  // and catalog render and stay interactive first. Same-size placeholder
  // below keeps layout/feel identical while it loads.
  const [showroomMounted, setShowroomMounted] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const mount = () => { if (!cancelled) setShowroomMounted(true); };
    const idleId = window.requestIdleCallback
      ? window.requestIdleCallback(mount, { timeout: 2000 })
      : window.setTimeout(mount, 600);
    window.addEventListener('pointerdown', mount, { once: true, passive: true });
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback && window.requestIdleCallback) window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
      window.removeEventListener('pointerdown', mount);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowBottomSearchPill(window.scrollY > 170);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Helper to open any curated/showroom product in the detailed PDP view
  const openProductDetailPage = (prod) => {
    const price = prod.indicativeMin ?? parseMoney(prod.price);
    const original = prod.indicativeMax ?? parseMoney(prod.originalPrice);
    const ownImages = [...new Set([prod.image, prod.thumbnail, ...(prod.images || [])].filter(Boolean))];
    setViewingProduct({
      id: prod.id || prod.slug,
      title: prod.title || prod.name,
      brand: prod.brand || 'CoShop',
      slug: prod.slug || prod.id,
      rating: prod.rating || null,
      reviewCount: prod.reviewCount || null,
      price,
      currency: '₹',
      originalPrice: original > price ? original : null,
      discount: prod.discount || 0,
      colour: prod.colour || prod.colorOptions?.[0] || null,
      sizes: prod.sizes || prod.sizeOptions || [],
      images: ownImages,
      thumbnail: ownImages[0],
      description: prod.description || prod.title || prod.name,
      retailerName: prod.retailerName || prod.store || 'Amazon India',
      affiliateUrl: prod.affiliateUrl || prod.productUrl || null
    });
    setActiveView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Cart & Wishlist State
  const [cartItems, setCartItems] = useState(() => { try { return JSON.parse(localStorage.getItem('coshop-cart')) || []; } catch { return []; } });
  useEffect(() => { localStorage.setItem('coshop-cart', JSON.stringify(cartItems)); setCartCount(cartItems.reduce((n,i)=>n+(i.quantity||1),0)); }, [cartItems]);
  const [wishlist, setWishlist] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isBagModalOpen, setIsBagModalOpen] = useState(false);
  const [isWishlistModalOpen, setIsWishlistModalOpen] = useState(false);

  // Modals
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  // Fetch Products & Dynamic Facets
  useEffect(() => {
    if (activeView === 'room') return;

    setLoading(true);
    const params = new URLSearchParams();
    if (submittedQuery) params.set('q', submittedQuery);
    if (selectedCategory !== 'all' && selectedCategory !== 'Holiday Sale' && selectedCategory !== 'Gifts') {
      params.set('category', selectedCategory);
    }
    if (selectedRetailers.length > 0) params.set('retailer', selectedRetailers.join(','));
    if (selectedBrand !== 'all') params.set('brand', selectedBrand);
    if (priceRange.min > 0) params.set('minPrice', priceRange.min);
    if (priceRange.max < 1000000) params.set('maxPrice', priceRange.max);
    if (minRating > 0) params.set('minRating', minRating);
    params.set('sort', sortBy);
    params.set('limit', '32');

    fetch(`${API_URL}/api/coshop/products?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        let fetchedProducts = data.products || [];
        if (selectedCategory === 'Holiday Sale') {
          fetchedProducts = fetchedProducts.filter(p => (p.discount && p.discount >= 15));
        }
        setProducts(fetchedProducts);
        setTotalCount(data.total || fetchedProducts.length);
        if (data.facets) setFacets(data.facets);
      })
      .catch((err) => {
        console.error('Product catalog query error:', err);
      })
      .finally(() => setLoading(false));
  }, [submittedQuery, selectedCategory, selectedRetailers, selectedBrand, priceRange, minRating, sortBy, activeView]);

  // Handle Search Submission
  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    setSubmittedQuery(searchQuery.trim());
    setIsSearchFocused(false);
  };

  // Toggle Retailer Checkbox
  const handleToggleRetailer = (retId) => {
    setSelectedRetailers((prev) =>
      prev.includes(retId) ? prev.filter((r) => r !== retId) : [...prev, retId]
    );
  };

  // Wishlist Toggle
  const handleToggleWishlist = (product) => {
    setWishlist((prev) =>
      prev.some((p) => p.id === product.id)
        ? prev.filter((p) => p.id !== product.id)
        : [...prev, product]
    );
  };

  // Add to Shared Cart
  const handleAddToCart = (product, selectedOffer = null) => {
    const itemToAdd = {
      ...product,
      price: selectedOffer ? selectedOffer.price : product.price,
      retailerId: selectedOffer ? selectedOffer.retailerId : product.retailerId,
      retailerName: selectedOffer ? selectedOffer.retailerName : product.retailerName,
      affiliateUrl: selectedOffer ? selectedOffer.affiliateUrl : product.affiliateUrl
    };
    setCartItems((prev) => {
      const key = itemToAdd.slug || itemToAdd.id;
      const found = prev.find((i) => (i.slug || i.id) === key);
      if (found) return prev.map((i) => i === found ? { ...i, quantity: (i.quantity || 1) + 1 } : i);
      return [...prev, { ...itemToAdd, quantity: 1 }];
    });
  };

  // Remove from Cart
  const handleRemoveFromCart = (item) => {
    setCartItems((prev) => prev.filter((p) => (p.slug || p.id) !== (item.slug || item.id)));
  };

  // Reset all active filters
  const handleResetFilters = () => {
    setSelectedRetailers([]);
    setSelectedBrand('all');
    setSelectedCategory('all');
    setSearchQuery('');
    setSubmittedQuery('');
    setPriceRange({ min: 0, max: 1000000 });
    setMinRating(0);
    setSortBy('relevance');
    setActiveNav('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle category selection (syncs top pills with 3D circular showroom)
  const handleSelectCategory = (catId) => {
    const mappedShowroom = PILL_TO_SHOWROOM_CATEGORY[String(catId || '').toLowerCase()];
    if (mappedShowroom) {
      setActiveCuratedCategory(mappedShowroom);
    }
    if (selectedCategory.toLowerCase() === catId.toLowerCase()) {
      setSelectedCategory('all');
    } else {
      setSelectedCategory(catId);
    }
  };

  // Start Shared Shopping Room
  const handleStartSharedRoom = () => {
    const newRoomCode = 'SHOP-' + Math.floor(1000 + Math.random() * 9000);
    const newUrl = `${window.location.pathname}?room=${newRoomCode}&mode=shop`;
    window.history.pushState({ path: newUrl }, '', newUrl);
    setActiveRoomId(newRoomCode);
    setActiveView('room');
  };

  // If in Shared Room Mode, render CoShopRoom
  if (activeView === 'room' && activeRoomId) {
    return (
      <Suspense fallback={null}>
      <CoShopRoom
        roomId={activeRoomId}
        username={currentUsername}
        onLeave={() => {
          window.history.pushState({ path: window.location.pathname }, '', window.location.pathname);
          setActiveRoomId(null);
          setActiveView('discovery');
        }}
      />
      </Suspense>
    );
  }

  // 7 category pills with original CoShop 3D-style SVG artwork
  // (CategoryArt3D) in a changed palette — same size/placement as before.
  const categoriesList = [
    { id: 'Holiday Sale', label: 'Holiday Sale', color: '#dc2626', art: 'holiday-sale', isSpecial: true },
    { id: 'Gifts', label: 'Gifts', color: '#2563eb', art: 'gifts', isSpecial: true },
    { id: 'Beauty', label: 'Beauty', color: '#f59e0b', art: 'beauty' },
    { id: 'Women', label: 'Women', color: '#be185d', art: 'women' },
    { id: 'Men', label: 'Men', color: '#1e40af', art: 'men' },
    { id: 'Family', label: 'Baby & toddler', color: '#0284c7', art: 'baby-toddler' },
    { id: 'Sports', label: 'Sporting goods', color: '#15803d', art: 'sporting' },
    { id: 'Fitness', label: 'Fitness & nutrition', color: '#334155', art: 'fitness' },
    { id: 'food-drinks', label: 'Food & drinks', color: '#a16207', art: 'food-drinks' },
    { id: 'toys-games', label: 'Toys', color: '#7e22ce', art: 'toys-games' },
    { id: 'pet-supplies', label: 'Pet supplies', color: '#0f766e', art: 'pet-supplies' },
    { id: 'Home', label: 'Home', color: '#c2410c', art: 'home' }
  ];

  const quickSearches = [
    'Korean beauty serums and SPF',
    'Nike air max excee running shoes',
    'Apple MacBook Air M2 256GB',
    'ASUS TUF gaming laptop under 80k',
    'Sony wireless noise cancelling earbuds'
  ];

  const activeRetailersList = [
    { id: 'amazon', name: 'Amazon' },
    { id: 'flipkart', name: 'Flipkart' },
    { id: 'myntra', name: 'Myntra' },
    { id: 'ajio', name: 'AJIO' }
  ];

  // Continue browsing products (first 4 products)
  const continueProducts = products.length > 0 ? products.slice(0, 4) : [];

  return (
    <div className="coshop-pixel-root">
      
      {/* ── 1. HEADER (REPLICATE SCREENSHOT 2) ── */}
      <header className="coshop-pixel-header" data-testid="HeaderWrapper">
        <div className="coshop-header-inner">
          
          {/* Top Row: Minimal Logo at Left + Centered Pill Search Bar */}
          <div className="coshop-header-top-row">
            {/* CoShop Brand Logo at Upper-Left */}
            <button
              type="button"
              className="coshop-brand-logo-btn"
              onClick={handleResetFilters}
              title="Return to CoShop Home"
              data-testid="CoShopBrandLogo"
            >
              <span className="coshop-brand-logo-badge">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M16 11V7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7V11M5 9H19L18 21H6L5 9Z" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="12" cy="15" r="1.5" fill="#FFFFFF"/>
                </svg>
              </span>
              <span className="coshop-brand-logo-text">
                Co<span className="coshop-brand-logo-accent">Shop</span>
              </span>
            </button>
            <nav className="coshop-top-links" aria-label="CoShop">
              <button type="button" onClick={() => document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' })}>Explore</button>
              <button type="button" onClick={() => { setSortBy('price-asc'); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>Deals</button>
            </nav>

            {/* Large Centered Pill-Shaped Search Bar */}
            <div className="coshop-search-pill-container" data-testid="home-redesign-search-header">
              <form onSubmit={handleSearchSubmit} className="coshop-search-pill-form">
                <span className="coshop-search-pill-icon">
                  <Search size={18} strokeWidth={2.4} color="#6B7280" />
                </span>

                <input
                  type="text"
                  data-testid="search-input"
                  className="coshop-search-pill-input"
                  placeholder="What are you shopping for today?"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => setTimeout(() => setIsSearchFocused(false), 250)}
                />

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setSubmittedQuery(''); }}
                    className="coshop-search-clear-btn"
                    title="Clear search"
                  >
                    <X size={15} />
                  </button>
                )}

                {/* Right Action Icon: Visual / AI Search */}
                <button
                  type="button"
                  className="coshop-search-action-btn"
                  onClick={() => setIsAiModalOpen(true)}
                  title="Visual search"
                >
                  <Camera size={19} strokeWidth={1.8} color="#4B5563" />
                </button>
                <button type="button" className="coshop-ask-btn" onClick={() => setIsAiModalOpen(true)}>
                  <Sparkles size={15} /> Ask
                </button>
              </form>

              {/* Typeahead Dropdown */}
              {isSearchFocused && (
                <div className="coshop-typeahead-dropdown" data-testid="typeahead-content-container">
                  <div className="coshop-typeahead-header">{searchQuery.trim() ? 'Catalog matches' : 'Popular Searches'}</div>
                  {searchQuery.trim() && searchCatalogProducts(searchQuery).slice(0, 6).map((prod) => (
                    <button
                      key={prod.slug}
                      type="button"
                      className="coshop-typeahead-item"
                      data-testid="coshop-catalog-match"
                      onMouseDown={() => {
                        setSearchQuery(prod.title);
                        setSubmittedQuery(prod.title);
                        setActiveCuratedCategory(prod.category);
                        document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      <Search size={14} color="#888" />
                      <span>{prod.title} · ₹{prod.price.indicativeMin.toLocaleString('en-IN')}–₹{prod.price.indicativeMax.toLocaleString('en-IN')}</span>
                    </button>
                  ))}
                  {searchQuery.trim() && searchCatalogProducts(searchQuery).length === 0 && (
                    <div className="coshop-typeahead-item">No catalog matches for “{searchQuery.trim()}” yet.</div>
                  )}
                  {!searchQuery.trim() && quickSearches.map((qs, i) => (
                    <button
                      key={i}
                      type="button"
                      className="coshop-typeahead-item"
                      onMouseDown={() => {
                        setSearchQuery(qs);
                        setSubmittedQuery(qs);
                      }}
                    >
                      <Search size={14} color="#888" />
                      <span>{qs}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Dummy space right to ensure exact center alignment */}
            <div className="coshop-header-right-actions">
              <button type="button" className="coshop-header-icon-btn" title="Wishlist"
                onClick={() => setIsWishlistModalOpen(true)}>
                <Heart size={19} fill={wishlist.length ? '#111' : 'none'} />
              </button>
              <button type="button" className="coshop-header-icon-btn coshop-header-cart" title="Cart"
                data-testid="coshop-header-cart"
                onClick={() => { setActiveView('cart'); window.scrollTo({ top: 0 }); }}>
                <ShoppingCart size={19} />
                {cartCount > 0 && <span className="coshop-header-cart-badge">{cartCount}</span>}
              </button>
              {(profile?.role === 'admin' || user?.role === 'admin' || profile?.isAdmin === true || user?.isAdmin === true) && (
              <button
                type="button"
                onClick={() => {
                  window.history.pushState({}, '', '/admin');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="coshop-admin-publish-btn"
                title="Admin Ingestor: Publish Products & Scrape Links"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'rgba(34, 197, 94, 0.12)',
                  border: '1px solid rgba(34, 197, 94, 0.3)',
                  borderRadius: '20px',
                  padding: '6px 14px',
                  color: '#22c55e',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <PackagePlus size={14} /> Publish Items
              </button>
              )}
            </div>
          </div>

          {/* Category Navigation Horizontally Below Search Bar */}
          <nav className="coshop-category-nav-bar" aria-label="Product Categories" data-testid="shelf-section">
            <div className="coshop-category-track">
              {categoriesList.map((cat, idx) => {
                const isSelected = selectedCategory.toLowerCase() === cat.id.toLowerCase();
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`coshop-category-item-btn coshop-plain-pill ${isSelected ? 'active' : ''}`}
                    data-carousel-index={idx}
                    data-hover-ready="true"
                  >
                    <div className="coshop-pill-media-wrap">
                      <div className={`coshop-pill-circle ${cat.isSpecial ? 'is-special' : ''}`} style={{ backgroundColor: cat.color }}>
                        <div className="coshop-pill-rest-crop">
                          <CategoryArt3D id={cat.art} className="coshop-pill-rest-art" />
                        </div>
                      </div>
                      <CategoryArt3D id={cat.art} className="coshop-pill-pop-art" />
                    </div>
                    <span className="coshop-cat-label">{cat.label}</span>
                  </button>
                );
              })}

              {/* 4-square Grid Icon Button */}
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`coshop-category-grid-btn ${selectedCategory === 'all' ? 'active' : ''}`}
                title="View all categories"
                data-testid="view-all-link"
              >
                <LayoutGrid size={18} strokeWidth={2.4} />
              </button>
            </div>
          </nav>


        </div>
      </header>

      {/* ── 2. LEFT FLOATING SIDEBAR — EXACT REFERENCE REPLICATION ── */}
      <aside className="coshop-left-nav-rail" aria-label="CoShop Navigation Rail">
        {/* Top 5 Primary Navigation Icons Pill Container */}
        <div className="coshop-left-primary-pill" data-testid="HeaderLinkGroup">
          
          {/* 1. Home — filled house icon */}
          <button
            type="button"
            className={`coshop-rail-icon-btn ${activeNav === 'home' && activeView === 'discovery' ? 'active-icon' : ''}`}
            onClick={() => {
              setActiveNav('home');
              setActiveView('discovery');
              window.scrollTo({ top: 0, behavior: 'instant' });
              handleResetFilters();
            }}
            title="Discovery Feed"
            data-testid="HeaderLink-Home"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M11.2335 1.58334C11.6668 1.25835 12.3335 1.25835 12.7668 1.58334L20.8668 7.65834C21.5752 8.18974 21.9893 9.02341 21.9893 9.90795V19.4674C21.9893 21.1352 20.6371 22.4874 18.9693 22.4874H15.6985C15.1462 22.4874 14.6985 22.0397 14.6985 21.4874V15.7731C14.6985 15.2208 14.2508 14.7731 13.6985 14.7731H10.3015C9.74921 14.7731 9.30149 15.2208 9.30149 15.7731V21.4874C9.30149 22.0397 8.85377 22.4874 8.30149 22.4874H5.03067C3.36285 22.4874 2.01067 21.1352 2.01067 19.4674V9.90795C2.01067 9.02341 2.42479 8.18974 3.13317 7.65834L11.2335 1.58334Z" />
            </svg>
          </button>

          {/* 2. Categories — four-square grid icon */}
          <button
            type="button"
            className={`coshop-rail-icon-btn ${activeNav === 'categories' ? 'active-icon' : ''}`}
            onClick={() => {
              setActiveNav('categories');
              if (activeView === 'product') {
                document.querySelector('.coshop-pdp-catalog-section')?.scrollIntoView({ behavior: 'smooth' });
              } else {
                setActiveView('discovery');
                setTimeout(() => {
                  document.querySelector('.coshop-categories-grid-section')?.scrollIntoView({ behavior: 'smooth' });
                }, 100);
              }
            }}
            title="Explore All Categories"
            data-testid="HeaderLink-Ontdekken"
          >
            <LayoutGrid size={20} strokeWidth={2.4} />
          </button>

          {/* 3. Shopping cart — real-time product thumbnail with counter badge inside active circle */}
          <button
            type="button"
            className={`coshop-rail-icon-btn ${activeNav === 'cart' || activeView === 'cart' ? 'active-circle' : ''} ${isCartBouncing ? 'coshop-cart-bounce' : ''}`}
            onClick={() => {
              setActiveNav('cart');
              setActiveView('cart');
              window.scrollTo({ top: 0, behavior: 'instant' });
            }}
            title="Your Cart"
            data-testid="cart-indicator"
          >
            <div className="coshop-cart-thumb-box">
              <img
                src={latestCartThumbnail || '/coshop/products/cart_lskd_item.png'}
                alt="Product in cart"
                className="coshop-cart-inner-thumb"
              />
              <span className="coshop-cart-count-badge">
                {cartCount}
              </span>
            </div>
          </button>

          {/* 4. Deals — tag icon */}
          <button
            type="button"
            className={`coshop-rail-icon-btn ${activeNav === 'deals' || sortBy === 'discount' ? 'active-icon' : ''}`}
            onClick={() => {
              setActiveNav('deals');
              setActiveView('discovery');
              setSortBy(prev => prev === 'discount' ? 'relevance' : 'discount');
            }}
            title="Deals"
            data-testid="HeaderLink-Deals"
          >
            <Tag size={19} strokeWidth={2.2} />
          </button>

          {/* 5. Shopping bag — bag icon */}
          <button
            type="button"
            className={`coshop-rail-icon-btn ${activeNav === 'bag' || isBagModalOpen ? 'active-icon' : ''}`}
            onClick={() => {
              setActiveNav('bag');
              setIsBagModalOpen(true);
            }}
            title="Saved Orders & Bag"
            data-testid="HeaderLink-Bag"
          >
            <ShoppingBag size={19} strokeWidth={2.2} />
          </button>
        </div>

        {/* Bottom Separate Floating Pill: Wishlist & Real User Profile Avatar */}
        <div className="coshop-left-bottom-pill">
          {/* Wishlist / Heart Icon */}
          <button
            type="button"
            className={`coshop-rail-icon-btn ${activeNav === 'wishlist' || isWishlistModalOpen ? 'active-icon' : ''}`}
            onClick={() => {
              setActiveNav('wishlist');
              setIsWishlistModalOpen(true);
            }}
            title="Saved Wishlist"
            data-testid="favorites-icon-link"
          >
            <Heart
              size={19}
              strokeWidth={2.2}
              fill={wishlist.length > 0 ? '#739F20' : 'none'}
              color={wishlist.length > 0 ? '#739F20' : 'currentColor'}
            />
            {wishlist.length > 0 && (
              <span className="coshop-wishlist-count-badge">{wishlist.length}</span>
            )}
          </button>

          {/* Real User Profile Avatar (CoTogether User - No "YM" Text) */}
          <div style={{ position: 'relative' }}>
          {showUserDropdown && (
            <div style={{
              position: 'absolute',
              bottom: '52px',
              left: '0',
              zIndex: 9999,
              background: 'rgba(18, 18, 24, 0.95)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '16px',
              padding: '16px',
              width: '220px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.6)',
              backdropFilter: 'blur(20px)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              color: '#ffffff'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, overflow: 'hidden', flexShrink: 0 }}>
                  {profile?.avatarConfig ? (
                    <CogetherAvatarRenderer avatarConfig={profile.avatarConfig} size={36} showBackdrop={false} />
                  ) : (
                    (currentUsername || 'G')[0].toUpperCase()
                  )}
                </div>
                <div style={{ overflow: 'hidden' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentUsername}</div>
                  <div style={{ fontSize: '11px', color: '#9ca3af', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user && !user.isGuest
                      ? `@${profile?.username || 'member'} · ${user?.status || 'Verified'}`
                      : `Guest Preview${guestRemainingSeconds != null ? ` · ${Math.floor(guestRemainingSeconds / 60)}:${String(guestRemainingSeconds % 60).padStart(2, '0')}` : ''}`}
                  </div>
                </div>
              </div>
              <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '4px 0' }} />
              {user && !user.isGuest ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      if (onOpenProfile) onOpenProfile();
                      
                    }}
                    style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', color: '#ffffff', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                  >
                    Profile, Avatar &amp; Delete Account
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (logout) await logout();
                    }}
                    style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#f87171', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      if (onOpenAuth) onOpenAuth('signin');
                      else { window.history.pushState({coGetherIndex:(window.history.state?.coGetherIndex||0)+1},'', '/login'); window.dispatchEvent(new PopStateEvent('popstate',{state:window.history.state})); }
                    }}
                    style={{ background: '#10b981', border: 'none', color: '#ffffff', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      if (onOpenAuth) onOpenAuth('signup');
                      else { window.history.pushState({coGetherIndex:(window.history.state?.coGetherIndex||0)+1},'', '/signup'); window.dispatchEvent(new PopStateEvent('popstate',{state:window.history.state})); }
                    }}
                    style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: '#ffffff', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Sign Up
                  </button>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            className="coshop-rail-avatar-btn"
            title={`Account: ${currentUsername}`}
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            data-testid="sign-in-button"
          >
            {profile?.avatarConfig ? (
              <CogetherAvatarRenderer avatarConfig={profile.avatarConfig} size={38} showBackdrop={false} />
            ) : (
              <img
                src={profile?.avatar || '/assets/cinema/cowatch_user_avatar.png'}
                alt={currentUsername}
                className="coshop-real-avatar-img"
              />
            )}
            <span className="coshop-avatar-online-dot" />
          </button>
          </div>
        </div>
      </aside>

      {/* ── 2A. SMART CART FIRST — the new CoShop landing top ──
           Owner feedback: smart cart was buried below showroom/Continue/
           categories, so the landing looked unchanged. Hero + panel now
           render first, above the 3D showroom. Less text, more benefit. */}
      {activeView === 'discovery' && (
        <section className="coshop-sale-hero" data-testid="coshop-smart-hero" aria-label="Sale">
          <div className="coshop-sale-hero-main">
            <div className="coshop-sale-scene" aria-hidden="true">
              <img className="coshop-sale-float f1" src="/coshop/products/glow-serum-propolis-niacinamide-1-front.webp" alt="" />
              <img className="coshop-sale-float f2" src="/coshop/products/packshot_women_heels.jpg" alt="" />
              <img className="coshop-sale-float f3" src="/coshop/products/Tomato_Candle_Front_8oz_35c207ac-da46-47bc-91c4-c545072c0e88.png" alt="" />
              <img className="coshop-sale-float f4" src="/coshop/products/packshot_jbl_obsidian.jpg" alt="" />
            </div>
            <h1>Big sale,<br />smart cart.</h1>
            <p>Pay less — one cart, split across stores + your coupons.</p>
            <div className="coshop-smart-hero-ctas">
              <button type="button" className="coshop-sale-shop-btn"
                onClick={() => document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' })}>
                Shop now
              </button>
              <button type="button" className="coshop-smart-cta-ghost" onClick={handleStartSharedRoom}>
                <Users size={16} /> Shop with friends
              </button>
              <span className="coshop-smart-cart-count"><ShoppingCart size={15} /> {cartCount} in cart</span>
            </div>
            <span className="coshop-sale-dots" aria-hidden="true"><i className="on" /><i /></span>
          </div>
          <div className="coshop-sale-side">
            {[
              { brand: 'Beauty of Joseon', img: '/coshop/products/glow-serum-propolis-niacinamide-1-front.webp', price: '₹1,350.00', cat: 'beauty' },
              { brand: 'Studio Maison', img: '/coshop/products/packshot_women_heels.jpg', price: '₹12,400.00', cat: 'women' },
              { brand: 'COS Menswear', img: '/coshop/products/packshot_men_jacket.jpg', price: '₹16,800.00', cat: 'men' },
              { brand: 'JBL Audio', img: '/coshop/products/packshot_jbl_obsidian.jpg', price: '₹19,999.00', cat: 'electronics' }
            ].map((c) => (
              <button key={c.brand} type="button" className="coshop-sale-pick"
                onClick={() => { setActiveCuratedCategory(c.cat); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>
                <img src={c.img} alt={c.brand} loading="lazy" />
                <span className="coshop-sale-pick-price">{c.price}</span>
              </button>
            ))}
            <div className="coshop-sale-pick-brand">Trending picks</div>
          </div>
          <button type="button" className="coshop-sale-fashion"
            onClick={() => { setActiveCuratedCategory('women'); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>
            <img src="/coshop/products/SU26-RTW-CamiSlipDress_lavenderwhite_01.jpg" alt="Polished fits" loading="lazy" />
            <span><strong>Polished fits</strong><small>Silk, linen &amp; evening wear.</small></span>
          </button>
        </section>
      )}

      {/* ── 2B. FULL-WIDTH 3D CIRCULAR SHOWROOM & CATEGORY SCROLLER ── */}
      {activeView === 'discovery' && !showroomMounted && (
        <section className="coshop-showroom-fullbleed" data-testid="banner-carousel-section" aria-label="CoShop 3D Architectural House">
          <div className="coshop-showroom-viewport" />
        </section>
      )}
      {activeView === 'discovery' && showroomMounted && (
        <Suspense fallback={(
          <section className="coshop-showroom-fullbleed" data-testid="banner-carousel-section" aria-label="CoShop 3D Architectural House">
            <div className="coshop-showroom-viewport" />
          </section>
        )}>
        <CoShopCircularShowroom
          activeCategory={activeCuratedCategory}
          onSelectCategory={(catId) => setActiveCuratedCategory(catId)}
          onExploreCategory={(room) => {
            setActiveCuratedCategory(room.id);
            document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onViewProduct={openProductDetailPage}
          onAddToCart={(prod) => {
            const numericPrice = parseMoney(prod.price);
            handleAddToCart({
              ...prod,
              title: prod.title || prod.name,
              price: numericPrice,
              retailerName: prod.store || prod.retailer || prod.brand
            });
            setCartCount((c) => c + 1);
            setLatestCartThumbnail(prod.image || '/coshop/products/lskd_thumb_1.png');
            setIsCartBouncing(true);
            setTimeout(() => setIsCartBouncing(false), 650);
          }}
          liveProducts={products}
        />
        </Suspense>
      )}

      {/* ── 3. MAIN CONTENT CONTAINER ── */}
      <main className="coshop-content-viewport" data-id="content-wrapper-root">

        {activeView === 'product' ? (
          <Suspense fallback={null}>
          <ProductDetailPage
            product={viewingProduct}
            onAddToCart={(prod) => {
              handleAddToCart(prod);
              setTimeout(() => {
                setCartCount((c) => c + 1);
                setLatestCartThumbnail(prod.thumbnail || '/coshop/products/lskd_thumb_1.png');
                setIsCartBouncing(true);
                setTimeout(() => setIsCartBouncing(false), 650);
              }, 750);
            }}
            onSelectProduct={(p) => openProductDetailPage(p)}
            isWishlisted={wishlist.some((w) => w.id === viewingProduct.id)}
            onToggleWishlist={handleToggleWishlist}
            onBack={() => setActiveView('discovery')}
          />
          </Suspense>
        ) : activeView === 'cart' ? (
          <Suspense fallback={null}>
          <FullCartPage
            cartGroups={Object.values(cartItems.reduce((acc, item) => {
              const store = item.merchant?.name || item.retailerName || 'Amazon India';
              acc[store] = acc[store] || { storeId: store, storeName: store, storeRating: '', storeLogo: store[0], items: [] };
              acc[store].items.push({ id: item.slug || item.id, title: item.title, variant: item.retailerName || '',
                price: item.price?.indicativeMin ?? item.indicativeMin ?? (typeof item.price === 'number' ? item.price : 0),
                currency: '₹', quantity: item.quantity || 1, thumbnail: item.thumbnail || item.image || '/coshop/products/lskd_thumb_1.png' });
              return acc;
            }, {}))}
            onCheckoutGroup={(groupOrStore) => {
              const targetUrl = groupOrStore?.checkoutUrl || groupOrStore?.items?.[0]?.productUrl;
              if (targetUrl) {
                window.open(targetUrl, '_blank', 'noopener,noreferrer');
              } else {
                setActiveView('discovery');
              }
            }}
            onAddRecommendation={(rec) => {
              setCartCount((c) => c + 1);
              setLatestCartThumbnail(rec.thumbnail);
              setIsCartBouncing(true);
              setTimeout(() => setIsCartBouncing(false), 650);
            }}
          />
          </Suspense>
        ) : (
          <>
        {/* ── 4. SHOPPING CONTENT (REPLICATE SCREENSHOT 2) ── */}

        {/* Section 4A: Continue Browsing (Horizontal Product Row from Screenshot 2) */}
        {continueProducts.length > 0 && (
          <section className="coshop-continue-section">
            <div className="coshop-section-title-wrap">
              <h2 className="coshop-section-main-title">Continue</h2>
            </div>

            <div className="coshop-continue-horizontal-scroll">
              {continueProducts.map((p) => (
                <div
                  key={p.id}
                  className="coshop-continue-product-card"
                  onClick={() => openProductDetailPage({ ...p, image: p.thumbnail, sizes: p.sizeOptions, colour: p.colorOptions?.[0] })}
                >
                  <div className="coshop-continue-img-frame">
                    <img src={p.thumbnail} alt={p.title} loading="lazy" />
                    <span className="coshop-continue-retailer-tag">{p.retailerName}</span>
                  </div>
                  <div className="coshop-continue-details">
                    <span className="coshop-continue-brand-text">{p.brand}</span>
                    <h4 className="coshop-continue-title-text" title={p.title}>{p.title}</h4>
                    <div className="coshop-continue-price-line">
                      <span className="coshop-continue-price-current">₹{p.price.toLocaleString('en-IN')}</span>
                      {p.originalPrice > p.price && (
                        <span className="coshop-continue-price-orig">₹{p.originalPrice.toLocaleString('en-IN')}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── 4B. CATEGORIES 2x5 GRID SECTION (EXACT REPLICA OF REFERENCE SCREENSHOTS 2, 3, 4) ── */}
        <section className="coshop-categories-grid-section" data-testid="categories-grid-section">
          <div className="coshop-section-title-wrap">
            <h2 className="coshop-categories-heading">
              <span>Categories</span>
              <ChevronRight size={20} className="coshop-heading-arrow" />
            </h2>
          </div>

          <div className="coshop-categories-grid">
            {[
              { id: 'beauty', name: 'Beauty', color: '#d97706' },
              { id: 'women', name: 'Women', color: '#be185d' },
              { id: 'men', name: 'Men', color: '#1e40af' },
              { id: 'home', name: 'Home', color: '#c2410c' },
              { id: 'fitness', name: 'Fitness & nutrition', color: '#334155' },
              { id: 'baby-toddler', name: 'Baby & toddler', color: '#0284c7' },
              { id: 'sporting', name: 'Sporting goods', color: '#15803d' },
              { id: 'food-drinks', name: 'Food & drinks', color: '#a16207' },
              { id: 'toys-games', name: 'Toys & games', color: '#7e22ce' },
              { id: 'pet-supplies', name: 'Pet supplies', color: '#0f766e' }
            ].map((cat) => (
              <div
                key={cat.id}
                className="coshop-cat-grid-card"
                data-category={cat.id}
                data-hover-art="true"
                style={{ backgroundColor: cat.color }}
                onClick={() => {
                  setActiveCuratedCategory(cat.id);
                  document.querySelector('[data-testid="banner-carousel-section"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <span className="coshop-cat-grid-label">{cat.name}</span>
                <div className="coshop-cat-art-clip">
                  <div className="coshop-cat-art-inner">
                    <CategoryArt3D id={cat.id} title={cat.name} className="coshop-cat-art-svg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── 4C. CURATED CATALOG (honest affiliate catalog, catalog.js) ──
             Typing in search filters the catalog live across categories;
             otherwise the active category's picks show. Prices are
             indicative ranges, never live; no ratings are shown because
             CoShop has no review data. "View deal" resolves /go/<slug>. */}
        {(() => {
          const q = searchQuery.trim().toLowerCase();
          const catList = SHOWROOM_CATEGORIES;
          const activeIdx = Math.max(0, catList.findIndex((c) => c.id === activeCuratedCategory));
          const activeCat = catList[activeIdx] || catList[0];
          const allInCat = filterProducts({ query: searchQuery, category: activeCat.id });
          const stores = ['all', ...new Set(allInCat.map((p) => p.retailerName))];
          const items = filterProducts({ query: searchQuery, category: activeCat.id, store: storeFilter, priceBand, sort: sortBy });
          const floatImg = (STOREFRONT_PRODUCTS.find((p) => p.category === activeCat.id) || {}).image;
          return (
        <section id="coshop-curated-products" className="coshop-storefront">
          {/* Huge category title, neighbours grey, floating 3D product */}
          <div className="coshop-huge-title" data-testid="coshop-huge-title">
            {catList.map((c, i) => (
              <button key={c.id} type="button"
                className={c.id === activeCat.id ? 'on' : ''}
                style={{ order: (i - activeIdx + catList.length) % catList.length }}
                onClick={() => { setActiveCuratedCategory(c.id); setStoreFilter('all'); }}>
                {c.label}
              </button>
            ))}
            {floatImg && <img className="coshop-huge-float" src={floatImg} alt="" aria-hidden="true" />}
          </div>

          {/* Filters */}
          <div className="coshop-filter-bar" data-testid="coshop-filters">
            <span className="coshop-filter-label"><SlidersHorizontal size={15} /> Filters</span>
            {stores.map((st) => (
              <button key={st} type="button" className={storeFilter === st ? 'on' : ''}
                onClick={() => setStoreFilter(st)}>{st === 'all' ? 'All stores' : st}</button>
            ))}
            <span className="coshop-filter-sep" />
            {[['all', 'Any price'], ['u1k', 'Under ₹1,000'], ['1-5k', '₹1,000–5,000'], ['5k+', '₹5,000+']].map(([id, label]) => (
              <button key={id} type="button" className={priceBand === id ? 'on' : ''}
                onClick={() => setPriceBand(id)}>{label}</button>
            ))}
            <select aria-label="Sort products" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="relevance">Featured</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </div>

          <div className="coshop-product-grid">
            {items.map((prod) => (
              <article key={prod.id} className="coshop-shop-card" data-testid="coshop-catalog-card"
                onClick={() => openProductDetailPage(prod)}>
                <div className="coshop-shop-card-img">
                  <img src={prod.image} alt={prod.title} loading="lazy" />
                  <button type="button" className="coshop-shop-heart" aria-label="Save to wishlist"
                    onClick={(e) => { e.stopPropagation(); handleToggleWishlist(prod); }}>
                    <Heart size={16} fill={wishlist.some((w) => w.id === prod.id) ? '#111' : 'none'} />
                  </button>
                </div>
                <div className="coshop-shop-card-info">
                  <span className="coshop-shop-brand">{prod.brand}</span>
                  <h3 title={prod.title}>{prod.title}</h3>
                  <span className="coshop-shop-stars" aria-label={prod.rating ? `Rated ${prod.rating}` : 'Curated pick'}>
                    {[1,2,3,4,5].map((n) => (
                      <Star key={n} size={13} fill={prod.rating && n <= Math.round(prod.rating) ? '#111' : 'none'} color="#111" />
                    ))}
                    <em>{prod.rating ? `${prod.rating}${prod.reviewCount ? ` (${prod.reviewCount})` : ''}` : 'Curated'}</em>
                  </span>
                  <div className="coshop-shop-price-row">
                    <strong>{fmtMoney(prod.priceValue)}</strong>
                    <span>{prod.retailerName}</span>
                  </div>
                  <button type="button" className="coshop-shop-add" data-testid="coshop-add-cart-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddToCart({ ...prod, price: prod.priceValue, slug: prod.id });
                      setLatestCartThumbnail(prod.image);
                      setIsCartBouncing(true);
                      setTimeout(() => setIsCartBouncing(false), 650);
                    }}>
                    <ShoppingCart size={15} /> Add to cart
                  </button>
                </div>
              </article>
            ))}
            {items.length === 0 && (
              <p className="coshop-shop-empty" data-testid="coshop-catalog-empty">
                Nothing here yet — try another category or clear filters.
              </p>
            )}
          </div>
        </section>
          );
        })()}

        {/* Smart Cart: split + coupons + duo, right under the picks */}
        <Suspense fallback={null}>
          <SmartShopPanel cartItems={cartItems} onRemoveItem={handleRemoveFromCart}
            onStartRoom={handleStartSharedRoom}
            onBrowse={() => document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' })} />
        </Suspense>


        {/* ── 4E. CURATED DEPARTMENT SECTION: HOME > (EXACT REPLICA OF SCREENSHOT 5) ── */}
        <section className="coshop-department-section" data-testid="department-home-section">
          <div className="coshop-section-title-wrap">
            <h2 className="coshop-department-heading">
              <span>Home</span>
              <ChevronRight size={20} className="coshop-heading-arrow" />
            </h2>
          </div>

          <div className="coshop-department-editorial-grid">
            <div className="coshop-editorial-card large">
              <img src="/coshop/editorial/Home.jpeg" alt="Flamingo Estate Home" loading="lazy" />
              <div className="coshop-editorial-overlay">
                <span className="coshop-editorial-tag">Flamingo Estate</span>
                <h3>Pure Botanical Essentials For The Sanctuary</h3>
              </div>
            </div>
            <div className="coshop-editorial-card">
              <img src="/coshop/editorial/TASCHEN_DALI.jpeg" alt="TASCHEN Dali" loading="lazy" />
              <div className="coshop-editorial-overlay">
                <span className="coshop-editorial-tag">TASCHEN Books</span>
                <h3>Salvador Dali — The Definitive Hardcover Paintings</h3>
              </div>
            </div>
            <div className="coshop-editorial-card">
              <img src="/coshop/editorial/COVER_RUG.jpeg" alt="Revival Rugs" loading="lazy" />
              <div className="coshop-editorial-overlay">
                <span className="coshop-editorial-tag">Revival Rugs</span>
                <h3>Handcrafted Vintage Wool Area Rugs</h3>
              </div>
            </div>
          </div>
        </section>

        {/* ── 5. FOOTER ── */}
        <footer className="coshop-footer" data-testid="footer-next">
          <div className="coshop-footer-inner">
            {/* Quick Link Columns */}
            <div className="coshop-footer-cols">
              <div className="coshop-footer-col">
                <span className="coshop-footer-col-title">Features</span>
                <span className="coshop-footer-link">Multi-Store Search</span>
                <span className="coshop-footer-link">Indicative Price Ranges</span>
                <span className="coshop-footer-link">Party Shopping Rooms</span>
                <span className="coshop-footer-link">AI Shopping Assistant</span>
                <span className="coshop-footer-link">Shared Group Cart</span>
              </div>

              <div className="coshop-footer-col">
                <span className="coshop-footer-col-title">Supported Stores</span>
                <span className="coshop-footer-link">Amazon India</span>
                <span className="coshop-footer-link">Flipkart</span>
                <span className="coshop-footer-link">Myntra</span>
                <span className="coshop-footer-link">AJIO</span>
                <span className="coshop-footer-link">Nykaa</span>
              </div>

              <div className="coshop-footer-col">
                <span className="coshop-footer-col-title">CoGether Suite</span>
                <span className="coshop-footer-link">CoWatch Cinema</span>
                <span className="coshop-footer-link">CoPlay Games Arena</span>
                <span className="coshop-footer-link">CoStudy Focus Lounge</span>
                <span className="coshop-footer-link">Universal Video Call</span>
              </div>

              <div className="coshop-footer-col">
                <span className="coshop-footer-col-title">Trust & Legal</span>
                <a className="coshop-footer-link" href="/privacy" onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/privacy'); window.dispatchEvent(new PopStateEvent('popstate')); }}>Privacy Policy</a>
                <a className="coshop-footer-link" href="/terms" onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/terms'); window.dispatchEvent(new PopStateEvent('popstate')); }}>Terms of Service</a>
                <a className="coshop-footer-link" href="/dashboard" onClick={(e) => { e.preventDefault(); if (onOpenProfile) onOpenProfile(); }}>Member Card</a>
                <a className="coshop-footer-link" href="https://github.com/Jeevan-88/CoGether" target="_blank" rel="noopener noreferrer">Open Architecture</a>
              </div>
            </div>
          </div>

          {/* Sub-Footer */}
          <p className="coshop-footer-disclosure">{AFFILIATE_DISCLOSURE}</p>
          <div className="coshop-sub-footer" data-testid="sub-footer-next">
            <span>© 2026 CoGether. All rights reserved.</span>
            <span>
              Real-time shared cart and collaborative live shopping experience.
            </span>
          </div>
        </footer>
        </>
      )}

      </main>

      {/* ── TRANSLUCENT FLOATING BOTTOM SEARCH BAR (REVEALED AFTER SCROLLING PAST HEADER) ── */}
      <div className={`coshop-translucent-search-pill-wrap ${showBottomSearchPill ? 'is-visible' : ''}`} data-testid="translucent-bottom-search-pill">
        <form onSubmit={handleSearchSubmit} className="coshop-translucent-search-form">
          <input
            type="text"
            data-testid="bottom-search-input"
            className="coshop-translucent-search-input"
            placeholder="What are you shopping for today?"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button
            type="submit"
            className="coshop-translucent-search-btn"
            aria-label="Submit search"
          >
            <ArrowRight size={18} strokeWidth={2.4} />
          </button>
        </form>
      </div>

      {/* ── /go/<slug> resolution panel: disclosure + honest link state ── */}
      {goSlug && (() => {
        const resolved = resolveGoLink(goSlug);
        return (
          <div
            role="dialog" aria-modal="true" data-testid="coshop-go-panel"
            style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
            onClick={() => setGoSlug(null)}
          >
            <div
              style={{ background: '#fff', color: '#111', borderRadius: '16px', maxWidth: '480px', width: '100%', padding: '22px', boxShadow: '0 20px 60px rgba(0,0,0,0.35)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ margin: '0 0 8px' }}>
                {resolved.product ? resolved.product.title : 'Link not found'}
              </h3>
              {resolved.product && (
                <p style={{ margin: '0 0 8px', fontWeight: 700 }}>
                  ₹{resolved.product.price.indicativeMin.toLocaleString('en-IN')}–₹{resolved.product.price.indicativeMax.toLocaleString('en-IN')}
                </p>
              )}
              <p data-testid="coshop-go-status" style={{ lineHeight: 1.5 }}>
                {goServerStatus?.status === 'ready' ? goServerStatus.message : resolved.message}
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
                {goServerStatus?.status === 'ready' && resolved.product && (
                  <a href={`${API_URL}/go/${resolved.product.slug}?p=catalog`} target="_blank" rel={AFFILIATE_LINK_REL}
                     data-testid="coshop-go-affiliate-link"
                     style={{ background: '#111', color: '#fff', padding: '10px 16px', borderRadius: '999px', fontWeight: 700, textDecoration: 'none' }}>
                    Continue to {resolved.product.merchant.name} ↗
                  </a>
                )}
                {goServerStatus?.status !== 'ready' && resolved.status === 'ready' && (
                  <a href={resolved.href} target="_blank" rel={AFFILIATE_LINK_REL}
                     style={{ background: '#111', color: '#fff', padding: '10px 16px', borderRadius: '999px', fontWeight: 700, textDecoration: 'none' }}>
                    Continue to {resolved.product.merchant.name} ↗
                  </a>
                )}
                {goServerStatus?.status !== 'ready' && resolved.status === 'not-active' && resolved.plainMerchantUrl && (
                  <a href={resolved.plainMerchantUrl} target="_blank" rel="noopener noreferrer"
                     data-testid="coshop-go-plain-link"
                     style={{ background: '#111', color: '#fff', padding: '10px 16px', borderRadius: '999px', fontWeight: 700, textDecoration: 'none' }}>
                    Buy on {resolved.product.merchant.name} ↗
                  </a>
                )}
                <button type="button" onClick={() => setGoSlug(null)}
                        style={{ background: 'transparent', border: '1px solid #ccc', padding: '10px 16px', borderRadius: '999px', fontWeight: 700, cursor: 'pointer' }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── 6. MODALS & DRAWERS ── */}
      {selectedProduct && (
        <Suspense fallback={null}>
        <ProductDetailModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          isWishlisted={wishlist.some((w) => w.id === selectedProduct.id)}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
        />
        </Suspense>
      )}

      {/* Shared Cart Drawer (Accessible via Navigation Icon 3) */}
      {isCartOpen && (
      <Suspense fallback={null}>
      <SharedCartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={() => setCartItems([])}
      />
      </Suspense>
      )}

      {/* AI Assistant Modal */}
      {isAiModalOpen && (
      <Suspense fallback={null}>
      <AIShoppingAssistantModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        onSelectProduct={(p) => {
          setIsAiModalOpen(false);
          setSelectedProduct(p);
        }}
      />
      </Suspense>
      )}

      {/* Filter Sidebar Drawer */}
      {isFilterDrawerOpen && (
      <Suspense fallback={null}>
      <FilterSidebar
        isOpenMobile={isFilterDrawerOpen}
        onCloseMobile={() => setIsFilterDrawerOpen(false)}
        facets={facets}
        selectedRetailers={selectedRetailers}
        onToggleRetailer={handleToggleRetailer}
        selectedBrand={selectedBrand}
        onSelectBrand={setSelectedBrand}
        priceRange={priceRange}
        onChangePriceRange={(min, max) => setPriceRange({ min, max })}
        minRating={minRating}
        onChangeRating={setMinRating}
        onResetFilters={handleResetFilters}
      />
      </Suspense>
      )}

      {/* Shopping Bag / Orders Drawer (Accessible via Navigation Icon 5) */}
      {isBagModalOpen && (
        <div className="coshop-modal-backdrop" onClick={() => setIsBagModalOpen(false)}>
          <div className="coshop-side-drawer-card" onClick={(e) => e.stopPropagation()}>
            <div className="coshop-drawer-header">
              <div className="coshop-drawer-title-row">
                <ShoppingBag size={20} color="#739F20" />
                <h3>My Shopping Bag & Orders</h3>
              </div>
              <button type="button" className="coshop-drawer-close-btn" onClick={() => setIsBagModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="coshop-drawer-body">
              <div className="coshop-bag-summary-banner">
                <Package size={22} color="#739F20" />
                <div>
                  <h4>Universal Order Tracker</h4>
                  <p>All active orders from Amazon, Flipkart, Myntra, and AJIO in one unified feed.</p>
                </div>
              </div>
              <div className="coshop-drawer-items-list">
                {cartItems.map((item, idx) => (
                  <div key={idx} className="coshop-drawer-item-row">
                    <img src={item.thumbnail} alt={item.title} className="coshop-drawer-thumb" />
                    <div className="coshop-drawer-item-info">
                      <span className="coshop-drawer-store-badge">{item.retailerName}</span>
                      <h5>{item.title}</h5>
                      <span className="coshop-drawer-price">₹{item.price?.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="coshop-drawer-footer">
              <button
                type="button"
                className="coshop-drawer-primary-btn"
                onClick={() => {
                  setIsBagModalOpen(false);
                  setIsCartOpen(true);
                }}
              >
                Proceed to Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wishlist Modal (Accessible via Bottom Heart Icon) */}
      {isWishlistModalOpen && (
        <div className="coshop-modal-backdrop" onClick={() => setIsWishlistModalOpen(false)}>
          <div className="coshop-side-drawer-card" onClick={(e) => e.stopPropagation()}>
            <div className="coshop-drawer-header">
              <div className="coshop-drawer-title-row">
                <Heart size={20} fill="#739F20" color="#739F20" />
                <h3>Saved Wishlist ({wishlist.length})</h3>
              </div>
              <button type="button" className="coshop-drawer-close-btn" onClick={() => setIsWishlistModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="coshop-drawer-body">
              {wishlist.length === 0 ? (
                <div className="coshop-drawer-empty">
                  <Heart size={44} color="#DDD" />
                  <h4>Your wishlist is empty</h4>
                  <p>Tap the heart icon on any product to save it across stores.</p>
                </div>
              ) : (
                <div className="coshop-drawer-items-list">
                  {wishlist.map((item) => (
                    <div key={item.id} className="coshop-drawer-item-row">
                      <img src={item.thumbnail} alt={item.title} className="coshop-drawer-thumb" />
                      <div className="coshop-drawer-item-info">
                        <span className="coshop-drawer-store-badge">{item.retailerName}</span>
                        <h5>{item.title}</h5>
                        <span className="coshop-drawer-price">₹{item.price?.toLocaleString('en-IN')}</span>
                      </div>
                      <button
                        type="button"
                        className="coshop-drawer-remove-btn"
                        onClick={() => handleToggleWishlist(item)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
