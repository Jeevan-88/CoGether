import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Scale, Send, Sparkles, Trash2, User, X } from 'lucide-react';
import { STOREFRONT_PRODUCTS, matchRank } from '../storefront.js';
import './AIShoppingAssistantModal.css';

/**
 * CoShop catalogue assistant.
 *
 * Grounding contract (do not weaken):
 * - The only enabled provider searches the CoShop catalogue that already
 *   ships with the client. It makes no network call and spends nothing.
 * - A provider returns structured intent plus catalogue product IDs only.
 *   This component re-reads every title, price and merchant from the
 *   catalogue entry itself and silently drops IDs that are not in the
 *   catalogue, so a provider cannot invent a product or a price here.
 * - Catalogue prices are indicative, not live. The catalogue carries no
 *   ratings, review counts or stock levels, so none are shown or implied.
 *
 * Future Bedrock path (not wired up): a model may only be called from a
 * CoGether server endpoint — never from the browser, which must never hold
 * AWS credentials. That endpoint would implement this same provider shape
 * ({ id, label, advise({ query, catalogue, lastProductIds }) }) and return
 * intent + catalogue IDs for validation above. Free-text model copy must
 * not be rendered as product facts.
 */

const MAX_RESULTS = 6;
const MAX_QUERY_LENGTH = 240;

const CATEGORY_ALIASES = [
  ['beauty', ['beauty', 'skin care', 'skincare', 'makeup', 'cosmetics']],
  ['women', ['women', 'woman', 'ladies', 'female']],
  ['men', ['men', 'man', 'gents', 'male']],
  ['electronics', ['electronics', 'electronic', 'gadgets', 'gadget', 'tech']],
  ['fitness', ['fitness', 'gym', 'workout', 'nutrition']],
  ['sporting', ['sporting goods', 'sporting', 'sports', 'sport']],
  ['food-drinks', ['food and drinks', 'food & drinks', 'food', 'drinks', 'grocery', 'groceries', 'snacks']],
  ['home', ['home', 'household', 'furniture', 'decor']],
  ['pet-supplies', ['pet supplies', 'pets', 'pet', 'dog', 'cat']],
  ['baby-toddler', ['baby and toddler', 'baby', 'toddler', 'infant', 'newborn']],
  ['toys-games', ['toys and games', 'toys & games', 'toys', 'toy', 'board games']],
];

const MERCHANTS = ['Amazon', 'Myntra', 'Nykaa', 'Flipkart', 'AJIO'];

// A term matches a product when any of its alternatives appears in the
// catalogue text. Alternatives stay within the same product type: asking
// for headphones must not quietly return earbuds.
const TERM_ALTERNATIVES = {
  shoe: ['shoe', 'sneaker', 'trainer'],
  sneaker: ['sneaker', 'shoe', 'trainer'],
  trainer: ['trainer', 'shoe', 'sneaker'],
  headphone: ['headphone'],
  earbud: ['earbud', 'earphone'],
  bud: ['earbud'],
  earphone: ['earphone', 'earbud'],
  mobile: ['smartphone', 'phone'],
  phone: ['phone', 'smartphone'],
  smartphone: ['smartphone', 'phone'],
  tv: ['tv', 'television'],
  television: ['television', 'tv'],
  laptop: ['laptop'],
  notebook: ['laptop'],
  tshirt: ['t-shirt', 'shirt', 'tee'],
  tee: ['tee', 't-shirt', 'shirt'],
  handbag: ['handbag', 'tote'],
  tote: ['tote', 'handbag'],
  backpack: ['backpack'],
  sofa: ['sofa', 'couch'],
  couch: ['couch', 'sofa'],
  perfume: ['perfume', 'fragrance'],
  fragrance: ['fragrance', 'perfume'],
  watch: ['watch', 'smartwatch'],
  smartwatch: ['smartwatch', 'watch'],
  kurti: ['kurti', 'kurta'],
  kurta: ['kurta', 'kurti'],
  spf: ['spf', 'sunscreen'],
  sunscreen: ['sunscreen', 'spf'],
  dumbbell: ['dumbbell'],
  weights: ['dumbbell', 'kettlebell'],
  coding: ['laptop'],
  programming: ['laptop'],
};

