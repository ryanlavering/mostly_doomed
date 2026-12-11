/* Item type icons (placeholders, owner: polish in stage 9): one 24x24 stroke path per type, drawn as inline SVG. */
export const ITEM_ICONS = {
  ranged: 'M5 4c8 2 8 14 0 16M5 4v16M5 12h14m-3-3 3 3-3 3',
  melee: 'M5 19 17 7m0 0V3h4v4h-4M7 17l-3 3m1-5 4 4',
  twohand: 'M12 3v14M9 17h6M12 17v4M10 6h4',
  shield: 'M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z',
  potion: 'M10 3h4M11 3v5l-5 9a3 3 0 0 0 3 4h6a3 3 0 0 0 3-4l-5-9V3M8 15h8',
  jewelry: 'M12 8a5 5 0 1 0 .01 0M9 4h6l-1.5 3h-3z',
  armor: 'M7 4 3 8l3 3v9h12v-9l3-3-4-4-3 2h-4z',
  helmet: 'M5 15a7 7 0 0 1 14 0v3H5zM12 8v10M5 15h14',
  gloves: 'M7 20V9l2-1V5l2 1V4l2 1v2l2-1v4l3 3v6z',
  pouch: 'M9 4h6l-1 3h-4zM10 7C5 10 5 20 12 20s7-10 2-13M10 11h4',
  scroll: 'M7 4h11v13a3 3 0 0 1-3 3H6a3 3 0 0 0 3-3V7a3 3 0 0 0-2-3zM10 9h5M10 13h5',
  food: 'M7 11a5 5 0 0 1 10 0zM5 13h14l-1 6H6zM9 8l1-3',
  tool: 'M14 6a4 4 0 0 0 4 4l-9 10a2 2 0 0 1-3-3l8-11a4 4 0 0 0 0 0M15 3a4 4 0 0 0-3 5',
  generic: 'M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9'
};
export const ITEM_LABELS = { ranged: 'Ranged', melee: 'Melee', twohand: 'Two-hand', shield: 'Shield', potion: 'Potion', jewelry: 'Jewelry', armor: 'Armor', helmet: 'Helmet', gloves: 'Gloves', pouch: 'Pouch', scroll: 'Scroll', food: 'Food', tool: 'Tool', generic: 'Other' };
/** An inline SVG element for a type (falls back to the generic icon). */
export function itemIcon(type, size = 22) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.6'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ITEM_ICONS[type] || ITEM_ICONS.generic); s.append(p); return s;
}
