import { esc, naira, phoneShown } from '../lib.js';
import { page, flash, icon } from './layout.js';
import { isPro, planName } from '../plans.js';

const frame = (me, title, body) => page({
  title: `${title} · Shop68 HQ`, css: ['admin'], js: ['admin'], bodyClass: 'admin',
  body: `<div class="hq"><header class="hq-top"><a href="/hq" class="logo"><img src="/static/brand/shop68-wordmark-light.svg?v=4" alt="Shop68" width="111" height="32"></a><span class="hq-tag">${icon('shield', 'ic sm')} HQ</span><span class="grow"></span><span class="muted-l">${esc(me.name)}</span><a class="btn ghost sm" href="/admin">Your store</a></header>
<main id="main" tabindex="-1" class="content wide">${body}</main></div>`,
});
const date = (d) => new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
const MODE = { products: 'Products', food: 'Food', bookings: 'Bookings' };

export function home({ me, totals: t, stores, q, msg, now, price }) {
  const stat = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
  const hidden = `<input type="hidden" name="q" value="${esc(q)}">`;
  return frame(me, 'Stores', `<div class="head"><h1>Shop68 HQ</h1></div>${flash(msg)}
<section class="card stats">${stat('Stores', t.stores.toLocaleString('en-NG'))}${stat('New this week', t.new_week)}${stat('On Pro', `${t.pro} <small>≈ ${naira(t.pro * price)}/mo</small>`)}${stat('Sales, 30 days', `${t.sales_month.toLocaleString('en-NG')} <small>${naira(t.gmv_month)}</small>`)}${stat('Plan income, 30 days', naira(t.paid_month))}${stat('Paused', t.suspended)}</section>
<form class="search" method="get" action="/hq"><input name="q" value="${esc(q)}" placeholder="Search store, link, owner, phone or email" aria-label="Search stores"><button class="btn">Search</button>${q ? '<a class="btn ghost" href="/hq">Clear</a>' : ''}</form>
<section class="card flush"><table class="table hq-table"><thead><tr><th>Store</th><th>Owner</th><th>Type</th><th class="num">Sales</th><th>Plan</th><th>Opened</th><th></th></tr></thead><tbody>
${stores.map((s) => `<tr class="${s.suspended ? 'off' : ''}"><td><a href="/${esc(s.slug)}" target="_blank" rel="noopener"><b>${esc(s.name)}</b></a><small>/${esc(s.slug)}${s.demo ? ' · <b>demo</b>' : ''}${s.suspended ? ' · <b class="bad">paused</b>' : !s.published ? ' · closed by owner' : ''}</small></td>
<td>${esc(s.owner)}<small><a href="https://wa.me/${esc(s.phone)}">${esc(phoneShown(s.phone))}</a>${s.email ? ` · ${esc(s.email)}` : ''}</small></td>
<td>${MODE[s.mode]}</td><td class="num">${s.sales}</td>
<td>${isPro(s, now) ? `<span class="pill s-done">${planName(s, now)}</span><small>to ${date(s.plan_until)}</small>` : '<span class="pill s-cancelled">Free</span>'}${s.domain ? `<small>${esc(s.domain)}</small>` : ''}</td>
<td>${date(s.created_at)}</td>
<td class="acts-cell"><details><summary class="btn ghost sm">Manage</summary><div class="menu">
  <form method="post" action="/hq/b/${s.id}/plan">${hidden}<label>Give <select name="tier"><option value="pro">Pro</option><option value="business">Business</option></select> for <select name="months"><option value="1">1 month</option><option value="3">3 months</option><option value="12">12 months</option></select></label><button class="btn sm">Give</button></form>
  ${isPro(s, now) ? `<form method="post" action="/hq/b/${s.id}/plan">${hidden}<input type="hidden" name="months" value="0"><button class="btn ghost sm">Move to Free</button></form>` : ''}
  <form method="post" action="/hq/o/${s.owner_id}/reset">${hidden}<button class="btn ghost sm">Make password reset link</button></form>
  <form method="post" action="/hq/b/${s.id}/suspend" data-confirm="${s.suspended ? 'Customers will be able to see and buy from it again.' : 'Customers will not be able to see it until you unpause it.'}" data-confirm-title="${s.suspended ? 'Unpause this store?' : 'Pause this store?'}" data-confirm-yes="${s.suspended ? 'Unpause' : 'Pause store'}">${hidden}<input type="hidden" name="on" value="${s.suspended ? '0' : '1'}"><button class="btn ghost sm ${s.suspended ? '' : 'danger'}">${s.suspended ? 'Unpause store' : 'Pause store'}</button></form>
</div></details></td></tr>`).join('') || '<tr><td colspan="7" class="empty">No stores match.</td></tr>'}
</tbody></table></section>`);
}

export const resetLink = ({ me, o, link }) => frame(me, 'Reset link', `<div class="head"><h1>Password reset link</h1></div>
<section class="card stack"><p>For <b>${esc(o.name)}</b> (${esc(phoneShown(o.phone))}). It works once, for 24 hours. Send it only to the store's own phone number.</p>
<p><code class="big-code">${esc(link)}</code></p>
<p><a class="btn" href="https://wa.me/${esc(o.phone)}?text=${encodeURIComponent(`Hello ${o.name.split(' ')[0]}, here is your link to set a new Shop68 password. It works once, for 24 hours: ${link}`)}">${icon('wa', 'ic sm')} Send on WhatsApp</a> <a class="btn ghost" href="/hq">Back</a></p></section>`);
