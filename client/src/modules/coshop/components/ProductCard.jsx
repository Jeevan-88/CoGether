import React from 'react';
import { Star, Heart, Share2, Sparkles } from 'lucide-react';
import './ProductCard.css';

export default function ProductCard({
  product,
  onSelect,
  isWishlisted = false,
  onToggleWishlist,
  onSendToFriend,
  inRoomMode = false
}) {
  if (!product) return null;

  const {
    title,
    brand,
    price,
    originalPrice,
    discount,
    rating,
    reviewCount,
    thumbnail,
    images = [],
    retailerName,
    retailerId,
    description,
    offers = []
  } = product;
  const safePrice = Number.isFinite(Number(price)) ? Number(price) : null;
  const safeOriginal = Number.isFinite(Number(originalPrice)) ? Number(originalPrice) : null;
  const safeRating = Number.isFinite(Number(rating)) ? Number(rating) : null;

  const storeCount = offers.length;
  // Swatches: up to 3 thumbnails
  const swatches = (images && images.length > 1) ? images.slice(0, 3) : [];

  return (
    <div className="shop-product-card" onClick={() => onSelect?.(product)}>
      {/* 20px inner radius product image frame */}
      <div className="shop-card-image-frame">
        <img
          src={thumbnail}
          alt={title}
          className="shop-card-img"
          loading="lazy"
          onError={(e) => {
            e.target.onerror = null;
            // Original inline placeholder — no external hotlinks.
            e.target.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#99f6e4"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><text x="200" y="158" font-family="sans-serif" font-size="26" font-weight="700" fill="#ffffff" text-anchor="middle">CoShop</text></svg>');
          }}
        />

        {/* Discount badge */}
        {discount > 0 && (
          <span className="shop-discount-pill">
            {discount}% off
          </span>
        )}

        {/* Retailer identity pill */}
        <span className={`shop-retailer-pill ret-${retailerId || 'store'}`}>
          {retailerName}
        </span>

        {/* Wishlist button */}
        <button
          type="button"
          className={`shop-card-wishlist-btn ${isWishlisted ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist?.(product);
          }}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
        >
          <Heart size={14} fill={isWishlisted ? '#739F20' : 'none'} color={isWishlisted ? '#739F20' : '#000000'} />
        </button>

        {/* Room Mode: Send to Friend Action */}
        {inRoomMode && onSendToFriend && (
          <button
            type="button"
            className="shop-card-send-btn"
            onClick={(e) => {
              e.stopPropagation();
              onSendToFriend(product);
            }}
            title="Share to room"
          >
            <Share2 size={12} />
            <span>Send</span>
          </button>
        )}
      </div>

      {/* Mini Swatches Strip */}
      {swatches.length > 0 && (
        <div className="shop-swatches-strip">
          {swatches.map((img, idx) => (
            <div key={idx} className="shop-swatch-thumb">
              <img src={img} alt="" />
            </div>
          ))}
        </div>
      )}

      {/* Product Body */}
      <div className="shop-card-body">
        {/* Brand & Star Rating Row */}
        <div className="shop-card-meta-row">
          <span className="shop-brand-name">{brand}</span>
          <div className="shop-rating-row">
            <Star size={10} fill="#000000" color="#000000" />
            <span className="shop-rating-val">{safeRating != null ? safeRating.toFixed(1) : '—'}</span>
            {reviewCount > 0 && <span className="shop-review-count">({reviewCount})</span>}
          </div>
        </div>

        {/* Title */}
        <h3 className="shop-card-title" title={title}>{title}</h3>
        {description && <p className="shop-card-desc">{description}</p>}

        {/* Multi-Store Comparison Pill */}
        {storeCount > 1 ? (
          <div className="shop-store-compare-pill">
            <Sparkles size={11} className="compare-sparkle" />
            <span>Best verified in {storeCount} stores</span>
          </div>
        ) : (
          <div className="shop-store-single-pill">
            <span>{retailerName ? `Sold by ${retailerName}` : 'Retailer offer'} · affiliate link</span>
          </div>
        )}

        {/* Price & Action Row */}
        <div className="shop-price-row">
          <div className="shop-price-group">
            <span className="shop-current-price">{safePrice != null ? `₹${safePrice.toLocaleString('en-IN')}` : 'Check price'}</span>
            {safeOriginal != null && safePrice != null && safeOriginal > safePrice && (
              <span className="shop-original-price">₹{safeOriginal.toLocaleString('en-IN')}</span>
            )}
          </div>

          <button
            type="button"
            className="shop-btn-pill-action"
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(product);
            }}
          >
            {storeCount > 1 ? 'Compare' : 'View'}
          </button>
        </div>
      </div>
    </div>
  );
}
