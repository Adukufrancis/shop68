import { esc } from '../lib.js';

export const V = '50'; // bump to refresh cached CSS/JS

// Absolute address for link previews (WhatsApp, Facebook and X need a full URL).
const abs = (p) => (process.env.PUBLIC_URL || '').replace(/\/$/, '') + p;

/** Browser tab, home-screen and link-preview icons. Stores pass their own logo; everything else uses Shop68's. */
function icons(icon) {
  if (icon) return `<link rel="icon" href="${esc(icon)}"><link rel="apple-touch-icon" href="${esc(icon)}">`;
  return `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/static/brand/favicon.svg?v=4" type="image/svg+xml">
<link rel="apple-touch-icon" href="/static/brand/apple-touch-icon.png?v=4">
<link rel="manifest" href="/static/brand/site.webmanifest?v=4">`;
}

export function page({ title, body, css = [], js = [], head = '', desc = '', bodyClass = '', icon = '', image = '/static/brand/og.png?v=4', theme = '#121212' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
${icons(icon)}
<meta name="theme-color" content="${esc(theme)}">
<meta property="og:title" content="${esc(title)}">
${desc ? `<meta property="og:description" content="${esc(desc)}">` : ''}
<meta property="og:image" content="${esc(abs(image))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/static/fonts.css?v=${V}">
<link rel="stylesheet" href="/static/motion.css?v=${V}">
<link rel="stylesheet" href="/static/ux.css?v=${V}">
<script>document.documentElement.classList.add('js');try{var t=localStorage.getItem('dash-theme');document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){}</script>
<script>/* Going back (swipe-back or the back button): the phone already animates it, so skip our page animation to avoid a double jump. */
addEventListener('pagereveal',function(e){if(!e.viewTransition)return;var t=window.navigation&&navigation.activation&&navigation.activation.navigationType,n=performance.getEntriesByType('navigation')[0];if(t==='traverse'||(!t&&n&&n.type==='back_forward'))e.viewTransition.skipTransition();});
addEventListener('pageswap',function(e){if(e.viewTransition&&e.activation&&e.activation.navigationType==='traverse')e.viewTransition.skipTransition();});</script>
${css.map((c) => `<link rel="stylesheet" href="/static/${c}.css?v=${V}">`).join('\n')}
${head}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}><a class="skip" href="#main">Skip to content</a>
${body}
<script src="/static/ux.js?v=${V}" defer></script>
${js.map((j) => `<script src="/static/${j}.js?v=${V}" defer></script>`).join('\n')}
</body>
</html>`;
}

export const flash = (msg, kind = 'ok') => (msg ? `<p class="flash ${kind}" role="status">${esc(msg)}</p>` : '');

// One-colour line icons (24px grid).
const P = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  orders: 'M6 3h12l2 4v14H4V7zM4 7h16M9 11h6',
  calendar: 'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4',
  tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7.5M22 21c0-3-1.5-5-4-5.7',
  store: 'M3 9l2-5h14l2 5M3 9v11h18V9M3 9h18M9 20v-6h6v6',
  card: 'M2 6h20v12H2zM2 10h20M6 15h4',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  bag: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  wa: 'M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6zM8.5 9.5c.5 2.5 2.5 4.5 5 5l1.5-1.5 2 1-.5 1.5c-3.5.5-8-4-7.5-7.5L10.5 7.5l1 2z',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  out: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10',
  truck: 'M2 6h12v10H2zM14 9h4l3 3v4h-7M6.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z',
};
export const icon = (name, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${P[name]}"/></svg>`;
