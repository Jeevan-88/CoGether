import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { 
  Search, Sparkles, ShoppingBag, Heart, Users, Filter, 
  ArrowRight, Check, Star, ChevronRight, X, Compass, LayoutGrid, SlidersHorizontal, RotateCcw,
  Tag, Play, Camera, Home, ShoppingCart, Gift, Flame, Package, PackagePlus, ExternalLink, Menu, User,
  Shirt, Armchair, Dumbbell, Baby, Trophy, UtensilsCrossed, Gamepad2, PawPrint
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
const CategoryModels3D = lazy(() => import('./components/CategoryModels3D.jsx'));
import CogetherAvatarRenderer from '../auth/CogetherAvatarRenderer.jsx';
import { useAuth } from '../../core/AuthContext.jsx';
import { API_URL } from '../../config/api.js';
import { curatedCategoryData } from './curatedData.js';
import { AFFILIATE_DISCLOSURE, AFFILIATE_LINK_REL } from './affiliate.js';
import { searchCatalogProducts, resolveGoLink, formatIndicativePrice } from './catalog.js';
import { SHOWROOM_CATEGORIES } from './coshopRoomCatalog.js';
import { parseMoney, fmtMoney, STOREFRONT_PRODUCTS, filterProducts, paginate, subcategoriesFor } from './storefront.js';
import './CoShopHub.css';
import './CoShopPremium.css';

// Real HD product photo per category (lipstick, dress, shirt, cricket
// bat...). Hover pops the photo out of its circle in 3D, shop.com style.
const U = '/coshop/products/unique/';
const CATEGORY_PHOTO = {
  beauty: `${U}beauty-matte-lipstick.webp`,
  women: `${U}women-floral-midi-dress.webp`,
  men: `${U}men-checked-casual-shirt-olive.webp`,
  electronics: `${U}electronics-noise-cancelling-headphones.webp`,
  'baby-toddler': `${U}baby-toddler-baby-onesie-cotton-set.webp`,
  sporting: `${U}sporting-cricket-bat-english-willow.webp`,
  fitness: `${U}fitness-anti-skid-yoga-mat-6mm-olive.webp`,
  'food-drinks': `${U}food-drinks-roasted-almonds.webp`,
  'toys-games': `${U}toys-games-building-blocks-set.webp`,
  'pet-supplies': `${U}pet-supplies-dog-collar-leather-olive.webp`,
  home: `${U}home-accent-chair-boucle.webp`,
};
const categoryPhoto = (id) => CATEGORY_PHOTO[id] || CATEGORY_PHOTO.beauty;

// Static premium gold word: real letters, one calm metallic gradient.
// No per-letter wobble, drips or shine sweep (owner: too much AI animation).
function GoldWord({ text }) {
  return <em className="coshop-gold-word">{text}</em>;
}


// Stored carts from before the price fix carry Rs135000 + a legging
// thumbnail for a Rs1,350 serum. Rebuild every stored item from the
// catalog (exact price/image/store) on load; unknown items are dropped.
function sanitizeCart(raw) {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map(STOREFRONT_PRODUCTS.map((p) => [p.id, p]));
  const byTitle = new Map(STOREFRONT_PRODUCTS.map((p) => [p.title.toLowerCase(), p]));
  const out = [];
  for (const item of raw) {
    const prod = byKey.get(item?.slug) || byKey.get(item?.id)
      || byTitle.get(String(item?.title || '').toLowerCase());
    if (!prod) continue;
    const found = out.find((i) => i.id === prod.id);
    if (found) found.quantity += Math.max(1, item.quantity || 1);
    else out.push({ ...prod, slug: prod.id, price: prod.priceValue,
      thumbnail: prod.image, quantity: Math.max(1, item.quantity || 1) });
  }
  return out;
}

const PILL_TO_SHOWROOM_CATEGORY = {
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
  const [heroMenuOpen, setHeroMenuOpen] = useState(false);
  // Category hover videos (owner 2026-12-21): his product videos,
  // background keyed out (transparent VP9), play over the empty plate
  // — same wooden table, label and gold frame. Beauty/Home stay in
  // the flat product's place; Women/Men pop half out of the card
  // (shop.com style). Mouse-leave returns to the flat original card.
  const HOVER_VIDEO_CATS = { beauty: '?v=5', women: '?v=5', men: '?v=5', home: '?v=5', fitness: '?v=5', 'baby-toddler': '?v=5', sporting: '?v=5', 'food-drinks': '?v=5', 'toys-games': '?v=5', 'pet-supplies': '?v=5' };
  // iOS Safari / every iOS browser (WebKit) cannot decode VP9/WebM at
  // all — that is why the 3D hover videos never played on iPhone.
  // Those browsers get a packed-alpha H.264 MP4 (RGB top half, alpha
  // bottom half; scripts/generate-coshop-hover-packed-alpha.sh)
  // unpacked in a WebGL canvas. Chrome/Android/desktop keep VP9 alpha.
  const [hoverNeedsPacked] = useState(() => {
    try { return !document.createElement('video').canPlayType('video/webm; codecs="vp9"'); }
    catch { return false; }
  });
  const hoverVideoSrc = (catId) => hoverNeedsPacked
    ? `/coshop/reference/cat-${catId}-hover-packed.mp4${HOVER_VIDEO_CATS[catId]}`
    : `/coshop/reference/cat-${catId}-hover.webm${HOVER_VIDEO_CATS[catId]}`;
  const [hoverPlayingCat, setHoverPlayingCat] = useState(null);
  const hoverVideoRefs = useRef({});
  const hoverCanvasRefs = useRef({});
  const hoverRafRef = useRef(null);
  const hoverTouchTapRef = useRef(null);
  const hoverIntentRef = useRef(null);
  const drawPackedHover = (catId) => {
    const v = hoverVideoRefs.current[catId];
    const canvas = hoverCanvasRefs.current[catId];
    if (!v || !canvas || hoverIntentRef.current !== catId) return;
    if (v.readyState >= 2 && v.videoWidth) {
      if (canvas.width !== v.videoWidth) { canvas.width = v.videoWidth; canvas.height = v.videoHeight / 2; }
      let gl = canvas._packedGl;
      if (!gl) {
        gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
        if (!gl) return;
        const sh = (type, src) => { const h = gl.createShader(type); gl.shaderSource(h, src); gl.compileShader(h); return h; };
        const prog = gl.createProgram();
        gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 uv;void main(){uv=p*0.5+0.5;gl_Position=vec4(p,0.,1.);}'));
        gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 uv;uniform sampler2D t;void main(){float y=(1.0-uv.y)*0.5;vec3 rgb=texture2D(t,vec2(uv.x,y)).rgb;float a=texture2D(t,vec2(uv.x,y+0.5)).r;gl_FragColor=vec4(rgb,a);}'));
        gl.linkProgram(prog); gl.useProgram(prog);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        canvas._packedGl = gl;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); } catch { return; }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    hoverRafRef.current = requestAnimationFrame(() => drawPackedHover(catId));
  };
  const startHoverVideo = (catId) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const v = hoverVideoRefs.current[catId];
    if (!v) return;
    // One product at a time (mobile tap on a second card stops the first).
    Object.entries(hoverVideoRefs.current).forEach(([id, other]) => {
      if (id !== catId && other && !other.paused) { other.pause(); if (other.readyState > 0) other.currentTime = 0; }
    });
    hoverIntentRef.current = catId;
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute('webkit-playsinline', '');
    if (!v.src) v.src = hoverVideoSrc(catId);
    if (v.readyState > 0 && v.currentTime > 0.05) v.currentTime = 0;
    // Flat card only hides once frames actually play (onPlaying below);
    // a failed/slow load must never leave an empty plate on mobile.
    const attempt = () => { if (hoverIntentRef.current === catId) v.play().catch(() => {}); };
    attempt();
    if (v.paused) v.addEventListener('canplay', attempt, { once: true });
  };
  const stopHoverVideo = (catId, force = false) => {
    if (!force && window.matchMedia('(hover: none)').matches) return;
    if (hoverIntentRef.current === catId) hoverIntentRef.current = null;
    if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    const v = hoverVideoRefs.current[catId];
    setHoverPlayingCat((cur) => (cur === catId ? null : cur));
    if (v) { v.pause(); if (v.readyState > 0) v.currentTime = 0; }
  };
  const [heroSearchOpen, setHeroSearchOpen] = useState(false);

  // Filter & Sort State
  const [selectedRetailers, setSelectedRetailers] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [priceRange, setPriceRange] = useState({ min: 0, max: 1000000 });
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('relevance');
  const [storeFilter, setStoreFilter] = useState('all');
  const [priceBand, setPriceBand] = useState('all');
  const [catalogPage, setCatalogPage] = useState(1);
  const [subcategory, setSubcategory] = useState('all');
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  // Right Navigation Active State ('home' | 'categories' | 'cart' | 'deals' | 'bag' | 'wishlist')
  const [activeNav, setActiveNav] = useState('home');
  const [activeCuratedCategory, setActiveCuratedCategory] = useState('beauty');
  useEffect(() => { setCatalogPage(1); }, [searchQuery, activeCuratedCategory, storeFilter, priceBand, sortBy, subcategory]);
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
  useEffect(() => {
    const onScroll = () => {
      // The pill is fixed bottom-centre; while the category/subcategory
      // chip rows pass underneath it, it covers chips people are trying
      // to tap. Yield (hide) until the rows have scrolled clear.
      const pill = {
        top: window.innerHeight - 76, bottom: window.innerHeight - 24,
        left: window.innerWidth / 2 - 260, right: window.innerWidth / 2 + 260,
      };
      const chipsCovered = [...document.querySelectorAll(
        '.coshop-cat-switch, .coshop-subcat-row'
      )].some((el) => {
        const b = el.getBoundingClientRect();
        return b.left < pill.right && b.right > pill.left
          && b.top < pill.bottom && b.bottom > pill.top;
      });
      setShowBottomSearchPill(window.scrollY > 170 && !chipsCovered);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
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
      affiliateUrl: prod.affiliateUrl || prod.productUrl || null,
      category: prod.category || null, categoryLabel: prod.categoryLabel || null,
      offers: prod.offers || null
    });
    setActiveView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Cart & Wishlist State
  const [cartItems, setCartItems] = useState(() => { try { return sanitizeCart(JSON.parse(localStorage.getItem('coshop-cart'))); } catch { return []; } });
  useEffect(() => { localStorage.setItem('coshop-cart', JSON.stringify(cartItems)); setCartCount(cartItems.reduce((n,i)=>n+(i.quantity||1),0)); }, [cartItems]);
  const [wishlist, setWishlist] = useState(() => { try { return JSON.parse(localStorage.getItem('coshop-wishlist')) || []; } catch { return []; } });
  useEffect(() => { try { localStorage.setItem('coshop-wishlist', JSON.stringify(wishlist)); } catch {} }, [wishlist]);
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
    if (selectedCategory !== 'all') {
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
        const fetchedProducts = data.products || [];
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
    { id: 'Beauty', label: 'Beauty', color: '#f59e0b', art: 'beauty' },
    { id: 'Women', label: 'Women', color: '#be185d', art: 'women' },
    { id: 'Men', label: 'Men', color: '#1e40af', art: 'men' },
    { id: 'electronics', label: 'Electronics', color: '#0f766e', art: 'electronics' },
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
      
      {/* Header only off the discovery landing: the landing first screen is
          the reference hero (menu / C / search / profile / bag on top). */}
      {activeView !== 'discovery' && (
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
              <button type="button" data-testid="coshop-smart-cart-link" onClick={() => { setActiveView('smart-cart'); window.scrollTo({ top: 0 }); }}>Smart Cart</button>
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
              <button type="button" className="coshop-header-icon-btn coshop-header-avatar" title={`Account: ${currentUsername}`}
                onClick={() => { if (user && !user.isGuest && onOpenProfile) onOpenProfile(); else if (onOpenAuth) onOpenAuth('signin'); }}>
                {profile?.avatar ? <img src={profile.avatar} alt="" /> : <span>{(currentUsername || 'G')[0].toUpperCase()}</span>}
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
                      <div className="coshop-pill-circle" style={{ backgroundColor: cat.color }}>
                        <img src={categoryPhoto(cat.art)} alt="" className="coshop-pill-photo" loading="lazy" />
                      </div>
                      <img src={categoryPhoto(cat.art)} alt="" className="coshop-pill-pop-photo" loading="lazy" />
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
      )}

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
            <ShoppingCart size={20} strokeWidth={2.2} />
            {cartCount > 0 && <span className="coshop-cart-count-badge">{cartCount}</span>}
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
              profile?.avatar
                ? <img src={profile.avatar} alt={currentUsername} className="coshop-real-avatar-img" />
                : <span className="coshop-avatar-initial">{(currentUsername || 'G')[0].toUpperCase()}</span>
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
        <section className="coshop-reference-hero" data-testid="coshop-smart-hero" aria-label="CoShop"
          onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--hx', ((e.clientX - r.left) / r.width - .5).toFixed(3)); e.currentTarget.style.setProperty('--hy', ((e.clientY - r.top) / r.height - .5).toFixed(3)); }}
          onMouseLeave={(e) => { e.currentTarget.style.setProperty('--hx', 0); e.currentTarget.style.setProperty('--hy', 0); }}>
          {/* Exact reference scene at full image quality. Owner rejected
              the procedural 3D remake as cheap; only the real working
              buttons overlay the image, in the reference positions. */}
          <img className="coshop-reference-hero-img" src="/coshop/hero-coshop-reference.webp"
            alt="CoShop — glossy green 3D letters above a watch, phone, headphones, earbuds and tablet on a round wooden podium"
            fetchPriority="high" />
          <div className="coshop-hero-light" aria-hidden="true" />
          <div className="coshop-hero-topbar">
            <button type="button" className="coshop-hero-icon" aria-label="Menu" title="Menu"
              data-testid="coshop-hero-menu" aria-expanded={heroMenuOpen}
              onClick={() => { setHeroMenuOpen((v) => !v); setHeroSearchOpen(false); }}>
              <Menu size={30} strokeWidth={1.9} />
            </button>
            <button type="button" className="coshop-hero-c" aria-label="CoShop home" title="CoShop home"
              onClick={() => { setHeroMenuOpen(false); setHeroSearchOpen(false); handleResetFilters(); }}>C</button>
            <div className="coshop-hero-top-actions">
              <button type="button" className="coshop-hero-icon" aria-label="Search" title="Search"
                data-testid="coshop-hero-search" aria-expanded={heroSearchOpen}
                onClick={() => { setHeroSearchOpen((v) => !v); setHeroMenuOpen(false); }}>
                <Search size={28} strokeWidth={1.9} />
              </button>
              <button type="button" className="coshop-hero-icon" aria-label="Profile" title={`Account: ${currentUsername}`}
                data-testid="coshop-hero-profile"
                onClick={() => { if (user && !user.isGuest && onOpenProfile) onOpenProfile(); else if (onOpenAuth) onOpenAuth('signin'); }}>
                <User size={29} strokeWidth={1.9} />
              </button>
              <button type="button" className="coshop-hero-icon coshop-hero-bag" aria-label="Shopping bag" title="Cart"
                data-testid="coshop-header-cart"
                onClick={() => { setActiveView('cart'); window.scrollTo({ top: 0 }); }}>
                <ShoppingBag size={28} strokeWidth={1.9} />
                {cartCount > 0 && <span className="coshop-hero-bag-badge">{cartCount}</span>}
              </button>
            </div>
          </div>
          {heroMenuOpen && (
            <nav className="coshop-hero-menu-panel" aria-label="CoShop menu" data-testid="coshop-hero-menu-panel">
              <button type="button" onClick={() => { setHeroMenuOpen(false); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>Explore</button>
              <button type="button" onClick={() => { setHeroMenuOpen(false); setSortBy('price-asc'); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>Deals</button>
              <button type="button" data-testid="coshop-smart-cart-link" onClick={() => { setHeroMenuOpen(false); setActiveView('smart-cart'); window.scrollTo({ top: 0 }); }}>Smart Cart</button>
              <button type="button" data-testid="coshop-duo-card" onClick={() => { setHeroMenuOpen(false); handleStartSharedRoom(); }}>Shop with friends</button>
              <button type="button" onClick={() => { setHeroMenuOpen(false); setIsWishlistModalOpen(true); }}>Wishlist</button>
              {categoriesList.map((cat) => (
                <button key={cat.id} type="button" onClick={() => { setHeroMenuOpen(false); handleSelectCategory(cat.id); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>{cat.label}</button>
              ))}
            </nav>
          )}
          {heroSearchOpen && (
            <form className="coshop-hero-search-panel" data-testid="coshop-hero-search-panel"
              onSubmit={(e) => { handleSearchSubmit(e); setHeroSearchOpen(false); document.getElementById('coshop-curated-products')?.scrollIntoView({ behavior: 'smooth' }); }}>
              <Search size={20} strokeWidth={2.2} />
              <input type="text" autoFocus data-testid="search-input" placeholder="What are you shopping for today?"
                value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              <button type="button" className="coshop-ask-btn" onClick={() => setIsAiModalOpen(true)}>
                <Sparkles size={15} /> Ask
              </button>
            </form>
          )}
        </section>
      )}

      <main className="coshop-content-viewport" data-id="content-wrapper-root">

        {activeView === 'smart-cart' ? (
          <section className="coshop-smart-page" data-testid="coshop-smart-page">
            <button type="button" className="coshop-back-link"
              onClick={() => { setActiveView('discovery'); window.scrollTo({ top: 0 }); }}>← Shop</button>
            <h1>Smart Cart</h1>
            <Suspense fallback={null}>
              <SmartShopPanel cartItems={cartItems} onRemoveItem={handleRemoveFromCart}
                onStartRoom={handleStartSharedRoom}
                onBrowse={() => setActiveView('discovery')} />
            </Suspense>
          </section>
        ) : activeView === 'product' ? (
          <Suspense fallback={null}>
          <ProductDetailPage
            product={viewingProduct}
            onAddToCart={(prod) => {
              handleAddToCart(prod);
              setTimeout(() => {
                setCartCount((c) => c + 1);
                setLatestCartThumbnail(prod.thumbnail || prod.image || '');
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
                currency: '₹', quantity: item.quantity || 1, thumbnail: item.image || item.thumbnail || '' });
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
            recommendations={STOREFRONT_PRODUCTS.filter((x) => x.listingType === 'curated').slice(0, 5)}
            onUpdateQuantity={(storeId, itemId, delta) => setCartItems((prev) =>
              prev.map((i) => (i.slug || i.id) === itemId
                ? { ...i, quantity: (i.quantity || 1) + delta } : i)
                .filter((i) => (i.quantity || 1) > 0))}
            onAddRecommendation={(rec) => handleAddToCart({ ...rec, price: rec.priceValue, slug: rec.id })}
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
              { id: 'beauty', name: 'Beauty', color: '#d97706', Icon: Sparkles },
              { id: 'women', name: 'Women', color: '#be185d', Icon: Shirt },
              { id: 'men', name: 'Men', color: '#1e40af', Icon: User },
              { id: 'home', name: 'Home', color: '#c2410c', Icon: Armchair },
              { id: 'fitness', name: 'Fitness & nutrition', color: '#334155', Icon: Dumbbell },
              { id: 'baby-toddler', name: 'Baby & toddler', color: '#0284c7', Icon: Baby },
              { id: 'sporting', name: 'Sporting goods', color: '#15803d', Icon: Trophy },
              { id: 'food-drinks', name: 'Food & drinks', color: '#a16207', Icon: UtensilsCrossed },
              { id: 'toys-games', name: 'Toys & games', color: '#7e22ce', Icon: Gamepad2 },
              { id: 'pet-supplies', name: 'Pet supplies', color: '#0f766e', Icon: PawPrint }
            ].map((cat) => (
              <div
                key={cat.id}
                className={`coshop-cat-grid-card${hoverPlayingCat === cat.id ? ' is-hover-playing' : ''}`}
                data-category={cat.id}
                data-hover-art="true"
                style={{ backgroundColor: cat.color }}
                onMouseEnter={HOVER_VIDEO_CATS[cat.id] ? () => startHoverVideo(cat.id) : undefined}
                onPointerDown={HOVER_VIDEO_CATS[cat.id] ? (e) => {
                  if (e.pointerType === 'touch' && hoverPlayingCat !== cat.id) {
                    hoverTouchTapRef.current = cat.id;
                    startHoverVideo(cat.id);
                  }
                } : undefined}
                onMouseLeave={HOVER_VIDEO_CATS[cat.id] ? () => stopHoverVideo(cat.id) : undefined}
                onClick={() => {
                  // Touch: first tap plays the product, second tap opens.
                  if (hoverTouchTapRef.current === cat.id) {
                    hoverTouchTapRef.current = null;
                    return;
                  }
                  setActiveCuratedCategory(cat.id);
                  document.querySelector('[data-testid="banner-carousel-section"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <img src={`/coshop/reference/cat-${cat.id}.webp?v=4`} alt={cat.name} className="coshop-cat-reference-img" loading="lazy" />
                {HOVER_VIDEO_CATS[cat.id] && (
                  <>
                    <img src={`/coshop/reference/cat-${cat.id}-empty.webp?v=4`} alt="" aria-hidden="true" className="coshop-cat-empty-img" loading="lazy" />
                    {hoverNeedsPacked && (
                      <canvas ref={(el) => { hoverCanvasRefs.current[cat.id] = el; }}
                        className="coshop-cat-hover-video" aria-hidden="true" />
                    )}
                    <video ref={(el) => { hoverVideoRefs.current[cat.id] = el; if (el) { el.muted = true; el.defaultMuted = true; el.playsInline = true; } }}
                      className={hoverNeedsPacked ? 'coshop-cat-hover-source' : 'coshop-cat-hover-video'}
                      src={hoverVideoSrc(cat.id)}
                      onPlaying={() => {
                        if (hoverIntentRef.current !== cat.id) return;
                        setHoverPlayingCat(cat.id);
                        if (hoverNeedsPacked) drawPackedHover(cat.id);
                      }}
                      onError={() => stopHoverVideo(cat.id, true)}
                      muted loop playsInline preload={hoverNeedsPacked ? 'none' : 'metadata'} aria-hidden="true" />
                    {/* Label pill stays on top of the hover product, exactly
                        as in the flat card (same empty-plate image, clipped
                        to the pill), so registering the product to the flat
                        position never covers the category name. */}
                    <img src={`/coshop/reference/cat-${cat.id}-empty.webp?v=4`} alt="" aria-hidden="true" className="coshop-cat-pill-img" loading="lazy" />
                  </>
                )}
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
          const items = filterProducts({ query: searchQuery, category: activeCat.id, store: storeFilter, priceBand, sort: sortBy, subcategory });
          const subs = subcategoriesFor(activeCat.id);
          const pageData = paginate(items, catalogPage, 48);
          return (
        <section id="coshop-curated-products" className="coshop-storefront">
          {/* Huge category title, neighbours grey, floating 3D product */}
          <div className="coshop-huge-title" data-testid="coshop-huge-title">
            <div className="coshop-category-head-row">
              <h2>{activeCat.label}</h2>
              <form className="coshop-inline-search" onSubmit={handleSearchSubmit}>
                <Search size={20} strokeWidth={2.2} />
                <input type="text" placeholder="What are you shopping for today?"
                  value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} aria-label="Search products" />
                <button type="submit" aria-label="Search"><ArrowRight size={18} strokeWidth={2.4} /></button>
              </form>
            </div>
            <div className="coshop-cat-switch">
              {catList.map((c) => (
                <button key={c.id} type="button" className={c.id === activeCat.id ? 'on' : ''}
                  onClick={() => { setActiveCuratedCategory(c.id); setStoreFilter('all'); setSubcategory('all'); }}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {!searchQuery.trim() && (
          <div className="coshop-subcat-row" data-testid="coshop-subcategories">
            <button type="button" className={subcategory === 'all' ? 'on' : ''} onClick={() => setSubcategory('all')}>All</button>
            {subs.map((sub) => (
              <button key={sub.name} type="button" className={subcategory === sub.name ? 'on' : ''}
                onClick={() => setSubcategory(sub.name)}>{sub.name}</button>
            ))}
          </div>)}
          <div className="coshop-lux-filters" data-testid="coshop-filters">
            <label>Store<select aria-label="Filter by store" value={storeFilter} onChange={(e) => setStoreFilter(e.target.value)}>{stores.map((st) => <option key={st} value={st}>{st === 'all' ? 'All stores' : st}</option>)}</select></label>
            <label>Price<select aria-label="Filter by price" value={priceBand} onChange={(e) => setPriceBand(e.target.value)}><option value="all">Any price</option><option value="u1k">Under ₹1,000</option><option value="1-5k">₹1,000–5,000</option><option value="5k+">₹5,000+</option></select></label>
            <label>Sort<select aria-label="Sort products" value={sortBy} onChange={(e) => setSortBy(e.target.value)}><option value="relevance">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></label>
            <span className="coshop-lux-count">{items.length.toLocaleString('en-IN')} picks</span>
          </div>
          {/* Catalogue cupboard: exact reference image as the plate
              (catalogue-cupboard-plate.webp), live cards overlaid on its
              8 card slots per bay — no reconstructed wooden surfaces. */}
          <div className="coshop-product-grid">
            {Array.from({ length: Math.ceil(pageData.items.length / 8) }, (_, bay) => (
            <div className="coshop-cupboard-bay" key={bay}>
            {pageData.items.slice(bay * 8, bay * 8 + 8).map((prod) => (
              <article key={prod.id} className="coshop-shop-card" data-testid="coshop-catalog-card"
                onClick={() => openProductDetailPage(prod)}>
                <div className="coshop-shop-card-img">
                  {/* Full-fill backdrop from the same photo so the whole
                      product stays visible, uncropped, with no empty
                      letterbox around it. */}
                  <img src={prod.image} alt="" aria-hidden="true" loading="lazy"
                    className="coshop-shop-card-img-fill" />
                  <img src={prod.image} alt={prod.title} loading="lazy"
                    className="coshop-shop-card-img-main"
                    style={{ objectPosition: prod.imagePosition, filter: prod.imageFilter }} />
                  <button type="button" className="coshop-shop-heart" aria-label="Save to wishlist"
                    onClick={(e) => { e.stopPropagation(); handleToggleWishlist(prod); }}>
                    <Heart size={16} fill={wishlist.some((w) => w.id === prod.id) ? '#111' : 'none'} />
                  </button>
                </div>
                <div className="coshop-shop-card-info">
                  <span className="coshop-shop-brand">{prod.brand}</span>
                  <h3 title={prod.title}>{prod.title}</h3>
                  {prod.rating ? (
                  <span className="coshop-shop-stars" aria-label={`Rated ${prod.rating}`}>
                    {[1,2,3,4,5].map((n) => (
                      <Star key={n} size={13} fill={n <= Math.round(prod.rating) ? '#111' : 'none'} color="#111" />
                    ))}
                    <em>{prod.rating}{prod.reviewCount ? ` (${prod.reviewCount})` : ''}</em>
                  </span>) : null}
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
                  <a className="coshop-shop-buy" data-testid="coshop-affiliate-buy-link"
                    href={prod.affiliateUrl} target="_blank" rel={AFFILIATE_LINK_REL}
                    onClick={(e) => e.stopPropagation()}>
                    Buy on {prod.retailerName} ↗
                  </a>
                </div>
              </article>
            ))}
            </div>
            ))}
            {items.length === 0 && (
              <p className="coshop-shop-empty" data-testid="coshop-catalog-empty">
                Nothing here yet.
              </p>
            )}
          </div>
          {pageData.pages > 1 && (
          <nav className="coshop-pagination" data-testid="coshop-pagination" aria-label="Catalogue pages">
            <button type="button" disabled={pageData.page <= 1} onClick={() => setCatalogPage(pageData.page - 1)}>← Prev</button>
            <span>{pageData.page} / {pageData.pages}</span>
            <button type="button" disabled={pageData.page >= pageData.pages} onClick={() => setCatalogPage(pageData.page + 1)}>Next →</button>
          </nav>)}
        </section>
          );
        })()}




        {/* ── 5. FOOTER ── */}
        <footer className="coshop-footer" data-testid="footer-next">
          <div className="coshop-footer-min">
            <strong>Co<span>Shop</span></strong>
            <nav>
              <a href="/privacy" onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/privacy'); window.dispatchEvent(new PopStateEvent('popstate')); }}>Privacy</a>
              <a href="/terms" onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/terms'); window.dispatchEvent(new PopStateEvent('popstate')); }}>Terms</a>
            </nav>
          </div>
          <p className="coshop-footer-disclosure">{AFFILIATE_DISCLOSURE}</p>
          <div className="coshop-sub-footer"><span>© 2026 CoGether</span></div>
        </footer>
        </>
      )}

      </main>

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
