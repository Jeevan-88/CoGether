import React, { useId } from 'react';

/**
 * Original CoShop category artwork.
 *
 * Hand-authored inline SVG "3D-style" icons (layered gradients, soft ground
 * shadow, specular highlight, slight isometric offset) drawn for CoGether.
 * They replace the previously copied shop.com-style poster images and hover
 * WebM animations at the same size/placement, in a changed palette
 * (teal / violet / amber / coral instead of the reference pink-red set).
 * No external assets, no hotlinks. Motion is CSS (float + hover pop in
 * CoShopHub.css), so it stays smooth without video files.
 *
 * ids: holiday-sale | gifts | beauty | women | men | baby-toddler |
 *      sporting | home | fitness | food-drinks | toys-games | pet-supplies
 */

const PALETTES = {
  'holiday-sale': ['#0ea5a4', '#0f766e', '#99f6e4'],
  gifts: ['#8b5cf6', '#6d28d9', '#ddd6fe'],
  beauty: ['#f59e0b', '#d97706', '#fde68a'],
  women: ['#ec4899', '#be185d', '#fbcfe8'],
  men: ['#2563eb', '#1e40af', '#bfdbfe'],
  'baby-toddler': ['#38bdf8', '#0284c7', '#bae6fd'],
  sporting: ['#22c55e', '#15803d', '#bbf7d0'],
  home: ['#f97316', '#c2410c', '#fed7aa'],
  fitness: ['#64748b', '#334155', '#cbd5e1'],
  'food-drinks': ['#eab308', '#a16207', '#fef08a'],
  'toys-games': ['#a855f7', '#7e22ce', '#e9d5ff'],
  'pet-supplies': ['#14b8a6', '#0f766e', '#99f6e4']
};

