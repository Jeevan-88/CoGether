/**
 * Curated category view over the CoShop catalog (catalog.js).
 *
 * Previously this file hard-coded branded products with invented ratings,
 * review counts and prices. It now derives everything from the honest
 * catalog: indicative price ranges only, no ratings/reviews, and every
 * product carries its slug so /go/<slug> can resolve it.
 */
import { CATALOG_CATEGORIES, CATALOG_PRODUCTS, formatIndicativePrice } from './catalog.js';

export const curatedCategoryData = Object.fromEntries(
  CATALOG_CATEGORIES.map((cat) => [
    cat.id,
    {
      id: cat.id,
      name: cat.name,
      color: cat.color,
      products: CATALOG_PRODUCTS.filter((p) => p.category === cat.id).map((p) => ({
        id: p.slug,
        slug: p.slug,
        brand: p.merchant.name,
        title: p.title,
        description: p.description,
        price: formatIndicativePrice(p),
        priceNote: p.price.note,
        indicativeMin: p.price.indicativeMin,
        indicativeMax: p.price.indicativeMax,
        icon: p.media.icon,
        image: p.media.image,
        disclosureRequired: p.disclosureRequired
      }))
    }
  ])
);
