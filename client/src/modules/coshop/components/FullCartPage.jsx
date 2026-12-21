import React, { useState, useEffect } from 'react';
import { Trash2, MoreHorizontal, Plus, Minus, ArrowRight, Check, ShoppingCart, Truck, Package, ShieldCheck, Heart } from 'lucide-react';
import './FullCartPage.css';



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
          const updatedItems = g.items
            .map((item) => {
              if (item.id !== itemId) return item;
              const newQty = item.quantity + delta;
              return newQty > 0 ? { ...item, quantity: newQty } : null;
            })
            .filter(Boolean);
          return { ...g, items: updatedItems };
        })
        .filter((g) => g.items.length > 0)
    );

    if (onUpdateQuantity) {
      onUpdateQuantity(storeId, itemId, delta);
    }
  };

  const handleAddRec = (item) => {
    setAddedRecIds((prev) => [...prev, item.id]);
    if (onAddRecommendation) {
      onAddRecommendation(item);
    }
  };

  const allItems = groups.flatMap((g) => g.items);
  const totalCountAll = allItems.reduce((n, it) => n + it.quantity, 0);
  const grandTotal = allItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const fmt = (v) => '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="coshop-full-cart-page" data-testid="coshop-full-cart-page">
      <div className="coshop-cart-head"><ShoppingCart size={40} strokeWidth={1.8} />
        <div><h1 className="coshop-cart-main-heading">Your Cart <span>({totalCountAll})</span></h1>
        <p>Review your items and proceed to checkout.</p></div></div>

      <div className="coshop-cart-grid-layout">
        {/* Left Column: Multi-Store Carts */}
        <div className="coshop-cart-stores-col">
          {groups.length === 0 ? (
            <div className="coshop-empty-cart-card" style={{
              background: '#ffffff', border: '1px solid #ececef', borderRadius: '18px',
              padding: '48px 28px', textAlign: 'center', color: '#4b5563'
            }}>
              <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: '#111827' }}>Your CoShop bag is empty</h3>
              <p style={{ margin: 0, fontSize: '14px', color: '#6b7280' }}>
                Add something you love.
              </p>
            </div>
          ) : groups.map((group) => {
            const groupTotal = group.items.reduce((sum, it) => sum + it.price * it.quantity, 0);
            const totalCount = group.items.reduce((sum, it) => sum + it.quantity, 0);
            const currency = group.items[0]?.currency || '$';

            return (
              <div key={group.storeId} className="coshop-store-cart-card">
                {/* Store Header */}
                <div className="coshop-store-cart-header">
                  <div className="coshop-store-brand-badge-wrap">
                    <span className="coshop-store-badge-avatar">{group.storeLogo}</span>
                    <div className="coshop-store-badge-meta">
                      <span className="coshop-store-title-text">{group.storeName}</span>
                      <span className="coshop-store-rating-text">{group.storeRating}</span>
                    </div>
                  </div>
                  <button type="button" className="coshop-store-menu-btn" aria-label="Store options">
                    <MoreHorizontal size={18} />
                  </button>
                </div>

                {/* Items in Store */}
                <div className="coshop-store-items-list">
                  {group.items.map((item) => (
                    <div key={item.id} className="coshop-cart-item-row">
                      <img src={item.thumbnail} alt={item.title} className="coshop-cart-item-img" />
                      <div className="coshop-cart-item-details">
                        <div className="coshop-cart-item-title-row">
                          <h3 className="coshop-cart-item-title">{item.title}</h3>
                          <span className="coshop-cart-item-unit-price">
                            {currency}{Number(item.price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        <span className="coshop-cart-item-variant">{item.variant}</span>

                        <div className="coshop-cart-item-controls-row">
                          <div className="coshop-cart-qty-counter">
                            <button
                              type="button"
                              className="coshop-cart-counter-btn"
                              onClick={() => handleQtyChange(group.storeId, item.id, -1)}
                              aria-label="Decrease quantity"
                            >
                              {item.quantity === 1 ? <Trash2 size={13} /> : '−'}
                            </button>
                            <span className="coshop-cart-counter-val">{item.quantity}</span>
                            <button
                              type="button"
                              className="coshop-cart-counter-btn"
                              onClick={() => handleQtyChange(group.storeId, item.id, 1)}
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>

                          <button type="button" className="coshop-cart-save-later-btn">
                            Save for later
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Subtotal & Green Checkout Button */}
                <div className="coshop-store-cart-footer">
                  <div className="coshop-store-subtotal-row">
                    <span className="coshop-store-subtotal-label">
                      Subtotal ({totalCount} {totalCount === 1 ? 'item' : 'items'})
                    </span>
                    <span className="coshop-store-subtotal-price">
                      {currency}{groupTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="coshop-store-checkout-btn"
                    onClick={() => {
                      if (onCheckoutGroup) onCheckoutGroup(group);
                      else if (group.checkoutUrl) window.open(group.checkoutUrl, '_blank', 'noopener,noreferrer');
                    }}
                  >
                    Continue to checkout
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="coshop-cart-recom-col">
          <div className="coshop-order-summary">
            <h2>Order Summary</h2>
            <div className="coshop-summary-row"><span>Subtotal ({totalCountAll} {totalCountAll === 1 ? 'item' : 'items'})</span><strong>{fmt(grandTotal)}</strong></div>
            <div className="coshop-summary-row"><span>Delivery</span><strong className="coshop-free">Free</strong></div>
            <div className="coshop-summary-row coshop-summary-total"><span>Total</span><strong>{fmt(grandTotal)}</strong></div>
            <button type="button" className="coshop-store-checkout-btn" disabled={groups.length === 0}
              onClick={() => groups[0] && onCheckoutGroup && onCheckoutGroup(groups[0])}>
              Proceed to Checkout <ArrowRight size={18} /></button>
            <p className="coshop-secure-note"><ShieldCheck size={17} /> Secure and encrypted checkout</p>
          </div>
          <div className="coshop-recom-card">
            <h2 className="coshop-recom-card-title">You might also like</h2>
            
            <div className="coshop-recom-items-list">
              {recommendations.map((item) => {
                const isItemAdded = addedRecIds.includes(item.id);
                return (
                  <div key={item.id} className="coshop-recom-item-row">
                    <img src={item.image || item.thumbnail} alt={item.title} className="coshop-recom-thumb-img" />
                    
                    <div className="coshop-recom-meta-block">
                      <h4 className="coshop-recom-item-title">{item.title}</h4>
                      <span className="coshop-recom-variant-label">{item.retailerName || item.variant}</span>
                      
                      <div className="coshop-recom-action-row">
                        <button
                          type="button"
                          className={`coshop-recom-add-btn ${isItemAdded ? 'added' : ''}`}
                          onClick={() => handleAddRec(item)}
                        >
                          {isItemAdded ? (
                            <>
                              <Check size={12} strokeWidth={2.8} />
                              <span>Added</span>
                            </>
                          ) : (
                            'Add to cart'
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="coshop-recom-price-col">
                      <span className="coshop-recom-price">₹{Number(item.priceValue ?? item.price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="coshop-cart-trustbar">
        <span><Truck size={26} /><b>Free Delivery<small>On all orders</small></b></span>
        <span><Package size={26} /><b>Easy Returns<small>Within 7 days</small></b></span>
        <span><ShieldCheck size={26} /><b>Secure Payments<small>100% protected</small></b></span>
      </div>
    </div>
  );
}
