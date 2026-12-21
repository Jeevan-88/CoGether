import React from 'react';
import { Heart, Share2, Sparkles } from 'lucide-react';
import './ProductCard.css';

// Original inline placeholder — no external hotlinks.
const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#99f6e4"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><text x="200" y="158" font-family="sans-serif" font-size="26" font-weight="700" fill="#ffffff" text-anchor="middle">CoShop</text></svg>');

const positivePrice = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const fmt = (n) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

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
    title = 'Product',
    brand,
    thumbnail,
    retailerName,
    retailerId,
    description
  } = product;
  const images = Array.isArray(product.images) ? product.images.filter(Boolean) : [];
  const offers = Array.isArray(product.offers) ? product.offers : [];
  const safePrice = positivePrice(product.price ?? product.priceValue);
  const safeOriginal = positivePrice(product.originalPrice);
  const showOriginal = safePrice != null && safeOriginal != null && safeOriginal > safePrice;
  // Derive the badge from the two prices actually shown; never trust a
  // standalone discount value that could disagree with them.
  const discount = showOriginal ? Math.round((1 - safePrice / safeOriginal) * 100) : 0;
  const storeCount = offers.length;
  const swatches = [...new Set(images)].slice(0, 3);
  const imageSrc = thumbnail || images[0] || PLACEHOLDER;

  return (
    <article className="shop-product-card" onClick={() => onSelect?.(product)}>
      <div className="shop-card-image-frame">
        <img
          src={imageSrc}
          alt={title}
          className="shop-card-img"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = PLACEHOLDER;
          }}
        />

        {discount > 0 && <span className="shop-discount-pill">{discount}% off</span>}

        {retailerName && (
          <span className={`shop-retailer-pill ret-${retailerId || 'store'}`} title={retailerName}>
            {retailerName}
          </span>
        )}

        {onToggleWishlist && (
          <button
            type="button"
            className={`shop-card-wishlist-btn ${isWishlisted ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product);
            }}
            aria-pressed={isWishlisted}
            aria-label={isWishlisted ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`}
          >
            <Heart size={16} aria-hidden="true" fill={isWishlisted ? '#739F20' : 'none'} color={isWishlisted ? '#739F20' : '#000000'} />
          </button>
        )}

        {inRoomMode && onSendToFriend && (
          <button
            type="button"
            className="shop-card-send-btn"
            onClick={(e) => {
              e.stopPropagation();
              onSendToFriend(product);
            }}
            aria-label={`Send ${title} to room`}
          >
            <Share2 size={12} aria-hidden="true" />
            <span>Send</span>
          </button>
        )}
      </div>

      {swatches.length > 1 && (
        <div className="shop-swatches-strip" aria-hidden="true">
          {swatches.map((img) => (
            <div key={img} className="shop-swatch-thumb">
              <img src={img} alt="" loading="lazy" onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }} />
            </div>
          ))}
        </div>
      )}

      <div className="shop-card-body">
        {brand && (
          <div className="shop-card-meta-row">
            <span className="shop-brand-name" title={brand}>{brand}</span>
          </div>
        )}

        <h3 className="shop-card-title" title={title}>{title}</h3>
        {description && <p className="shop-card-desc">{description}</p>}

        {storeCount > 1 ? (
          <div className="shop-store-compare-pill">
            <Sparkles size={11} className="compare-sparkle" aria-hidden="true" />
            <span>Offers from {storeCount} stores</span>
          </div>
        ) : retailerName ? (
          <div className="shop-store-single-pill">Sold by {retailerName}</div>
        ) : null}

        <div className="shop-price-row">
          <div className="shop-price-group">
            <span
              className="shop-current-price"
              aria-label={safePrice != null ? `Price ${fmt(safePrice)}` : 'Check price at retailer'}
            >
              {safePrice != null ? fmt(safePrice) : 'Check price'}
            </span>
            {showOriginal && (
              <s className="shop-original-price" aria-label={`Original price ${fmt(safeOriginal)}`}>
                {fmt(safeOriginal)}
              </s>
            )}
          </div>

          <button
            type="button"
            className="shop-btn-pill-action"
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(product);
            }}
            aria-label={`${storeCount > 1 ? 'Compare offers for' : 'View'} ${title}`}
          >
            {storeCount > 1 ? 'Compare' : 'View'}
          </button>
        </div>
      </div>
    </article>
  );
}
