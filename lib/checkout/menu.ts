// Menus for the order-ahead page. RH Guesthouse uses its real menu (see below).
// We wrote the other menus ourselves. They are not the restaurants' real menus.
// The server owns the prices: the phone sends item ids and quantities only.

export interface MenuItem {
  id: string;
  name: string;
  priceCents: number;
}

const ITALIAN: MenuItem[] = [
  { id: "burrata", name: "Burrata with tomatoes", priceCents: 1800 },
  { id: "cacio-e-pepe", name: "Cacio e pepe", priceCents: 2400 },
  { id: "rigatoni", name: "Spicy rigatoni", priceCents: 2600 },
  { id: "tiramisu", name: "Tiramisu", priceCents: 1200 },
];

const FRENCH: MenuItem[] = [
  { id: "onion-soup", name: "French onion soup", priceCents: 1600 },
  { id: "steak-frites", name: "Steak frites", priceCents: 3800 },
  { id: "moules", name: "Moules marinieres", priceCents: 2800 },
  { id: "creme-brulee", name: "Creme brulee", priceCents: 1200 },
];

const DEFAULT_MENU: MenuItem[] = [
  { id: "salad", name: "Market salad", priceCents: 1600 },
  { id: "burger", name: "House burger", priceCents: 2400 },
  { id: "fish", name: "Grilled fish of the day", priceCents: 3200 },
  { id: "dessert", name: "Dessert of the day", priceCents: 1200 },
];

/** Menus by place id. A partner without an entry gets DEFAULT_MENU. */
const MENUS: Record<string, MenuItem[]> = {
  // The Champagne & Caviar Bar at RH Guesthouse. Real items and prices from the bar's menu PDF,
  // read with String on Dec 13, 2026: https://images.restorationhardware.com/media/menus/GHNY_CCB_New.pdf
  "nyc-50102230": [
    { id: "champagne-lassalle-glass", name: "J. Lassalle 'Preference' Brut 1er Cru NV, glass", priceCents: 3000 },
    { id: "caviar-ossetra-royal-30g", name: "Petrossian Ossetra Royal caviar service, 30 g", priceCents: 11500 },
    { id: "caviar-rolls-lobster-2", name: "Lobster caviar rolls, 2", priceCents: 4000 },
    { id: "caviar-cones-toro-2", name: "Toro caviar cones, 2", priceCents: 4500 },
    { id: "lobster-roll", name: "Lobster roll", priceCents: 3600 },
    { id: "potato-parisian", name: "The Parisian petite baked potato, with caviar", priceCents: 2600 },
    { id: "oysters-half-dozen", name: "Oysters, half dozen", priceCents: 3000 },
    { id: "steak-frites", name: "Steak frites", priceCents: 5400 },
  ],
  "nyc-50071506": FRENCH, // St. Tropez
  "nyc-50110272": FRENCH, // Le B
  "nyc-50168310": ITALIAN, // Dante Aperitivo
  "nyc-50147042": [
    // Cappone's Salumeria
    { id: "italian-combo", name: "Italian combo sandwich", priceCents: 1600 },
    { id: "chicken-cutlet", name: "Chicken cutlet sandwich", priceCents: 1500 },
    { id: "chips", name: "Chips", priceCents: 300 },
    { id: "soda", name: "Italian soda", priceCents: 400 },
  ],
  "nyc-41639470": ITALIAN, // Serafina
  "nyc-50117118": ITALIAN, // La Devozione
  "nyc-50108655": [
    // Stafili Wine Cafe
    { id: "meze", name: "Meze plate", priceCents: 2200 },
    { id: "spanakopita", name: "Spanakopita", priceCents: 1400 },
    { id: "wine-glass", name: "Glass of Greek wine", priceCents: 1500 },
    { id: "baklava", name: "Baklava", priceCents: 1000 },
  ],
  "nyc-50189089": [
    // Mary's Fish Camp
    { id: "lobster-roll", name: "Lobster roll", priceCents: 3600 },
    { id: "fish-tacos", name: "Fish tacos", priceCents: 2200 },
    { id: "chowder", name: "Clam chowder", priceCents: 1200 },
    { id: "key-lime", name: "Key lime pie", priceCents: 1000 },
  ],
};

/** Places whose menu comes from the restaurant itself. Their page says "Restaurant menu", not "Sample menu". */
export const REAL_MENU_PLACES = new Set(["nyc-50102230"]);

export function menuFor(placeId: string): MenuItem[] {
  return MENUS[placeId] ?? DEFAULT_MENU;
}
