// Side menu on phones
const side = document.getElementById('side'), menuBtn = document.querySelector('[data-menu]');
if (menuBtn) menuBtn.addEventListener('click', () => { const open = side.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', open); });
document.addEventListener('click', (e) => { if (side && side.classList.contains('open') && !side.contains(e.target) && e.target !== menuBtn) side.classList.remove('open'); });

// Whole table rows open their item
document.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-href]');
  if (tr && !e.target.closest('a, button, input')) location.href = tr.dataset.href;
});

// Ask before deleting, in Shop68's own dialog (not the browser's grey pop-up).
function ask({ title, text, yes, danger }) {
  return new Promise((done) => {
    const d = document.createElement('div');
    d.className = 'modal-wrap';
    d.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="m-t" aria-describedby="m-d">
      <span class="m-ic${danger ? ' bad' : ''}" aria-hidden="true">${danger ? '!' : '?'}</span>
      <h2 id="m-t"></h2><p id="m-d"></p>
      <div class="m-acts"><button type="button" class="btn ghost" data-no>Cancel</button><button type="button" class="btn ${danger ? 'danger-solid' : ''}" data-yes></button></div></div>`;
    d.querySelector('#m-t').textContent = title; d.querySelector('#m-d').textContent = text; d.querySelector('[data-yes]').textContent = yes;
    const last = document.activeElement;
    const close = (v) => { d.classList.add('out'); setTimeout(() => d.remove(), 180); document.removeEventListener('keydown', key); if (last) last.focus(); done(v); };
    const key = (e) => { if (e.key === 'Escape') close(false); if (e.key === 'Tab') { const f = [...d.querySelectorAll('button')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); } };
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-no]')) close(false); if (e.target.closest('[data-yes]')) close(true); });
    document.addEventListener('keydown', key);
    document.body.appendChild(d);
    d.querySelector('[data-no]').focus();
  });
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-confirm]');
  if (!el || el.dataset.asked) return;
  const isForm = el.tagName === 'FORM', btn = isForm ? e.target.closest('button') : el;
  if (!btn) return;                                   // a click on a field inside the form, not its button
  const form = btn.form;
  if (form && !btn.hasAttribute('formnovalidate') && !form.checkValidity()) return;   // let the browser point at the empty field first
  e.preventDefault();
  const text = el.dataset.confirm, danger = /delete|remove|pause|cancel/i.test(text);
  const ok = await ask({ title: el.dataset.confirmTitle || (danger ? 'Are you sure?' : 'Please confirm'), text, yes: el.dataset.confirmYes || (danger ? 'Yes, delete' : 'Yes, continue'), danger });
  if (!ok) return;
  el.dataset.asked = '1'; btn.click(); delete el.dataset.asked;
});

// Photo upload: make it smaller on the phone (max 1400px) so it is quick on mobile data, with a progress bar.
// Photos with a see-through background (cut-outs) stay see-through: WebP (or PNG); everything else becomes JPEG.
document.addEventListener('change', async (e) => {
  const input = e.target.closest('input[data-upload]');
  if (!input || !input.files[0]) return;
  const label = input.closest('label'), text = label.firstChild, was = text.textContent;
  const bar = document.createElement('span'); bar.className = 'upbar'; bar.innerHTML = '<i></i>'; label.appendChild(bar);
  const fill = bar.firstChild;
  text.textContent = 'Preparing…';
  try {
    const img = await createImageBitmap(input.files[0]);
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    let clear = false;
    if (/png|webp|gif/.test(input.files[0].type)) {
      const d = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) { clear = true; break; }
    }
    const make = (type, q) => new Promise((r) => c.toBlob(r, type, q));
    let blob = clear ? await make('image/webp', 0.86) : await make('image/jpeg', 0.82);
    if (clear && (!blob || blob.type !== 'image/webp')) blob = await make('image/png');   // older Safari can't make WebP
    await new Promise((ok, fail) => {
      const x = new XMLHttpRequest();
      x.open('POST', input.dataset.upload); x.setRequestHeader('Content-Type', blob.type);
      x.upload.onprogress = (ev) => { if (ev.lengthComputable) { const p = Math.round((100 * ev.loaded) / ev.total); fill.style.width = `${p}%`; text.textContent = `Uploading ${p}%`; } };
      x.onload = () => (x.status < 300 ? ok() : fail(new Error((() => { try { return JSON.parse(x.responseText).error; } catch { return ''; } })() || 'Upload failed.')));
      x.onerror = () => fail(new Error('The upload stopped. Check your connection and try again.'));
      x.send(blob);
    });
    fill.style.width = '100%'; text.textContent = 'Done';
    location.reload();
  } catch (err) {
    text.textContent = was; bar.remove();
    alert(err.message || 'That photo could not be used. Try another one.');
  }
});

// Saving: the button shows it's working, so a slow connection never looks like nothing happened.
document.addEventListener('submit', (e) => {
  const f = e.target, b = e.submitter || f.querySelector('button:not([type=button])');
  if (e.defaultPrevented || f.method !== 'post' || f.hasAttribute('data-try-form') || !b) return;
  setTimeout(() => { b.classList.add('busy'); b.dataset.was = b.textContent; b.disabled = true; }, 0);
});
// Back/forward cache: undo the busy state if the page comes back.
addEventListener('pageshow', () => document.querySelectorAll('.busy').forEach((b) => { b.classList.remove('busy'); b.disabled = false; }));
// Success message: a toast that slides in, then the URL loses ?msg= so a refresh doesn't show it again.
const ok = document.querySelector('.flash:not(.err)');
if (ok) {
  ok.classList.add('toast');
  setTimeout(() => ok.classList.add('leave'), 4200);
  const u = new URL(location.href);
  if (u.searchParams.has('msg')) { u.searchParams.delete('msg'); history.replaceState(null, '', u); }
}

// Money fields show commas as you type (32000 → 32,000). The server ignores the commas.
const withCommas = (v) => {
  const [w = '', d] = String(v).replace(/[^\d.]/g, '').split('.');
  return w.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d !== undefined ? `.${d.slice(0, 2)}` : '');
};
document.addEventListener('input', (e) => {
  const i = e.target.closest('[data-money]');
  if (!i) return;
  const fromEnd = i.value.length - (i.selectionEnd ?? i.value.length);
  i.value = withCommas(i.value);
  const pos = Math.max(0, i.value.length - fromEnd);
  try { i.setSelectionRange(pos, pos); } catch { /* some inputs can't */ }
});

// Dark mode: follows the device until the owner picks; the choice is remembered on this device.
(() => {
  const sw = document.querySelector('[data-theme-sw]'), root = document.documentElement;
  if (!sw) return;
  const paint = () => sw.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
  sw.addEventListener('click', () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('dash-theme', root.dataset.theme); } catch { /* fine */ } paint(); });
  paint();
})();