const STOPWORDS = new Set([
  'a', 'an', 'the', 'i', 'me', 'my', 'we', 'please', 'find', 'show', 'get',
  'give', 'list', 'want', 'need', 'looking', 'look', 'search', 'buy', 'for',
  'some', 'any', 'good', 'nice', 'recommend', 'recommended', 'suggest',
  'suggestion', 'suggestions', 'option', 'options', 'product', 'products',
  'item', 'items', 'pick', 'picks', 'in', 'on', 'from', 'with', 'and', 'or',
  'of', 'to', 'at', 'is', 'are', 'under', 'below', 'within', 'upto', 'max',
  'maximum', 'min', 'minimum', 'above', 'over', 'least', 'more', 'less',
  'than', 'between', 'around', 'about', 'approx', 'approximately', 'near',
  'budget', 'price', 'priced', 'range', 'rs', 'inr', 'rupee', 'rupees',
  'compare', 'comparison', 'vs', 'versus', 'difference', 'which', 'one',
  'should', 'choose', 'better', 'best', 'top', 'cheapest', 'cheaper',
  'lowest', 'premium', 'expensive', 'highest', 'costliest', 'ear', 'gift', 'idea',
]);

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/(\w)'s\b/g, '$1')
    .replace(/&/g, ' and ')
    .replace(/(\d)\s*(kg|ml|gb|tb|mm|cm|g|l)\b/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('ses')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function tokenize(text) {
  // Deliberately cheaper than normalize(): this runs over every catalogue
  // row when the search index is built.
  return String(text || '')
    .toLowerCase()
    .replace(/(\d)\s*(kg|ml|gb|tb|mm|cm|g|l)\b/g, '$1$2')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(stem);
}

export function formatRupees(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

// One money amount: ₹3,000 / Rs 3k / 3.5 thousand / 1.5 lakh / ₹80k.
// A bare number only counts when a currency, unit or budget word anchors
// it, so sizes and model numbers (SPF 50, 1 kg, 100 ml) are never budgets.
const AMOUNT = String.raw`(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac|crore|cr|rupees|rs)?\b`;
const ANCHORED_AMOUNT = String.raw`(?:(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac|crore|cr|rupees|rs)?|(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac|crore|cr|rupees|rs))\b`;

function amountValue(numberPart, unitPart) {
  const base = Number(String(numberPart).replace(/,/g, ''));
  if (!Number.isFinite(base) || base <= 0) return null;
  const unit = (unitPart || '').toLowerCase();
  if (unit === 'k' || unit === 'thousand') return base * 1000;
  if (unit === 'lakh' || unit === 'lac') return base * 100000;
  if (unit === 'crore' || unit === 'cr') return base * 10000000;
  return base;
}

function readAmount(match, offset = 1) {
  if (!match) return null;
  // ANCHORED_AMOUNT has two alternatives (currency-first / unit-first).
  if (match[offset] !== undefined || match[offset + 2] !== undefined) {
    return amountValue(match[offset] ?? match[offset + 2], match[offset + 1] ?? match[offset + 3]);
  }
  return amountValue(match[offset], match[offset + 1]);
}

/**
 * Parse budget / category / merchant / sort / compare intent out of a
 * shopper's words. Pure and exported so it can be unit-tested directly.
 */
export function parseShoppingQuery(rawQuery) {
  const original = String(rawQuery || '').slice(0, MAX_QUERY_LENGTH);
  let text = ` ${normalize(original)} `;
  const parsed = {
    original: original.trim(),
    minPrice: null,
    maxPrice: null,
    budgetLabel: null,
    categories: [],
    merchant: null,
    sort: 'relevance',
    wantsBest: false,
    compare: false,
    terms: [],
  };
  if (!parsed.original) return parsed;

  parsed.compare = /\b(compare|comparison|vs\.?|versus|difference between|which one|which is better|which should i buy)\b/.test(text);
  if (/\b(cheapest|lowest price|low price|budget friendly)\b/.test(text)) parsed.sort = 'price-asc';
  if (/\b(most expensive|premium|highest price|costliest)\b/.test(text)) parsed.sort = 'price-desc';
  parsed.wantsBest = /\b(best|top rated|highly rated)\b/.test(text);

  const take = (regex, apply) => {
    const match = text.match(regex);
    if (!match) return false;
    apply(match);
    text = text.replace(match[0], ' ');
    return true;
  };

  // Range first: "between ₹1,000 and ₹3,000", "₹1000-3000", "1k to 3k".
  // "between 1000 and 3000" is anchored by the word between itself.
  const bareRange = take(/\bbetween\s+(\d[\d,]*)\s+(?:and|to|-)\s*(\d[\d,]*)\b/, (match) => {
    const low = amountValue(match[1]);
    const high = amountValue(match[2]);
    if (low && high) {
      parsed.minPrice = Math.min(low, high);
      parsed.maxPrice = Math.max(low, high);
    }
  });
  const ranged = bareRange || take(
    new RegExp(String.raw`(?<![a-z0-9])(?:between\s+)?${ANCHORED_AMOUNT}\s*(?:-|–|—|to|and)\s*${AMOUNT}`),
    (match) => {
      const low = readAmount(match, 1);
      const high = amountValue(match[5], match[6]);
      if (low && high) {
        parsed.minPrice = Math.min(low, high);
        parsed.maxPrice = Math.max(low, high);
      }
    },
  );

  if (!ranged) {
    take(new RegExp(String.raw`\b(?:around|about|approx(?:imately)?|near)\s+${ANCHORED_AMOUNT}`), (match) => {
      const target = readAmount(match, 1);
      if (target) {
        parsed.minPrice = Math.round(target * 0.8);
        parsed.maxPrice = Math.round(target * 1.2);
        parsed.budgetLabel = `around ${formatRupees(target)} (±20%)`;
      }
    });
    take(new RegExp(String.raw`\b(?:under|below|within|up\s*to|upto|max(?:imum)?|less than|not more than|<=?)\s*${AMOUNT}`), (match) => {
      parsed.maxPrice = amountValue(match[1], match[2]);
    });
    take(new RegExp(String.raw`\b(?:above|over|at\s+least|min(?:imum)?|more than|>=?)\s*${AMOUNT}`), (match) => {
      parsed.minPrice = amountValue(match[1], match[2]);
    });
    // "budget is 3000" / "budget 3k" — the word budget anchors the number.
    if (parsed.maxPrice === null) {
      take(new RegExp(String.raw`\bbudget(?:\s+is)?\s*(?:of\s*)?${AMOUNT}`), (match) => {
        parsed.maxPrice = amountValue(match[1], match[2]);
      });
    }
    // A lone anchored amount ("running shoes ₹3,000", "shoes for 3k") is
    // read as a ceiling, and the interpretation chips say so out loud.
    if (parsed.maxPrice === null && parsed.minPrice === null) {
      take(new RegExp(String.raw`(?<![a-z0-9])(?:for\s+)?${ANCHORED_AMOUNT}`), (match) => {
        parsed.maxPrice = readAmount(match, 1);
      });
    }
  }

  if (!parsed.budgetLabel) {
    if (parsed.minPrice !== null && parsed.maxPrice !== null) {
      parsed.budgetLabel = `${formatRupees(parsed.minPrice)}–${formatRupees(parsed.maxPrice)}`;
    } else if (parsed.maxPrice !== null) {
      parsed.budgetLabel = `up to ${formatRupees(parsed.maxPrice)}`;
    } else if (parsed.minPrice !== null) {
      parsed.budgetLabel = `${formatRupees(parsed.minPrice)} and above`;
    }
  }

  // Categories: word-boundary alias match, longest alias wins per category.
  const categoryWords = [];
  for (const [category, aliases] of CATEGORY_ALIASES) {
    const hit = aliases
      .slice()
      .sort((a, b) => b.length - a.length)
      .find((alias) => new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text));
    if (hit) {
      parsed.categories.push(category);
      categoryWords.push(...tokenize(hit));
    }
  }

  for (const merchant of MERCHANTS) {
    if (new RegExp(`\\b${merchant.toLowerCase()}\\b`).test(text)) {
      parsed.merchant = merchant;
      break;
    }
  }

  if (parsed.categories.length > 1 && parsed.categories.includes('food-drinks')
    && (parsed.categories.includes('pet-supplies') || parsed.categories.includes('baby-toddler'))
    && !/\b(grocery|groceries|snacks)\b/.test(text)) {
    // "dog food" / "baby food" is pet/baby, not the food-and-drinks aisle.
    parsed.categories = parsed.categories.filter((c) => c !== 'food-drinks');
  }
  // Concrete nouns stay as terms ("dog food" must match dog food, not any
  // pet product); pure category words are dropped so synonyms still work.
  const canonical = new Set(['beauty', 'women', 'men', 'electronic', 'fitness',
    'sporting', 'food', 'drink', 'home', 'pet', 'baby', 'toddler', 'toy', 'game', 'dog', 'cat']);
  const drop = new Set([
    ...categoryWords.filter((word) => !canonical.has(word)),
    ...(parsed.merchant ? [parsed.merchant.toLowerCase()] : []),
  ]);
  parsed.terms = [...new Set(tokenize(text).filter((word) => !STOPWORDS.has(word) && !drop.has(word)))];
  return parsed;
}

function productPrice(product) {
  const value = Number(product?.priceValue ?? product?.price);
  return Number.isFinite(value) && value > 0 ? value : null;
}

const ALTERNATIVE_TOKENS = new Map();
function alternativeTokens(term) {
  if (!ALTERNATIVE_TOKENS.has(term)) {
    ALTERNATIVE_TOKENS.set(term, (TERM_ALTERNATIVES[term] || [term]).map((alt) => tokenize(alt)));
  }
  return ALTERNATIVE_TOKENS.get(term);
}

function termMatches(term, haystackTokens) {
  return alternativeTokens(term).some((parts) => parts.every((part) => {
    if (haystackTokens.has(part)) return true;
    // Prefix match for longer words only ("run" -> "running"); short words
    // must match a whole token so "cat" never matches "category".
    if (part.length < 4) return false;
    for (const token of haystackTokens) {
      if (token.startsWith(part)) return true;
    }
    return false;
  }));
}

// Tokenising 12k+ catalogue rows on every keystroke-query would jank on a
// phone, so each catalogue array is indexed once and cached by identity.
const INDEX_CACHE = new WeakMap();
const CATEGORY_TOKENS = new Map();

function indexedCatalogue(catalogue) {
  if (!Array.isArray(catalogue)) return { entries: [], byId: new Map() };
  let cached = INDEX_CACHE.get(catalogue);
  if (cached) return cached;
  const entries = [];
  const byId = new Map();
  for (const product of catalogue) {
    if (!product?.id || !product?.title) continue;
    const fields = [
      [new Set(tokenize(`${product.title} ${product.variant || ''}`)), 12],
      [new Set(tokenize(product.subcategory || '')), 10],
      [new Set(tokenize(product.brand || '')), 6],
      [new Set(tokenize(product.searchText || '')), 5],
      [new Set(tokenize(product.description || '')), 2],
    ];
    const allTokens = new Set();
    for (const [tokens] of fields) for (const token of tokens) allTokens.add(token);
    // Category words are search terms too ("women dress", "dog food").
    const categoryKey = `${product.category || ''}|${product.categoryLabel || ''}`;
    if (!CATEGORY_TOKENS.has(categoryKey)) {
      CATEGORY_TOKENS.set(categoryKey, tokenize(categoryKey.replace('|', ' ')));
    }
    for (const token of CATEGORY_TOKENS.get(categoryKey)) allTokens.add(token);
    const entry = {
      product,
      price: productPrice(product),
      fields,
      allTokens,
      rank: typeof matchRank === 'function' ? matchRank(product) : 1,
      phraseText: `${product.title} ${product.subcategory || ''}`.toLowerCase(),
    };
    entries.push(entry);
    byId.set(product.id, product);
  }
  cached = { entries, byId };
  INDEX_CACHE.set(catalogue, cached);
  return cached;
}

function scoreEntry(entry, parsed) {
  const { product } = entry;
  for (const term of parsed.terms) {
    if (!termMatches(term, entry.allTokens)) return -1;
  }
  let score = 0;
  for (const term of parsed.terms) {
    let best = 0;
    for (const [tokens, weight] of entry.fields) {
      if (termMatches(term, tokens)) best = Math.max(best, weight);
    }
    if (best === 0) return -1; // every meaningful word must be grounded
    score += best;
  }
  if (parsed.terms.length > 1 && entry.phraseText.includes(parsed.terms.join(' '))) score += 20;
  // Curated first; implausible colour variants (mustard serum) last.
  score += entry.rank === 0 ? 8 : entry.rank === 1 ? 2 : -6;
  if (parsed.categories.includes(product.category)) score += 3;
  if (parsed.sort === 'relevance' && parsed.maxPrice && entry.price) {
    score += Math.min(2, (entry.price / parsed.maxPrice) * 2);
  }
  return score;
}

function passesConstraints(product, parsed, { ignoreBudget = false, ignoreCategory = false, ignoreMerchant = false } = {}) {
  const price = productPrice(product);
  if (!ignoreBudget) {
    if (parsed.maxPrice !== null && (price === null || price > parsed.maxPrice)) return false;
    if (parsed.minPrice !== null && (price === null || price < parsed.minPrice)) return false;
  }
  if (!ignoreCategory && parsed.categories.length && !parsed.categories.includes(product.category)) return false;
  if (!ignoreMerchant && parsed.merchant
    && normalize(product.retailerName || product.merchant) !== normalize(parsed.merchant)) return false;
  return true;
}

function rankMatches(catalogue, parsed, options) {
  const scored = [];
  for (const entry of indexedCatalogue(catalogue).entries) {
    if (!passesConstraints(entry.product, parsed, options)) continue;
    const score = scoreEntry(entry, parsed);
    if (score >= 0) scored.push({ product: entry.product, score });
  }
  scored.sort((a, b) => {
    if (parsed.sort === 'price-asc') return (productPrice(a.product) ?? Infinity) - (productPrice(b.product) ?? Infinity);
    if (parsed.sort === 'price-desc') return (productPrice(b.product) ?? 0) - (productPrice(a.product) ?? 0);
    return b.score - a.score
      || (a.product.listingType === 'curated' ? 0 : 1) - (b.product.listingType === 'curated' ? 0 : 1)
      || (productPrice(a.product) ?? Infinity) - (productPrice(b.product) ?? Infinity);
  });
  return scored.map((entry) => entry.product);
}

// Variant listings would flood results with near-identical rows; keep one
// row per product type + colour so the six shown are genuinely different.
function diversify(products, limit = MAX_RESULTS) {
  const seen = new Set();
  const out = [];
  const rest = [];
  for (const product of products) {
    const colour = normalize(String(product.variant || '').split('·')[0]);
    const key = `${normalize(product.subcategory || product.title)}|${colour}`;
    if (seen.has(key)) {
      rest.push(product);
      continue;
    }
    seen.add(key);
    out.push(product);
    if (out.length >= limit) return out;
  }
  // Colour-specific searches ("black running shoes") differ only by size;
  // fill remaining slots with those sizes rather than showing one card.
  return [...out, ...rest].slice(0, limit);
}

function searchWithRelaxation(catalogue, parsed) {
  const exact = rankMatches(catalogue, parsed);
  if (exact.length || parsed.terms.length < 2) {
    return { matches: exact, droppedTerms: [] };
  }
  // No catalogue row covers every word ("coding laptop"). Drop one word at
  // a time, earliest first, and report exactly which word was dropped.
  for (let i = 0; i < parsed.terms.length; i += 1) {
    const terms = parsed.terms.filter((_, index) => index !== i);
    const matches = rankMatches(catalogue, { ...parsed, terms });
    if (matches.length) return { matches, droppedTerms: [parsed.terms[i]] };
  }
  for (let i = parsed.terms.length - 1; i >= 0; i -= 1) {
    const matches = rankMatches(catalogue, { ...parsed, terms: [parsed.terms[i]] });
    if (matches.length) {
      return { matches, droppedTerms: parsed.terms.filter((_, index) => index !== i) };
    }
  }
  return { matches: [], droppedTerms: [] };
}

function compareSides(query, parsed) {
  let text = normalize(query)
    .replace(/\b(compare|comparison|difference between|which one|which is better|which should i buy|better)\b/g, ' ')
    .replace(/\b(under|below|within|up to|upto|above|over|around|about)\s+(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?\s*(?:k|thousand|lakh|lac|crore|cr)?\b/g, ' ')
    .replace(/(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d+)?\s*(?:k|thousand|lakh|lac|crore|cr)?\b/g, ' ')
    .trim();
  const parts = text.split(/\bvs\.?\b|\bversus\b|\band\b|,/)
    .map((part) => part.trim())
    .filter((part) => /[a-z0-9]/.test(part) && tokenize(part).some((word) => !STOPWORDS.has(word)));
  return parts.length ? parts : (parsed.terms.length ? [parsed.terms.join(' ')] : []);
}

function adviseCompare(catalogue, parsed, lastProductIds) {
  const { byId } = indexedCatalogue(catalogue);
  const sides = compareSides(parsed.original, parsed);

  if (sides.length < 2 && !sides[0]) {
    const previous = (lastProductIds || []).map((id) => byId.get(id)).filter(Boolean);
    if (previous.length >= 2) {
      return { kind: 'compare', parsed, productIds: previous.slice(0, 2).map((p) => p.id), actions: [] };
    }
    return {
      kind: 'empty', parsed, productIds: [], emptyReason: 'compare-needs-two',
      actions: [{ label: 'Compare earbuds vs headphones', prompt: 'Compare wireless earbuds vs noise cancelling headphones' }],
    };
  }

  if (sides.length >= 2) {
    const chosen = [];
    for (const side of sides.slice(0, 3)) {
      const sideParsed = { ...parseShoppingQuery(side), categories: parsed.categories, merchant: parsed.merchant, minPrice: parsed.minPrice, maxPrice: parsed.maxPrice, sort: 'relevance' };
      if (!sideParsed.terms.length) continue;
      const { matches } = searchWithRelaxation(catalogue, sideParsed);
      const pick = matches.find((product) => !chosen.some((entry) => entry.id === product.id));
      if (pick) chosen.push(pick);
    }
    if (chosen.length >= 2) {
      return { kind: 'compare', parsed, productIds: chosen.map((p) => p.id), actions: [] };
    }
    return {
      kind: 'empty', parsed, productIds: chosen.map((p) => p.id),
      emptyReason: 'compare-unresolved',
      actions: [{ label: 'Compare earbuds vs headphones', prompt: 'Compare wireless earbuds vs noise cancelling headphones' }],
    };
  }

  // "Compare the cheapest headphones" — compare the top catalogue matches.
  const { matches, droppedTerms } = searchWithRelaxation(catalogue, parsed);
  const top = diversify(matches, 3);
  if (top.length >= 2) {
    return { kind: 'compare', parsed, productIds: top.map((p) => p.id), droppedTerms, actions: [] };
  }
  return {
    kind: 'empty', parsed, productIds: top.map((p) => p.id),
    emptyReason: 'compare-unresolved', actions: [],
  };
}

/**
 * The local catalogue provider. Returns intent + catalogue IDs only; the
 * component renders all facts from the catalogue entries themselves.
 */
export function adviseFromCatalogue({ query, catalogue = STOREFRONT_PRODUCTS, lastProductIds = [] } = {}) {
  const parsed = parseShoppingQuery(query);

  if (!parsed.original) {
    return { kind: 'empty', parsed, productIds: [], emptyReason: 'blank', actions: [] };
  }
  if (!indexedCatalogue(catalogue).entries.length) {
    return { kind: 'empty', parsed, productIds: [], emptyReason: 'catalogue-empty', actions: [] };
  }
  if (parsed.compare) return adviseCompare(catalogue, parsed, lastProductIds);

  if (!parsed.terms.length && !parsed.categories.length && parsed.maxPrice === null && parsed.minPrice === null) {
    return {
      kind: 'empty', parsed, productIds: [], emptyReason: 'too-vague',
      actions: [
        { label: 'Running shoes under ₹3,000', prompt: 'Running shoes under ₹3000' },
        { label: 'Beauty under ₹1,000', prompt: 'Beauty under ₹1000' },
      ],
    };
  }

  const { matches, droppedTerms } = searchWithRelaxation(catalogue, parsed);
  if (matches.length) {
    const shown = diversify(matches);
    const actions = shown.length >= 2
      ? [{ label: 'Compare the top two', compareIds: shown.slice(0, 2).map((p) => p.id) }]
      : [];
    if (parsed.sort !== 'price-asc') {
      actions.push({ label: 'Show cheapest first', prompt: `Cheapest ${parsed.original}` });
    }
    return {
      kind: 'results', parsed, droppedTerms,
      productIds: shown.map((p) => p.id), totalMatches: matches.length, actions,
    };
  }

  // Diagnose which constraint emptied the result so the empty state can
  // offer one honest way to broaden — never a silently relaxed search.
  const withoutBudget = rankMatches(catalogue, parsed, { ignoreBudget: true });
  const aboveBudget = parsed.maxPrice !== null
    ? withoutBudget
      .filter((p) => (productPrice(p) ?? Infinity) > parsed.maxPrice)
      .sort((a, b) => productPrice(a) - productPrice(b))[0]
    : null;
  if (aboveBudget) {
    const nearestPrice = productPrice(aboveBudget);
    return {
      kind: 'empty', parsed, productIds: [], emptyReason: 'over-budget',
      nearestAboveBudgetId: aboveBudget.id,
      actions: [{
        label: `Raise budget to ${formatRupees(nearestPrice)}`,
        prompt: `${parsed.terms.join(' ') || parsed.categories.join(' ')} under ${nearestPrice}`,
      }],
    };
  }
  const withoutCategory = parsed.categories.length
    ? rankMatches(catalogue, parsed, { ignoreCategory: true })
    : [];
  if (withoutCategory.length) {
    return {
      kind: 'empty', parsed, productIds: [], emptyReason: 'category-mismatch',
      actions: [{ label: 'Search all categories', prompt: `${parsed.terms.join(' ')}${parsed.budgetLabel ? ` ${parsed.budgetLabel}` : ''}`.trim() }],
    };
  }
  const withoutMerchant = parsed.merchant
    ? rankMatches(catalogue, parsed, { ignoreMerchant: true })
    : [];
  if (withoutMerchant.length) {
    return {
      kind: 'empty', parsed, productIds: [], emptyReason: 'merchant-mismatch',
      actions: [{ label: 'Search every merchant', prompt: parsed.original.replace(new RegExp(`\\b${parsed.merchant}\\b`, 'i'), '').trim() }],
    };
  }
  return {
    kind: 'empty', parsed, productIds: [], emptyReason: 'no-match',
    actions: [
      { label: 'Running shoes under ₹3,000', prompt: 'Running shoes under ₹3000' },
      { label: 'Headphones under ₹6,000', prompt: 'Noise cancelling headphones under ₹6000' },
    ],
  };
}

export const localCatalogueProvider = {
  id: 'local-catalogue',
  label: 'Local catalogue search',
  async advise(request) {
    return adviseFromCatalogue(request);
  },
};

const QUICK_PROMPTS = [
  'Running shoes under ₹3,000',
  'Noise cancelling headphones under ₹6,000',
  'Beauty under ₹1,000',
  'Compare wireless earbuds vs noise cancelling headphones',
];

const WELCOME = {
  id: 'welcome',
  sender: 'assistant',
  text: 'Hi — I search only the CoShop catalogue on this device, so every product and price I show comes from that catalogue. Try “running shoes under ₹3,000”, “beauty under ₹1,000”, or “compare wireless earbuds vs noise cancelling headphones”.',
  products: [],
  actions: [],
};

function interpretationChips(parsed) {
  if (!parsed) return [];
  const chips = [];
  if (parsed.budgetLabel) chips.push(`Budget: ${parsed.budgetLabel}`);
  if (parsed.categories.length) {
    chips.push(`Category: ${parsed.categories.map((c) => c.replace(/-/g, ' ')).join(', ')}`);
  }
  if (parsed.merchant) chips.push(`Merchant: ${parsed.merchant}`);
  if (parsed.terms.length) chips.push(`Looking for: ${parsed.terms.join(' ')}`);
  if (parsed.sort === 'price-asc') chips.push('Sorted: cheapest first');
  if (parsed.sort === 'price-desc') chips.push('Sorted: highest indicative price first');
  if (parsed.compare) chips.push('Comparing catalogue entries');
  return chips;
}

function assistantText(result, products, nearestAboveBudget) {
  const { parsed } = result;
  if (result.kind === 'results') {
    const parts = [];
    if (result.droppedTerms?.length) {
      parts.push(`No catalogue entry covers every word, so I dropped “${result.droppedTerms.join('”, “')}” and matched the rest.`);
    }
    parts.push(`Found ${result.totalMatches} catalogue match${result.totalMatches === 1 ? '' : 'es'}${products.length < result.totalMatches ? `; showing ${products.length} different picks` : ''}.`);
    if (parsed.wantsBest) {
      parts.push('The catalogue has no ratings or reviews, so I cannot rank by quality — curated picks are shown first.');
    }
    parts.push('Prices are indicative catalogue prices, not live retailer prices. Verify price and availability at the merchant.');
    return parts.join(' ');
  }
  if (result.kind === 'compare') {
    const priced = products.map((p) => productPrice(p)).filter((v) => v !== null);
    if (priced.length >= 2) {
      const low = Math.min(...priced);
      const high = Math.max(...priced);
      const cheapest = products.find((p) => productPrice(p) === low);
      const priceLine = low === high
        ? 'Both carry the same indicative catalogue price.'
        : `On indicative catalogue price alone, “${cheapest.title}” is ${formatRupees(high - low)} lower.`;
      return `${priceLine} The catalogue has no ratings, reviews, live stock or full specifications, so I cannot judge quality or which you should buy — compare the details at each merchant.`;
    }
    return 'Here is what the catalogue records for each. It has no ratings, reviews or live stock, so I cannot judge which is better.';
  }
  switch (result.emptyReason) {
    case 'blank':
      return 'Type what you are looking for — a product type, a category, or a budget in ₹.';
    case 'catalogue-empty':
      return 'The CoShop catalogue is empty right now, so there is nothing honest I can recommend. Please browse the shop sections instead.';
    case 'too-vague':
      return 'I need a product type, a category, or a budget to search the catalogue — for example “yoga mat under ₹1,000”.';
    case 'over-budget':
      return nearestAboveBudget
        ? `Nothing in the catalogue matches within ${parsed.budgetLabel}. The closest catalogue match is “${nearestAboveBudget.title}” at an indicative ${formatRupees(productPrice(nearestAboveBudget))}, which is above your budget, so I have not included it as a recommendation.`
        : `Nothing in the catalogue matches within ${parsed.budgetLabel}. Try a higher budget or a broader product type.`;
    case 'category-mismatch':
      return 'That product type exists in the catalogue, but not in the category you named. I have not silently searched elsewhere — use the button below if you want all categories.';
    case 'merchant-mismatch':
      return `That exists in the catalogue, but not with ${parsed.merchant} as its catalogue merchant. I have not silently searched other merchants.`;
    case 'compare-needs-two':
      return 'Name two catalogue product types to compare, for example “compare wireless earbuds vs noise cancelling headphones”.';
    case 'compare-unresolved':
      return 'I could not identify two different catalogue entries from that. Name both product types as they appear in CoShop, for example “compare running shoes vs trail sneakers”.';
    default:
      return 'No catalogue entry matches that. I will not invent one — try a broader product type, a category such as beauty or electronics, or a different budget.';
  }
}

// The detail modal expects numeric price and offer rows. Pass only the
// catalogue's own merchant and indicative price; other merchants' live
// prices are unknown and must not be filled in with this price.
function toSelectableProduct(product) {
  const price = productPrice(product);
  const merchant = product.retailerName || product.merchant || 'Amazon';
  return {
    ...product,
    price,
    priceIsIndicative: true,
    thumbnail: product.thumbnail || product.image || '',
    images: [product.image || product.thumbnail].filter(Boolean),
    retailerName: merchant,
    retailerId: normalize(merchant).replace(/\s+/g, '-'),
    offers: price === null ? [] : [{
      merchant,
      retailerName: merchant,
      retailerId: normalize(merchant).replace(/\s+/g, '-'),
      price,
      priceValue: price,
      priceIsIndicative: true,
      affiliateUrl: product.affiliateUrl || null,
    }],
  };
}

function ProductCard({ product, onSelect }) {
  const [imageFailed, setImageFailed] = useState(false);
  const price = formatRupees(productPrice(product));
  const merchant = product.retailerName || product.merchant || 'merchant';
  const listingLabel = product.listingType === 'variant'
    ? 'Variant pick · style photo'
    : 'Curated pick';
  return (
    <li>
      <button
        type="button"
        className="ai-mini-product-card"
        onClick={() => onSelect(product)}
        aria-label={`View ${product.title}, indicative price ${price || 'not in catalogue'}, check on ${merchant}`}
      >
        <span className="mini-card-media" aria-hidden="true">
          {!imageFailed && (product.thumbnail || product.image) ? (
            <img
              src={product.thumbnail || product.image}
              alt=""
              loading="lazy"
              className="mini-card-img"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="mini-card-img-fallback">No photo in catalogue</span>
          )}
        </span>
        <span className="mini-card-info">
          <span className="mini-brand">{product.brand || listingLabel}</span>
          <span className="mini-title">{product.title}</span>
          <span className="mini-meta">
            {product.categoryLabel || product.category}
            {product.subcategory ? ` · ${product.subcategory}` : ''}
          </span>
          <span className="mini-price-row">
            <span className="mini-price">{price ? `~${price} indicative` : 'Price not in catalogue'}</span>
            <span className="mini-retailer">Check on {merchant}</span>
          </span>
          <span className="mini-listing-label">{listingLabel}</span>
        </span>
      </button>
    </li>
  );
}

function ComparisonTable({ products, onSelect }) {
  const rows = [
    ['Indicative catalogue price', (p) => {
      const price = formatRupees(productPrice(p));
      return price ? `~${price} — verify at merchant` : 'Not in catalogue';
    }],
    ['Category', (p) => p.categoryLabel || p.category || 'Not recorded'],
    ['Type', (p) => p.subcategory || 'Not recorded'],
    ['Variant', (p) => p.variant || 'Not recorded'],
    ['Catalogue merchant', (p) => p.retailerName || p.merchant || 'Not recorded'],
    ['Listing', (p) => (p.listingType === 'variant' ? 'Variant pick (style photo)' : 'Curated pick')],
    ['Ratings / reviews / stock', () => 'Not in catalogue — check merchant'],
  ];
  return (
    <div className="ai-compare-wrap">
      <table className="ai-compare-table">
        <caption>Side-by-side comparison from CoShop catalogue data only</caption>
        <thead>
          <tr>
            <th scope="col"><span className="ai-sr-only">Detail</span></th>
            {products.map((product) => (
              <th key={product.id} scope="col">
                <button type="button" className="ai-compare-title" onClick={() => onSelect(product)}>
                  {product.title}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, read]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {products.map((product) => <td key={product.id}>{read(product)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AIShoppingAssistantModal({
  isOpen,
  onClose,
  onSelectProduct,
  catalogue = STOREFRONT_PRODUCTS,
  provider = localCatalogueProvider,
}) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([WELCOME]);
  const [pending, setPending] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const idCounterRef = useRef(0);

  const catalogueById = useMemo(
    () => new Map((Array.isArray(catalogue) ? catalogue : []).filter((p) => p?.id).map((p) => [p.id, p])),
    [catalogue],
  );

  const nextId = useCallback(() => {
    idCounterRef.current += 1;
    return `msg-${idCounterRef.current}`;
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    previouslyFocusedRef.current = document.activeElement;
    // Build the catalogue index while idle so the first search is instant.
    const warm = () => indexedCatalogue(catalogue);
    const idleId = typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(warm, { timeout: 1000 })
      : window.setTimeout(warm, 250);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      const previous = previouslyFocusedRef.current;
      if (previous && document.contains(previous)) previous.focus?.();
    };
  }, [catalogue, isOpen, onClose]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, pending]);

  const groundResult = useCallback((result) => {
    // Render catalogue entries, never provider-supplied copies: unknown or
    // duplicated IDs are dropped, facts come from the catalogue itself.
    const seen = new Set();
    const products = [];
    for (const id of result?.productIds || []) {
      const product = catalogueById.get(id);
      if (product && !seen.has(id)) {
        seen.add(id);
        products.push(product);
      }
    }
    const nearestAboveBudget = result?.nearestAboveBudgetId
      ? catalogueById.get(result.nearestAboveBudgetId) || null
      : null;
    return { products, nearestAboveBudget };
  }, [catalogueById]);

  const appendAssistantResult = useCallback((result) => {
    const { products, nearestAboveBudget } = groundResult(result);
    setMessages((prev) => [...prev, {
      id: nextId(),
      sender: 'assistant',
      kind: result?.kind || 'empty',
      text: assistantText(result || { kind: 'empty', parsed: parseShoppingQuery('') }, products, nearestAboveBudget),
      chips: interpretationChips(result?.parsed),
      products,
      actions: Array.isArray(result?.actions) ? result.actions : [],
    }]);
  }, [groundResult, nextId]);

  const runQuery = useCallback(async (rawQuery) => {
    const query = String(rawQuery || '').trim().slice(0, MAX_QUERY_LENGTH);
    if (!query || pending) return;
    setMessages((prev) => [...prev, {
      id: nextId(), sender: 'user', text: query, products: [], actions: [],
    }]);
    setInput('');
    setPending(true);
    try {
      // Let the pending state paint before the (synchronous) local search.
      await new Promise((resolve) => { setTimeout(resolve, 0); });
      const lastAssistant = [...messages].reverse().find((m) => m.sender === 'assistant' && m.products?.length);
      const result = await provider.advise({
        query,
        catalogue,
        lastProductIds: lastAssistant ? lastAssistant.products.map((p) => p.id) : [],
      });
      appendAssistantResult(result);
    } catch {
      setMessages((prev) => [...prev, {
        id: nextId(),
        sender: 'assistant',
        kind: 'empty',
        text: 'I could not search the CoShop catalogue just now. Nothing was sent to a retailer — please try again, or browse the shop sections.',
        chips: [],
        products: [],
        actions: [],
      }]);
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }, [appendAssistantResult, catalogue, messages, nextId, pending, provider]);

  const runAction = useCallback((action) => {
    if (action.compareIds?.length >= 2) {
      const products = action.compareIds.map((id) => catalogueById.get(id)).filter(Boolean);
      if (products.length >= 2) {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), sender: 'user', text: 'Compare the top two', products: [], actions: [] },
          {
            id: nextId(),
            sender: 'assistant',
            kind: 'compare',
            text: assistantText({ kind: 'compare', parsed: parseShoppingQuery('compare') }, products, null),
            chips: ['Comparing catalogue entries'],
            products,
            actions: [],
          },
        ]);
        return;
      }
    }
    if (action.prompt) runQuery(action.prompt);
  }, [catalogueById, nextId, runQuery]);

  const handleSelect = useCallback((product) => {
    onSelectProduct?.(toSelectableProduct(product));
    onClose?.();
  }, [onClose, onSelectProduct]);

  if (!isOpen) return null;

  return (
    <div
      className="ai-assistant-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="ai-assistant-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-assistant-title"
        aria-describedby="ai-assistant-description"
      >
        <div className="ai-modal-header">
          <div className="ai-title-block">
            <span className="ai-icon-badge" aria-hidden="true"><Sparkles size={16} /></span>
            <div className="ai-header-titles">
              <h2 id="ai-assistant-title">CoShop catalogue assistant</h2>
              <p id="ai-assistant-description">
                Local search of the CoShop catalogue — not a live AI model, and no live retailer prices or stock.
              </p>
            </div>
          </div>
          <div className="ai-header-actions">
            {messages.length > 1 && (
              <button
                type="button"
                className="ai-clear-button"
                onClick={() => { setMessages([WELCOME]); setInput(''); inputRef.current?.focus(); }}
              >
                <Trash2 size={14} aria-hidden="true" /> Clear
              </button>
            )}
            <button type="button" className="btn-close-ai" onClick={onClose} aria-label="Close catalogue assistant">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="ai-suggestions-strip" aria-label="Example searches">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="ai-suggestion-chip"
              disabled={pending}
              onClick={() => runQuery(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>

        <div
          className="ai-conversation-scroll"
          ref={scrollRef}
          role="log"
          aria-live="polite"
          aria-label="Catalogue assistant conversation"
          aria-busy={pending}
        >
          {messages.map((message) => (
            <div key={message.id} className={`ai-message-row ${message.sender}`}>
              <span className="message-avatar" aria-hidden="true">
                {message.sender === 'assistant' ? <Bot size={14} /> : <User size={14} />}
              </span>
              <div className="message-bubble-content">
                <span className="ai-sr-only">
                  {message.sender === 'assistant' ? 'Catalogue assistant: ' : 'You: '}
                </span>
                <p className="message-text">{message.text}</p>

                {message.chips?.length > 0 && (
                  <ul className="ai-interpretation-chips" aria-label="How I understood that">
                    {message.chips.map((chip) => <li key={chip}>{chip}</li>)}
                  </ul>
                )}

                {message.kind === 'compare' && message.products?.length >= 2 ? (
                  <ComparisonTable products={message.products} onSelect={handleSelect} />
                ) : message.products?.length > 0 && (
                  <ul className="ai-embedded-products-grid">
                    {message.products.map((product) => (
                      <ProductCard key={product.id} product={product} onSelect={handleSelect} />
                    ))}
                  </ul>
                )}

                {message.actions?.length > 0 && (
                  <div className="ai-message-actions">
                    {message.actions.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        className="ai-action-button"
                        disabled={pending}
                        onClick={() => runAction(action)}
                      >
                        {action.compareIds ? <Scale size={13} aria-hidden="true" /> : null}
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {pending && (
            <div className="ai-message-row assistant">
              <span className="message-avatar" aria-hidden="true"><Bot size={14} /></span>
              <p className="ai-thinking-bubble" role="status">Searching the CoShop catalogue on this device…</p>
            </div>
          )}
        </div>

        <p className="ai-disclosure">
          Indicative catalogue prices only — verify live price and availability at the merchant.
          Affiliate links may earn CoGether a commission at no extra cost to you.
        </p>

        <form
          className="ai-input-form-row"
          onSubmit={(event) => {
            event.preventDefault();
            runQuery(input);
          }}
        >
          <label className="ai-sr-only" htmlFor="ai-assistant-input">
            Ask the CoShop catalogue assistant
          </label>
          <input
            ref={inputRef}
            id="ai-assistant-input"
            type="text"
            className="ai-chat-input"
            placeholder="E.g. black running shoes under ₹3,000"
            value={input}
            maxLength={MAX_QUERY_LENGTH}
            autoComplete="off"
            aria-describedby="ai-assistant-hint"
            onChange={(event) => setInput(event.target.value)}
          />
          <span id="ai-assistant-hint" className="ai-sr-only">
            Include a product type, category, or budget in rupees. You can also ask to compare two product types.
          </span>
          <button
            type="submit"
            className="btn-send-ai-prompt"
            disabled={pending || !input.trim()}
            aria-label="Search the catalogue"
          >
            <Send size={15} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
