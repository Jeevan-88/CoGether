import React, { useMemo, useState, useEffect } from 'react';
import { Sparkles, Users, User, ShieldCheck, TicketPercent, TrendingDown, Gift, ExternalLink, Trash2, Plus } from 'lucide-react';
import { analyseSplitCart, analyseCoupons, payableTotal, trackStatus, rewardsFor, fmtINR, MERCHANTS } from '../smartCart.js';
import { AFFILIATE_LINK_REL } from '../affiliate.js';
import './SmartShopPanel.css';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export default function SmartShopPanel({ cartItems = [], onRemoveItem, onStartRoom, onBrowse }) {
  const [coupons, setCoupons] = useState(() => load('coshop-coupons', []));
  const [draft, setDraft] = useState({ merchantId: 'amazon', code: '', percent: '', cap: '', minSpend: '' });
  const [tracked, setTracked] = useState(() => load('coshop-tracked', []));
  const [points, setPoints] = useState(() => load('coshop-points', 0));
  const [owners, setOwners] = useState(() => load('coshop-owners', {})); // slug -> me|friend|both
  const [notes, setNotes] = useState(() => load('coshop-notes', {}));
  useEffect(() => { localStorage.setItem('coshop-owners', JSON.stringify(owners)); }, [owners]);
  useEffect(() => { localStorage.setItem('coshop-notes', JSON.stringify(notes)); }, [notes]);
  const ownerOf = (item) => owners[item.slug || item.id] || 'both';

  useEffect(() => { localStorage.setItem('coshop-coupons', JSON.stringify(coupons)); }, [coupons]);
  useEffect(() => { localStorage.setItem('coshop-tracked', JSON.stringify(tracked)); }, [tracked]);
  useEffect(() => { localStorage.setItem('coshop-points', JSON.stringify(points)); }, [points]);

  const split = useMemo(() => analyseSplitCart(cartItems), [cartItems]);
  const groups = useMemo(() => analyseCoupons(split.groups, coupons), [split, coupons]);
  const payable = payableTotal(groups);
  const rewards = rewardsFor(points);
  const perPerson = { me: 0, friend: 0 };
  for (const g of groups) for (const item of g.items) {
    const share = item.indicativeUnit * (item.quantity || 1) * (g.payableIndicative / (g.indicativeTotal || 1));
    const o = ownerOf(item);
    if (o === 'both') { perPerson.me += share / 2; perPerson.friend += share / 2; }
    else perPerson[o] += share;
  }

  const trackItem = (item) => {
    const slug = item.slug || item.id;
    if (tracked.some((t) => t.slug === slug)) return;
    const min = item.price?.indicativeMin ?? item.indicativeMin ?? item.price ?? 0;
    setTracked((t) => [...t, { slug, title: item.title, target: min, history: [{ price: min, at: Date.now() }] }]);
  };
  const logPrice = (slug) => {
    const v = window.prompt('Price you saw on merchant site (₹)?');
    const price = Number(String(v || '').replace(/[^0-9.]/g, ''));
    if (!price) return;
    setTracked((t) => t.map((x) => x.slug === slug ? { ...x, history: [...x.history, { price, at: Date.now() }] } : x));
  };

  return (
    <section className="smartshop" data-testid="coshop-smart-panel" aria-label="Smart cart">
      <div className="smartshop-head">
        <h2><Sparkles size={20} /> Smart Cart</h2>
        <div className="smartshop-modes">
          <button type="button" className="smartshop-chip active"><User size={14} /> Solo</button>
          <button type="button" className="smartshop-chip" onClick={onStartRoom}><Users size={14} /> Shop with friends</button>
          <span className="smartshop-chip ghost"><ShieldCheck size={14} /> Trusted sellers only</span>
          <span className="smartshop-chip ghost"><Gift size={14} /> {rewards.tier} · {rewards.points} pts{rewards.nextAt ? ` · next ${rewards.nextAt}` : ''}</span>
        </div>
      </div>

      {cartItems.length === 0 ? (
        <div className="smartshop-empty">
          <p>Add lipstick, face wash, anything — AI splits it across Amazon / Myntra / Nykaa for the lowest indicative total.</p>
          <button type="button" className="smartshop-cta" onClick={onBrowse}>Browse trusted picks</button>
        </div>
      ) : (
        <>
          <div className="smartshop-summary" data-testid="coshop-split-summary">
            <div><span>One store (indicative)</span><strong>{fmtINR(split.singleStoreIndicative)}</strong></div>
            <div><span>Smart split</span><strong>{fmtINR(split.splitIndicative)}</strong></div>
            <div className="save"><span>You save ~</span><strong>{fmtINR(split.singleStoreIndicative - payable)}</strong></div>
            <div><span>Payable ~</span><strong>{fmtINR(payable)}</strong></div>
          </div>
          <div className="smartshop-summary" data-testid="coshop-duo-split">
            <div><span>🙋 You pay ~</span><strong>{fmtINR(perPerson.me)}</strong></div>
            <div><span>👯 Friend pays ~</span><strong>{fmtINR(perPerson.friend)}</strong></div>
            <div><span>Separate orders</span><strong>Each decides own</strong></div>
          </div>
          <p className="smartshop-note">Duo: assign each item Me / Friend / Both, discuss in notes, open your own merchant order — no screen sharing needed. {split.note} Coupons below are yours — paste codes from your apps, we pick the best per store. Checkout + address + payment on merchant site.</p>
          <div className="smartshop-groups">
            {groups.map((g) => (
              <article key={g.merchant.id} className="smartshop-group" style={{ '--m': g.merchant.color }}>
                <header><strong>{g.merchant.name}</strong><span>{g.items.length} item{g.items.length > 1 ? 's' : ''} · ~{fmtINR(g.payableIndicative)}</span></header>
                {g.coupon && <p className="smartshop-coupon-win"><TicketPercent size={14} /> {g.coupon.code} saves ~{fmtINR(g.coupon.off)}</p>}
                <ul>
                  {g.items.map((item, i) => (
                    <li key={`${item.slug || item.id}-${i}`}>
                      <span>{item.title} <em>~{fmtINR(item.indicativeUnit)}</em></span>
                      <span className="smartshop-item-actions">
                        <button type="button" title="Track price" onClick={() => trackItem(item)}><TrendingDown size={14} /></button>
                        <button type="button" title="Remove" onClick={() => onRemoveItem?.(item)}><Trash2 size={14} /></button>
                        <a href={g.merchant.searchUrl(item.merchant?.searchQuery || item.title)} target="_blank" rel={AFFILIATE_LINK_REL}
                           onClick={() => setPoints((p) => p + 10)}>Open <ExternalLink size={12} /></a>
                      </span>
                      <span className="smartshop-duo-row">
                        {['me','friend','both'].map((o) => (
                          <button key={o} type="button" className={ownerOf(item)===o?'on':''}
                            onClick={() => setOwners({ ...owners, [item.slug || item.id]: o })}>
                            {o==='me'?'Me':o==='friend'?'Friend':'Both'}</button>
                        ))}
                        <input placeholder="Discuss… e.g. shade?" value={notes[item.slug || item.id] || ''}
                          onChange={(e) => setNotes({ ...notes, [item.slug || item.id]: e.target.value })} />
                      </span>
                    </li>
                  ))}
                </ul>
                <a className="smartshop-cta" target="_blank" rel={AFFILIATE_LINK_REL}
                   href={g.merchant.searchUrl(g.items.map((x) => x.merchant?.searchQuery || x.title).join(' '))}
                   onClick={() => setPoints((p) => p + 25)}>
                  Buy on {g.merchant.name}{g.coupon ? ` · apply ${g.coupon.code} there` : ''}
                </a>
              </article>
            ))}
          </div>
        </>
      )}

      <div className="smartshop-tools">
        <form className="smartshop-coupon-form" onSubmit={(e) => { e.preventDefault(); if (!draft.code.trim()) return;
          setCoupons((c) => [...c, { ...draft, percent: Number(draft.percent) || 0, cap: Number(draft.cap) || 0, minSpend: Number(draft.minSpend) || 0 }]);
          setDraft({ ...draft, code: '' }); }}>
          <strong><TicketPercent size={15} /> Your coupons</strong>
          <select value={draft.merchantId} onChange={(e) => setDraft({ ...draft, merchantId: e.target.value })} aria-label="Merchant">
            {MERCHANTS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <input placeholder="Code" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
          <input placeholder="% off" inputMode="numeric" value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })} />
          <input placeholder="Cap ₹" inputMode="numeric" value={draft.cap} onChange={(e) => setDraft({ ...draft, cap: e.target.value })} />
          <button type="submit"><Plus size={14} /> Analyse</button>
          {coupons.map((c, i) => (
            <span key={i} className="smartshop-coupon-tag">{c.merchantId} · {c.code} {c.percent}%
              <button type="button" aria-label="Remove coupon" onClick={() => setCoupons(coupons.filter((_, j) => j !== i))}>×</button></span>
          ))}
        </form>

        <div className="smartshop-track">
          <strong><TrendingDown size={15} /> Price tracking</strong>
          {tracked.length === 0 && <span>Tap 📉 on a cart item. Log prices you see — alert at target.</span>}
          {tracked.map((t) => { const s = trackStatus(t); return (
            <div key={t.slug} className={`smartshop-track-row ${s.hitTarget ? 'hit' : ''}`}>
              <span>{t.title}</span><span>now {fmtINR(s.latest)} · low {fmtINR(s.lowest)} · {s.changePct}% {s.hitTarget ? '🎯 target hit' : ''}</span>
              <button type="button" onClick={() => logPrice(t.slug)}>Log price</button>
            </div>); })}
        </div>
      </div>
      <p className="smartshop-note">Rewards = CoShop points for using Smart Cart (not cash). Prices indicative, not live. Affiliate links earn commission only after programs activate — currently plain merchant links.</p>
    </section>
  );
}
