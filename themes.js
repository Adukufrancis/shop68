// Store themes. Each follows one rule: two base colours (background and text) plus one bright accent
// used only where the customer should act (buttons and the cart count).

export const FONTS = {
  bricolage: { name: 'Bricolage Grotesque', file: 'bricolage-grotesque', note: 'bold and friendly' },
  fraunces: { name: 'Fraunces', file: 'fraunces', note: 'elegant, for beauty and fashion' },
  unbounded: { name: 'Unbounded', file: 'unbounded', note: 'wide and loud, for streetwear and food' },
};

export const THEMES = {
  adire: { name: 'Adire', note: 'indigo, white and palm-oil orange', bg: '#13213d', ink: '#f7f7f4', accent: '#ff6a13', font: 'bricolage', dark: true },
  chalk: { name: 'Chalk', note: 'chalk white, ink black and acid green', bg: '#f3f3ef', ink: '#121212', accent: '#a6e22e', font: 'unbounded', dark: false },
  oxblood: { name: 'Oxblood', note: 'oxblood, apricot and electric cyan', bg: '#3a0d12', ink: '#f6d7b8', accent: '#22d3e6', font: 'fraunces', dark: true },
  lagoon: { name: 'Lagoon', note: 'deep teal, mist and sunflower', bg: '#0c3634', ink: '#eaf4f0', accent: '#ffc531', font: 'bricolage', dark: true },
  shea: { name: 'Shea', note: 'shea cream, cocoa and hibiscus', bg: '#f6efe4', ink: '#3b2316', accent: '#d7265e', font: 'fraunces', dark: false },
};

const HEX = /^#[0-9a-f]{6}$/i;
export const hexOk = (s) => HEX.test(String(s || ''));

/** Relative luminance, to decide whether a colour is light or dark. */
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** The colours a store page uses, from its saved theme and any colours the owner changed. */
export function palette(biz) {
  const t = THEMES[biz.theme] || THEMES.adire;
  const bg = hexOk(biz.c_bg) ? biz.c_bg : t.bg, ink = hexOk(biz.c_ink) ? biz.c_ink : t.ink, accent = hexOk(biz.c_accent) ? biz.c_accent : t.accent;
  const dark = lum(bg) < 0.25;
  // Text on the accent: whichever of black or white reads better.
  const onAccent = contrast(accent, '#111111') >= contrast(accent, '#ffffff') ? '#111111' : '#ffffff';
  const font = FONTS[biz.font] ? biz.font : t.font;
  return { bg, ink, accent, onAccent, dark, font };
}

export function themeCss(biz) {
  const p = palette(biz);
  return `:root{--bg:${p.bg};--ink:${p.ink};--accent:${p.accent};--on-accent:${p.onAccent};--display:"${FONTS[p.font].name}";color-scheme:${p.dark ? 'dark' : 'light'}}`;
}

export const fontFaces = () => Object.values(FONTS).map((f) => [500, 700, 800].map((w) =>
  `@font-face{font-family:"${f.name}";src:url(/static/fonts/${f.file}-latin-${w}-normal.woff2) format("woff2");font-weight:${w};font-display:swap}`).join('')).join('')
  + [400, 500, 600, 700].map((w) => `@font-face{font-family:"Hanken Grotesk";src:url(/static/fonts/hanken-grotesk-latin-${w}-normal.woff2) format("woff2");font-weight:${w};font-display:swap}`).join('');