function Shape({ id, g }) {
  const main = `url(#${g}-main)`;
  const dark = `url(#${g}-dark)`;
  const lite = `url(#${g}-lite)`;
  switch (id) {
    case 'holiday-sale': // price tag with sparkle
      return (<g>
        <path d="M28 14h34l26 26-40 40-26-26z" fill={main} />
        <path d="M28 14h34l26 26-8 8L46 14z" fill={lite} opacity=".55" />
        <circle cx="42" cy="28" r="6" fill="#fff" opacity=".9" />
        <path d="M66 58l3.5 8 8 3.5-8 3.5L66 81l-3.5-8-8-3.5 8-3.5z" fill="#fff" opacity=".95" />
      </g>);
    case 'gifts': // isometric gift box
      return (<g>
        <path d="M24 46l28-14 28 14v34l-28 14-28-14z" fill={main} />
        <path d="M52 32l28 14v34l-28 14z" fill={dark} />
        <path d="M20 34l32-16 32 16-32 16z" fill={lite} />
        <path d="M46 21l6-3 6 3v68l-6 3-6-3z" fill="#fff" opacity=".85" />
        <ellipse cx="40" cy="16" rx="11" ry="7" fill="none" stroke={dark} strokeWidth="6" transform="rotate(-24 40 16)" />
        <ellipse cx="64" cy="16" rx="11" ry="7" fill="none" stroke={main} strokeWidth="6" transform="rotate(24 64 16)" />
      </g>);
    case 'beauty': // serum dropper bottle
      return (<g>
        <rect x="44" y="10" width="16" height="14" rx="4" fill={dark} />
        <rect x="48" y="24" width="8" height="12" fill={lite} />
        <path d="M34 44c0-5 4-8 9-8h18c5 0 9 3 9 8v38c0 7-5 12-12 12H46c-7 0-12-5-12-12z" fill={main} />
        <path d="M40 44v38c0 5 3 8 7 9-6 0-10-4-10-9V44c0-3 1-5 3-6z" fill="#fff" opacity=".35" />
        <path d="M52 56c6 8 9 13 9 18a9 9 0 1 1-18 0c0-5 3-10 9-18z" fill="#fff" opacity=".92" />
      </g>);
    case 'women': // heeled shoe, side profile
      return (<g>
        <path d="M18 66c14 2 24-2 34-12l14-14c3-3 8-2 10 2l8 18c1 4-2 7-6 7H40c-8 0-16 0-22-1z" fill={main} />
        <path d="M18 66c6 1 14 1 22 1h38c4 0 7-3 6-7l2 8c1 4-2 7-6 7H24c-4 0-7-4-6-9z" fill={dark} />
        <path d="M74 68l4 22h8l-3-22z" fill={dark} />
        <path d="M30 62c10 0 18-4 26-12" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".5" />
        <circle cx="70" cy="34" r="6" fill={lite} />
      </g>);
    case 'men': // folded-collar shirt
      return (<g>
        <path d="M38 18l14 8 14-8 22 16-12 14-6-5v47H34V43l-6 5-12-14z" fill={main} />
        <path d="M70 43v47H52V26l14-8 22 16-12 14z" fill={dark} opacity=".45" />
        <path d="M38 18l14 14 14-14-14 8z" fill={lite} />
        <path d="M52 32v58" stroke="#fff" strokeWidth="4" opacity=".55" />
        <circle cx="52" cy="46" r="3" fill="#fff" /><circle cx="52" cy="60" r="3" fill="#fff" /><circle cx="52" cy="74" r="3" fill="#fff" />
      </g>);
    case 'baby-toddler': // pacifier
      return (<g>
        <circle cx="52" cy="70" r="17" fill="none" stroke={dark} strokeWidth="8" />
        <path d="M24 44c0-8 12-14 28-14s28 6 28 14c0 10-12 16-28 16S24 54 24 44z" fill={main} />
        <path d="M40 32c4-10 8-16 12-16s8 6 12 16c-8-3-16-3-24 0z" fill={lite} />
        <circle cx="52" cy="45" r="8" fill="#fff" opacity=".9" />
        <path d="M32 40c4-4 10-6 16-6" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".55" />
      </g>);
    case 'sporting': // sunglasses
      return (<g>
        <path d="M14 42h76l-4 24c-1 8-7 13-15 13H58c-5 0-8-3-10-8-2 5-5 8-10 8H33c-8 0-14-5-15-13z" fill={dark} />
        <path d="M22 50h20l-3 18c0 3-3 5-6 5s-6-2-7-5z" fill={main} />
        <path d="M62 50h20l-4 18c-1 3-4 5-7 5s-6-2-6-5z" fill={main} />
        <path d="M26 54l10-2-6 16-6 1zM66 54l10-2-6 16-6 1z" fill="#fff" opacity=".45" />
        <path d="M14 42l-4-12M90 42l4-12" stroke={main} strokeWidth="7" strokeLinecap="round" />
      </g>);
    case 'home': // isometric house
      return (<g>
        <path d="M52 14l38 30H66v42H38V44H14z" fill={main} />
        <path d="M52 14l38 30H66v42H52z" fill={dark} opacity=".5" />
        <path d="M52 14l38 30H76L52 26 28 44H14z" fill={lite} />
        <rect x="45" y="58" width="14" height="28" rx="6" fill="#fff" opacity=".92" />
        <circle cx="52" cy="46" r="6" fill="#fff" opacity=".85" />
      </g>);
    case 'fitness': // dumbbell
      return (<g transform="rotate(-18 52 52)">
        <rect x="30" y="46" width="44" height="12" rx="6" fill={dark} />
        <rect x="18" y="30" width="14" height="44" rx="6" fill={main} />
        <rect x="72" y="30" width="14" height="44" rx="6" fill={main} />
        <rect x="8" y="38" width="12" height="28" rx="6" fill={lite} />
        <rect x="84" y="38" width="12" height="28" rx="6" fill={lite} />
        <path d="M23 36v32M77 36v32" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".5" />
      </g>);
    case 'food-drinks': // takeaway cup
      return (<g>
        <path d="M58 8l10 4-8 24h-8z" fill={dark} />
        <path d="M30 34h44l-5 54c0 5-4 8-9 8H44c-5 0-9-3-9-8z" fill={main} />
        <path d="M52 34h22l-5 54c0 5-4 8-9 8h-8z" fill={dark} opacity=".4" />
        <rect x="27" y="26" width="50" height="10" rx="5" fill={lite} />
        <path d="M33 56h38l-1 12H34z" fill="#fff" opacity=".85" />
        <circle cx="52" cy="62" r="4" fill={main} />
      </g>);
    case 'toys-games': // game controller
      return (<g>
        <path d="M28 34h48c12 0 20 12 22 28 1 10-6 16-14 12L70 66H34L20 74c-8 4-15-2-14-12 2-16 10-28 22-28z" fill={main} />
        <path d="M52 34h24c12 0 20 12 22 28 1 10-6 16-14 12L70 66H52z" fill={dark} opacity=".45" />
        <path d="M30 46v16M22 54h16" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
        <circle cx="72" cy="48" r="5" fill="#fff" /><circle cx="84" cy="58" r="5" fill={lite} />
        <circle cx="60" cy="58" r="5" fill="#fff" opacity=".8" />
      </g>);
    case 'pet-supplies': // paw over bowl
      return (<g>
        <path d="M20 62h64c0 16-12 28-32 28S20 78 20 62z" fill={main} />
        <path d="M52 62h32c0 16-12 28-32 28z" fill={dark} opacity=".45" />
        <ellipse cx="52" cy="62" rx="32" ry="7" fill={lite} />
        <ellipse cx="52" cy="40" rx="13" ry="11" fill={main} />
        <circle cx="30" cy="30" r="7" fill={main} /><circle cx="44" cy="20" r="7" fill={main} />
        <circle cx="60" cy="20" r="7" fill={main} /><circle cx="74" cy="30" r="7" fill={main} />
      </g>);
    default:
      return (<g><circle cx="52" cy="52" r="34" fill={main} /><circle cx="40" cy="40" r="12" fill="#fff" opacity=".4" /></g>);
  }
}

export default function CategoryArt3D({ id, className = '', title }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = `ca${raw}`;
  const [main, dark, lite] = PALETTES[id] || PALETTES.gifts;
  return (
    <svg
      viewBox="0 0 104 104"
      className={`coshop-category-art ${className}`}
      role={title ? 'img' : 'presentation'}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={`${g}-main`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={lite} /><stop offset="45%" stopColor={main} /><stop offset="100%" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${g}-dark`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={main} /><stop offset="100%" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${g}-lite`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor={lite} />
        </linearGradient>
      </defs>
      <ellipse cx="52" cy="94" rx="30" ry="6" fill="#0f172a" opacity="0.16" />
      <Shape id={id} g={g} />
      <ellipse cx="36" cy="26" rx="16" ry="7" fill="#fff" opacity="0.22" transform="rotate(-24 36 26)" />
    </svg>
  );
}
