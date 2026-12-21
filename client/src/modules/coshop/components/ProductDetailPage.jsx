import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Heart, Share2,
  Check, Star, ShoppingBag
} from 'lucide-react';
import './ProductDetailPage.css';
import { recommendationsFor } from '../storefront.js';
import { AFFILIATE_LINK_REL } from '../affiliate.js';

const positive = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const money = (currency, n) =>
  `${currency}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ProductDetailPage({
  product,
  onAddToCart,
  onToggleWishlist,
  isWishlisted = false,
  onBack,
  onSelectProduct
}) {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [isFlying, setIsFlying] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const timers = useRef([]);

  const productKey = product?.id ?? product?.slug ?? product?.title ?? null;

  // A recommendation click swaps `product` in place: gallery position, size,
  // quantity and the "Added" state must not leak from the previous product.
  useEffect(() => {
    setSelectedImageIdx(0);
    setSelectedSize(product?.sizes?.[0] || '');
    setQuantity(1);
    setIsAdded(false);
    setIsFlying(false);
    setShareNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productKey]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!product) {
    return (
      <div className="coshop-pdp-container" data-testid="coshop-product-detail-page">
        <p className="coshop-pdp-empty">This product is unavailable.</p>
        {onBack && (
          <button type="button" className="coshop-pdp-back-btn" onClick={onBack}>← Back to shop</button>
        )}
      </div>
    );
  }

  const images = [...new Set(
    (Array.isArray(product.images) && product.images.length
      ? product.images
      : [product.thumbnail || product.image]
    ).filter(Boolean)
  )];
  const safeIdx = Math.min(selectedImageIdx, Math.max(images.length - 1, 0));
  const currency = product.currency || '₹';
  const price = positive(product.price ?? product.priceValue);
  const originalPrice = positive(product.originalPrice);
  const showOriginal = price != null && originalPrice != null && originalPrice > price;
  const discount = showOriginal ? Math.round((1 - price / originalPrice) * 100) : 0;
  const rating = positive(product.rating);
  const validRating = rating != null && rating <= 5 ? rating : null;
  const reviewCount = positive(product.reviewCount ?? product.reviewsCount);

  // Only real, linkable offers — no dead anchors, no duplicate merchants.
  const rawOffers = Array.isArray(product.offers) && product.offers.length
    ? product.offers
    : [{ merchant: product.retailerName || 'Retailer', priceValue: price, affiliateUrl: product.affiliateUrl }];
  const offers = [...new Map(
    rawOffers
      .filter((o) => o?.merchant && o?.affiliateUrl)
      .map((o) => [`${o.merchant}|${o.affiliateUrl}`, o])
  ).values()];

  const recommendations = recommendationsFor(product).filter((item) => item?.id && item?.title);

  const handlePrevImage = () =>
    setSelectedImageIdx((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  const handleNextImage = () =>
    setSelectedImageIdx((prev) => (prev === images.length - 1 ? 0 : prev + 1));

  const handleAddToCartClick = () => {
    if (isFlying) return; // one add per flight — no accidental double-adds
    setIsFlying(true);
    setIsAdded(true);
    onAddToCart?.({
      ...product,
      selectedSize,
      quantity,
      thumbnail: images[safeIdx] || images[0]
    });
    timers.current.push(setTimeout(() => setIsFlying(false), 850));
    timers.current.push(setTimeout(() => setIsAdded(false), 2400));
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: product.title, url: window.location.href });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);
        setShareNote('Link copied');
      } else {
        setShareNote('Copy the page link to share');
      }
    } catch {
      // User dismissed the share sheet, or clipboard was blocked: stay quiet.
    }
  };

  return (
    <div className="coshop-pdp-container" data-testid="coshop-product-detail-page">
      {onBack && (
        <button type="button" className="coshop-pdp-back-btn" onClick={onBack}>← Back</button>
      )}

      {isFlying && images[safeIdx] && (
        <div className="coshop-fly-curved-square" aria-hidden="true">
          <img src={images[safeIdx]} alt="" className="coshop-fly-img" />
        </div>
      )}

      <section className="coshop-pdp-main-row">
        {images.length > 1 && (
          <div className="coshop-pdp-thumbs-strip" role="group" aria-label="Product photos">
            {images.map((imgUrl, idx) => (
              <button
                key={imgUrl}
                type="button"
                className={`coshop-pdp-thumb-btn ${safeIdx === idx ? 'active' : ''}`}
                onClick={() => setSelectedImageIdx(idx)}
                aria-label={`View photo ${idx + 1} of ${images.length}`}
                aria-pressed={safeIdx === idx}
              >
                <img src={imgUrl} alt="" className="coshop-pdp-thumb-img" loading="lazy" />
              </button>
            ))}
          </div>
        )}

        <div className="coshop-pdp-hero-image-wrap">
          {images.length > 1 && (
            <button
              type="button"
              className="coshop-pdp-arrow-btn prev"
              onClick={handlePrevImage}
              aria-label="Previous photo"
            >
              <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>
          )}

          {images[safeIdx] ? (
            <img
              src={images[safeIdx]}
              alt={product.title}
              className="coshop-pdp-hero-img"
              style={product.imagePosition ? { objectPosition: product.imagePosition } : undefined}
            />
          ) : (
            <span className="coshop-pdp-no-image">No photo available</span>
          )}

          {images.length > 1 && (
            <button
              type="button"
              className="coshop-pdp-arrow-btn next"
              onClick={handleNextImage}
              aria-label="Next photo"
            >
              <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="coshop-pdp-details-col">
          <div className="coshop-pdp-store-row">
            <div className="coshop-pdp-store-badge-group">
              <span className="coshop-pdp-store-avatar" aria-hidden="true">
                {(product.brand || product.retailerName || 'C')[0]}
              </span>
              <div className="coshop-pdp-store-info">
                <span className="coshop-pdp-store-name">{product.brand || product.retailerName || 'CoShop'}</span>
                {product.retailerName && product.brand && (
                  <span className="coshop-pdp-store-rating">Sold by {product.retailerName}</span>
                )}
              </div>
            </div>
          </div>

          <h1 className="coshop-pdp-title">{product.title}</h1>
          {product.categoryLabel && <span className="coshop-pdp-category">{product.categoryLabel}</span>}
          {product.description && <p className="coshop-pdp-desc">{product.description}</p>}

          {validRating && (
            <div className="coshop-pdp-ratings-row">
              <span
                className="coshop-pdp-stars"
                role="img"
                aria-label={`Rated ${validRating} out of 5${reviewCount ? ` from ${reviewCount.toLocaleString('en-IN')} reviews` : ''}`}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} size={15} aria-hidden="true" fill={n <= Math.round(validRating) ? '#111' : 'none'} color="#111" />
                ))}
              </span>
              <span className="coshop-pdp-rating-count" aria-hidden="true">
                {validRating}{reviewCount ? ` (${reviewCount.toLocaleString('en-IN')})` : ''}
              </span>
            </div>
          )}

          <div className="coshop-pdp-price-row">
            <span
              className="coshop-pdp-current-price"
              data-testid="pdp-price"
              aria-label={price != null ? `Price ${money(currency, price)}` : 'Check price at retailer'}
            >
              {price != null ? money(currency, price) : 'Check price'}
            </span>
            {showOriginal && (
              <s className="coshop-pdp-original-price" aria-label={`Original price ${money(currency, originalPrice)}`}>
                {money(currency, originalPrice)}
              </s>
            )}
            {discount > 0 && <span className="coshop-pdp-discount-badge">{discount}% off</span>}
          </div>

          {product.colour && (
            <div className="coshop-pdp-option-block">
              <span className="coshop-pdp-option-label">
                Colour <strong>{product.colour}</strong>
              </span>
              {images[0] && (
                <div className="coshop-pdp-swatch-ring active" aria-hidden="true">
                  <img src={images[0]} alt="" className="coshop-pdp-swatch-img" />
                </div>
              )}
            </div>
          )}

          {product.sizes?.length > 0 && (
            <div className="coshop-pdp-option-block">
              <span className="coshop-pdp-option-label" id="pdp-size-label">
                Size <strong>{selectedSize}</strong>
              </span>
              <div className="coshop-pdp-size-pills-row" role="group" aria-labelledby="pdp-size-label">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`coshop-pdp-size-pill ${selectedSize === size ? 'active' : ''}`}
                    onClick={() => setSelectedSize(size)}
                    aria-pressed={selectedSize === size}
                    aria-label={`Size ${size}`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="coshop-pdp-option-block">
            <span className="coshop-pdp-option-label" id="pdp-qty-label">Quantity</span>
            <div className="coshop-pdp-qty-pill" role="group" aria-labelledby="pdp-qty-label">
              <button
                type="button"
                className="coshop-pdp-qty-btn"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span className="coshop-pdp-qty-num" aria-live="polite" aria-label={`Quantity ${quantity}`}>
                {quantity}
              </span>
              <button
                type="button"
                className="coshop-pdp-qty-btn"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                disabled={quantity >= 99}
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
          </div>

          <div className="coshop-pdp-actions-col">
            <button
              type="button"
              className={`coshop-pdp-add-cart-btn ${isAdded ? 'is-added' : ''}`}
              onClick={handleAddToCartClick}
              disabled={isFlying}
              aria-live="polite"
              data-testid="pdp-add-to-cart-btn"
            >
              {isAdded ? (
                <>
                  <Check size={18} strokeWidth={2.8} aria-hidden="true" />
                  <span>Added to cart</span>
                </>
              ) : (
                <>
                  <ShoppingBag size={18} strokeWidth={2.2} aria-hidden="true" />
                  <span>Add to cart</span>
                </>
              )}
            </button>

            {product.affiliateUrl && (
              <button
                type="button"
                className="coshop-pdp-buy-now-btn"
                onClick={() => window.open(product.affiliateUrl, '_blank', 'noopener,noreferrer')}
                aria-label={`Buy ${product.title} on ${product.retailerName || 'retailer'} (opens in new tab)`}
              >
                {`Buy on ${product.retailerName || 'retailer'} ↗`}
              </button>
            )}
          </div>

          <div className="coshop-pdp-share-row">
            {onToggleWishlist && (
              <button
                type="button"
                className={`coshop-pdp-tool-btn ${isWishlisted ? 'active' : ''}`}
                onClick={() => onToggleWishlist(product)}
                aria-pressed={isWishlisted}
                aria-label={isWishlisted ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
              >
                <Heart size={16} aria-hidden="true" fill={isWishlisted ? '#739F20' : 'none'} color={isWishlisted ? '#739F20' : 'currentColor'} />
                <span>{isWishlisted ? 'Saved' : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              className="coshop-pdp-tool-btn"
              onClick={handleShare}
              aria-label={`Share ${product.title}`}
            >
              <Share2 size={16} aria-hidden="true" />
              <span>{shareNote || 'Share'}</span>
            </button>
          </div>
        </div>
      </section>

      {offers.length > 0 && (
        <section className="coshop-pdp-offers" data-testid="pdp-marketplace-offers">
          <h2>Available on</h2>
          <div className="coshop-pdp-offer-list">
            {offers.map((o) => {
              const offerPrice = positive(o.priceValue ?? o.price);
              return (
                <a
                  key={`${o.merchant}|${o.affiliateUrl}`}
                  className="coshop-pdp-offer"
                  href={o.affiliateUrl}
                  target="_blank"
                  rel={AFFILIATE_LINK_REL}
                  aria-label={`Buy on ${o.merchant}${offerPrice ? ` for ${money('₹', offerPrice)}` : ''} (opens in new tab)`}
                >
                  <span className="coshop-pdp-offer-store">{o.merchant}</span>
                  <span className="coshop-pdp-offer-price">
                    {offerPrice ? money('₹', offerPrice) : 'Check live price'}
                  </span>
                  <span className="coshop-pdp-offer-go" aria-hidden="true">Buy ↗</span>
                </a>
              );
            })}
          </div>
          <p className="coshop-pdp-offer-note">Live price on the marketplace page.</p>
        </section>
      )}

      <section className="coshop-pdp-reviews" data-testid="pdp-reviews">
        <h2>Reviews</h2>
        {validRating ? (
          <p>
            Rated {validRating} out of 5
            {reviewCount ? ` from ${reviewCount.toLocaleString('en-IN')} reviews` : ''} on the marketplace listing.
          </p>
        ) : (
          <p>No CoShop reviews yet. Check buyer reviews on {product.retailerName || 'the marketplace'} before you buy.</p>
        )}
        {product.affiliateUrl && (
          <a className="coshop-pdp-reviews-link" href={product.affiliateUrl} target="_blank" rel={AFFILIATE_LINK_REL}>
            Read reviews on {product.retailerName || 'marketplace'} ↗
          </a>
        )}
      </section>

      {recommendations.length > 0 && (
        <section className="coshop-pdp-catalog-section" data-testid="pdp-recommendations">
          <h2 className="coshop-pdp-rec-title">You may also like</h2>
          <div className="coshop-pdp-rec-grid">
            {recommendations.map((item) => {
              const recPrice = positive(item.priceValue ?? item.price);
              const recImage = item.image || item.thumbnail;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="coshop-pdp-rec-card"
                  onClick={() => onSelectProduct?.(item)}
                  aria-label={`View ${item.title}${recPrice ? `, ${money('₹', recPrice)}` : ''}`}
                >
                  {recImage && <img src={recImage} alt="" loading="lazy" />}
                  {item.brand && <span className="coshop-pdp-rec-brand">{item.brand}</span>}
                  <strong>{item.title}</strong>
                  <span className="coshop-pdp-rec-price">
                    {recPrice ? money('₹', recPrice) : 'Check price'}
                    {item.retailerName ? ` · ${item.retailerName}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
