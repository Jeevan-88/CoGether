import React, { useState, useEffect } from 'react';
import { Trash2, ArrowRight, Check, ShoppingCart, Truck, Package, ShieldCheck } from 'lucide-react';
import './FullCartPage.css';

const positivePrice = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const qtyOf = (item) => {
  const n = Math.floor(Number(item?.quantity));
  return Number.isFinite(n) && n > 0 ? n : 1;
};
const money = (currency, n) =>
  `${currency}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function FullCartPage({
  cartGroups = [],
  recommendations = [],
  onUpdateQuantity,
  onCheckoutGroup,
  onAddRecommendation
}) {
  const [groups, setGroups] = useState(cartGroups);
  useEffect(() => { setGroups(cartGroups); }, [cartGroups]);
  const [addedRecIds, setAddedRecIds] = useState([]);

  const handleQtyChange = (storeId, itemId, delta) => {
    setGroups((prevGroups) =>
      prevGroups
        .map((g) => {
          if (g.storeId !== storeId) return g;
          const updatedItems = (g.items || [])
            .map((item) => {
              if (item.id !== itemId) return item;
              const newQty = qtyOf(item) + delta;
              return newQty > 0 ? { ...item, quantity: newQty } : null;
            })
            .filter(Boolean);
          return { ...g, items: updatedItems };
        })
        .filter((g) => g.items.length > 0)
    );
    onUpdateQuantity?.(storeId, itemId, delta);
  };

  const handleAddRec = (item) => {
    if (addedRecIds.includes(item.id)) return; // already added — no duplicates
    setAddedRecIds((prev) => [...prev, item.id]);
    onAddRecommendation?.(item);
  };

  const safeGroups = (Array.isArray(groups) ? groups : []).filter((g) => g?.items?.length);
  const allItems = safeGroups.flatMap((g) => g.items);
  const totalCountAll = allItems.reduce((n, it) => n + qtyOf(it), 0);
  const currencies = [...new Set(allItems.map((it) => it.currency || '₹'))];
  const hasUnknownPrice = allItems.some((it) => positivePrice(it.price) == null);
  // A single grand total is only honest when every price is known and in
  // one currency; otherwise the per-store subtotals carry the numbers.
  const grandTotal = !hasUnknownPrice && currencies.length === 1
    ? allItems.reduce((sum, it) => sum + positivePrice(it.price) * qtyOf(it), 0)
    : null;
  const singleGroup = safeGroups.length === 1 ? safeGroups[0] : null;
  const canCheckoutSummary = Boolean(
    singleGroup && (onCheckoutGroup || singleGroup.checkoutUrl)
  );
  const checkoutGroup = (group) => {
    if (onCheckoutGroup) onCheckoutGroup(group);
    else if (group.checkoutUrl) window.open(group.checkoutUrl, '_blank', 'noopener,noreferrer');
  };
  const recs = (Array.isArray(recommendations) ? recommendations : []).filter((r) => r?.id && r?.title);

  return (
    <div className="coshop-full-cart-page" data-testid="coshop-full-cart-page">
      <div className="coshop-cart-head">
        <ShoppingCart size={40} strokeWidth={1.8} aria-hidden="true" />
        <div>
          <h1 className="coshop-cart-main-heading">Your Cart <span>({totalCountAll})</span></h1>
          <p>Review your items and proceed to checkout.</p>
        </div>
      </div>

      <div className="coshop-cart-grid-layout">
        <div className="coshop-cart-stores-col">
          {safeGroups.length === 0 ? (
            <div className="coshop-empty-cart-card">
              <h2>Your CoShop bag is empty</h2>
              <p>Add something you love.</p>
            </div>
          ) : safeGroups.map((group) => {
            const groupCurrencies = [...new Set(group.items.map((it) => it.currency || '₹'))];
            const groupCurrency = groupCurrencies[0];
            const groupUnknown = group.items.some((it) => positivePrice(it.price) == null);
            const groupTotal = !groupUnknown && groupCurrencies.length === 1
              ? group.items.reduce((sum, it) => sum + positivePrice(it.price) * qtyOf(it), 0)
              : null;
            const totalCount = group.items.reduce((n, it) => n + qtyOf(it), 0);
            const canCheckout = Boolean(onCheckoutGroup || group.checkoutUrl);

            return (
              <section key={group.storeId} className="coshop-store-cart-card" aria-label={`Cart from ${group.storeName || 'store'}`}>
                <div className="coshop-store-cart-header">
                  <div className="coshop-store-brand-badge-wrap">
                    <span className="coshop-store-badge-avatar" aria-hidden="true">
                      {group.storeLogo || (group.storeName || 'S')[0]}
                    </span>
                    <div className="coshop-store-badge-meta">
                      <span className="coshop-store-title-text">{group.storeName}</span>
                      {group.storeRating && (
                        <span className="coshop-store-rating-text">{group.storeRating}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="coshop-store-items-list">
                  {group.items.map((item) => {
                    const price = positivePrice(item.price);
                    const quantity = qtyOf(item);
                    const currency = item.currency || '₹';
                    return (
                      <div key={item.id} className="coshop-cart-item-row">
                        {item.thumbnail && (
                          <img src={item.thumbnail} alt="" className="coshop-cart-item-img" loading="lazy" />
                        )}
                        <div className="coshop-cart-item-details">
                          <h3 className="coshop-cart-item-title">{item.title}</h3>
                          {item.variant && item.variant !== group.storeName && (
                            <span className="coshop-cart-item-variant">{item.variant}</span>
                          )}
                          <span
                            className="coshop-cart-item-unit-price"
                            aria-label={price != null ? `Price ${money(currency, price)}` : 'Check price at retailer'}
                          >
                            {price != null ? money(currency, price) : 'Check price'}
                          </span>
                        </div>
                        <div className="coshop-cart-qty-counter" role="group" aria-label={`Quantity for ${item.title}`}>
                          <button
                            type="button"
                            className="coshop-cart-counter-btn"
                            onClick={() => handleQtyChange(group.storeId, item.id, -1)}
                            aria-label={quantity === 1 ? `Remove ${item.title} from cart` : `Decrease quantity of ${item.title}`}
                          >
                            −
                          </button>
                          <span className="coshop-cart-counter-val" aria-live="polite" aria-label={`Quantity ${quantity}`}>
                            {quantity}
                          </span>
                          <button
                            type="button"
                            className="coshop-cart-counter-btn"
                            onClick={() => handleQtyChange(group.storeId, item.id, 1)}
                            aria-label={`Increase quantity of ${item.title}`}
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          className="coshop-cart-remove-btn"
                          onClick={() => handleQtyChange(group.storeId, item.id, -quantity)}
                          aria-label={`Remove ${item.title} from cart`}
                        >
                          <Trash2 size={19} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {safeGroups.length > 1 && (
                <div className="coshop-store-cart-footer">
                  <div className="coshop-store-subtotal-row">
                    <span className="coshop-store-subtotal-label">
                      Subtotal ({totalCount} {totalCount === 1 ? 'item' : 'items'})
                    </span>
                    <span className="coshop-store-subtotal-price">
                      {groupTotal != null ? money(groupCurrency, groupTotal) : 'At checkout'}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="coshop-store-checkout-btn"
                    disabled={!canCheckout}
                    onClick={() => checkoutGroup(group)}
                    aria-label={`Continue to checkout at ${group.storeName || 'store'}`}
                  >
                    Continue to checkout
                  </button>
                </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="coshop-cart-recom-col">
          <div className="coshop-order-summary">
            <h2>Order Summary</h2>
            <div className="coshop-summary-row">
              <span>Subtotal ({totalCountAll} {totalCountAll === 1 ? 'item' : 'items'})</span>
              <strong>{grandTotal != null ? money(currencies[0], grandTotal) : safeGroups.length ? 'See store totals' : '—'}</strong>
            </div>
            <div className="coshop-summary-row">
              <span>Delivery &amp; returns</span>
              <strong>Set by merchant</strong>
            </div>
            <div className="coshop-summary-row coshop-summary-total">
              <span>Total</span>
              <strong>{grandTotal != null ? money(currencies[0], grandTotal) : safeGroups.length ? 'At checkout' : '—'}</strong>
            </div>
            <button
              type="button"
              className="coshop-store-checkout-btn"
              disabled={!canCheckoutSummary}
              onClick={() => singleGroup && checkoutGroup(singleGroup)}
              aria-label={safeGroups.length > 1
                ? 'Checkout is per store — use each store button'
                : 'Proceed to checkout'}
            >
              {safeGroups.length > 1 ? 'Checkout by store' : 'Proceed to Checkout'}{' '}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <p className="coshop-secure-note">
              <ShieldCheck size={17} aria-hidden="true" /> You pay on the merchant&apos;s site
            </p>
          </div>

        </div>
      <div className="coshop-cart-trustbar">
        <span><Truck size={26} aria-hidden="true" /><b>Delivery<small>Terms set by each merchant</small></b></span>
        <span><Package size={26} aria-hidden="true" /><b>Returns<small>Per merchant policy</small></b></span>
        <span><ShieldCheck size={26} aria-hidden="true" /><b>Payment<small>On the merchant&apos;s site</small></b></span>
      </div>
      </div>
      {recs.length > 0 && (
            <div className="coshop-recom-card">
              <h2 className="coshop-recom-card-title">You might also like</h2>
              <div className="coshop-recom-items-list">
                {recs.map((item) => {
                  const isItemAdded = addedRecIds.includes(item.id);
                  const price = positivePrice(item.priceValue ?? item.price);
                  const image = item.image || item.thumbnail;
                  return (
                    <div key={item.id} className="coshop-recom-item-row">
                      {image && <img src={image} alt="" className="coshop-recom-thumb-img" loading="lazy" />}

                      <div className="coshop-recom-meta-block">
                        <h3 className="coshop-recom-item-title" title={item.title}>{item.title}</h3>
                        {(item.retailerName || item.variant) && (
                          <span className="coshop-recom-variant-label">{item.retailerName || item.variant}</span>
                        )}
                        <div className="coshop-recom-action-row">
                          <button
                            type="button"
                            className={`coshop-recom-add-btn ${isItemAdded ? 'added' : ''}`}
                            onClick={() => handleAddRec(item)}
                            disabled={isItemAdded}
                            aria-pressed={isItemAdded}
                            aria-label={isItemAdded ? `${item.title} added to cart` : `Add ${item.title} to cart`}
                          >
                            {isItemAdded ? (
                              <>
                                <Check size={12} strokeWidth={2.8} aria-hidden="true" />
                                <span>Added</span>
                              </>
                            ) : (
                              'Add to cart'
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="coshop-recom-price-col">
                        <span className="coshop-recom-price">
                          {price != null ? money('₹', price) : 'Check price'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

    </div>
  );
}
