// 100% Original minimal geometric SVG icons crafted for Wraeclast Native Planner.
// Zero game-client extractions, zero copied third-party assets.

const PATHS = Object.freeze({
  brand: `<path d="M12 2L19 9L12 22L5 9L12 2Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 6V18M8 10L12 14L16 10" fill="none" stroke="currentColor" stroke-width="1.3"/>`,
  // Primary Navigation Icons (Reference Image 1 icon-above-label rhythm)
  overview: `<circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 20C5 15.8 8 13.5 12 13.5C16 13.5 19 15.8 19 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  items: `<path d="M4 9H20V19H4V9ZM8 9V6H16V9M10 13H14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  skills: `<polygon points="12,3 20,12 12,21 4,12" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>`,
  tree: `<circle cx="12" cy="5" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="18" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 7V12M12 12L7.5 15.5M12 12L16.5 15.5" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  calc: `<path d="M4 19V5M4 19H20M8 15L11 11L14 13L18 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  config: `<path d="M4 7H14M18 7H20M4 12H8M12 12H20M4 17H15M19 17H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="16" cy="7" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="10" cy="12" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="17" cy="17" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
  compare: `<path d="M7 4V20M7 4L4 7M7 4L10 7M17 20V4M17 20L14 17M17 20L20 17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  library: `<path d="M5 4H10V20H5V4ZM10 6H14V20H10M14 5L19 6.5L16.5 20L14 19.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`,
  // KPI & Elemental Glyphs
  life: `<path d="M12 20S4.5 14.5 4.5 9.2A4.2 4.2 0 0112 6.6A4.2 4.2 0 0119.5 9.2C19.5 14.5 12 20 12 20Z" fill="currentColor" opacity="0.9"/>`,
  es: `<path d="M12 3L19 6V12C19 16.5 15.8 19.6 12 21C8.2 19.6 5 16.5 5 12V6L12 3Z" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
  mana: `<path d="M12 3C12 3 6 10.2 6 14.3A6 6 0 0018 14.3C18 10.2 12 3 12 3Z" fill="currentColor" opacity="0.9"/>`,
  spirit: `<path d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5L12 3Z" fill="currentColor" opacity="0.9"/>`,
  fire: `<path d="M12 3C13 7 17 8.5 17 13.5A5 5 0 017 13.5C7 10.5 9.2 9 10 7.5C10.3 9.5 11.4 9.5 12 3Z" fill="currentColor"/>`,
  cold: `<path d="M12 3V21M3 12H21M5.6 5.6L18.4 18.4M18.4 5.6L5.6 18.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  light: `<path d="M13 2L5 13H11L10 22L19 10H13L13 2Z" fill="currentColor"/>`,
  chaos: `<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 5A3.5 3.5 0 0112 12A3.5 3.5 0 0012 19" fill="none" stroke="currentColor" stroke-width="1.6"/>`,
  // Equipment Silhouettes
  weapon: `<path d="M19 5L9 15M14 4L20 10M7 13L11 17M4 20L8 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  offhand: `<path d="M12 3L19 6V12C19 16.5 15.8 19.6 12 21C8.2 19.6 5 16.5 5 12V6L12 3Z" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  helm: `<path d="M6 12C6 7.5 8.7 4 12 4C15.3 4 18 7.5 18 12V17L15 19H13L12 14L11 19H9L6 17V12Z" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  body: `<path d="M8 4L4 7L6 12L8 11V20H16V11L18 12L20 7L16 4L12 7L8 4Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  gloves: `<path d="M7 19V11L9 7V11M11 11V5.5M13.5 11V6M16 11V8L17 13L16 19H7Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`,
  boots: `<path d="M8 4H14V13L19 16V19H6V15L8 13V4Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  amulet: `<path d="M8 4C8 9 10 11 12 11C14 11 16 9 16 4" fill="none" stroke="currentColor" stroke-width="1.4"/><polygon points="12,11 16,16 12,21 8,16" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  ring: `<circle cx="12" cy="13.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><polygon points="12,4 14.5,7.5 12,9.5 9.5,7.5" fill="none" stroke="currentColor" stroke-width="1.3"/>`,
  belt: `<rect x="3" y="9" width="18" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="9.5" y="8" width="5" height="8" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  other: `<polygon points="12,3 20,8 20,16 12,21 4,16 4,8" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  // Utility Icons
  panelL: `<rect x="3" y="4" width="18" height="16" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9 4V20" stroke="currentColor" stroke-width="1.5"/>`,
  panelR: `<rect x="3" y="4" width="18" height="16" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M15 4V20" stroke="currentColor" stroke-width="1.5"/>`,
  edit: `<path d="M4 20H8L18.5 9.5L14.5 5.5L4 16V20Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  warn: `<path d="M12 4L21 20H3L12 4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 10V14M12 17V17.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
});

export function svgIcon(name, cls = "") {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] || PATHS.other}</svg>`;
}

export function categoryToIcon(category) {
  if (["weapon", "offhand", "helm", "body", "gloves", "boots", "amulet", "ring", "belt"].includes(category)) {
    return category;
  }
  return "other";
}
