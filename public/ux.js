// Shared on every Shop68 page: back to top, show-password buttons, copy buttons.
(() => {
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Back to top: appears once you've scrolled down about two screens.
  if (!document.body.classList.contains('embed')) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'to-top'; b.setAttribute('aria-label', 'Back to top');
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    document.body.appendChild(b);
    let raf = 0;
    const paint = () => b.classList.toggle('show', scrollY > innerHeight * 1.6);
    addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
    b.addEventListener('click', () => {
      scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' });
      const m = document.getElementById('main'); if (m) setTimeout(() => m.focus({ preventScroll: true }), reduce() ? 0 : 500);
    });
    paint();
  }

  // Show / hide on every password and secret field that doesn't have its own button yet.
  document.querySelectorAll('input[type=password]').forEach((i) => {
    if (i.closest('.pw, .pw-wrap')) return;
    const w = document.createElement('span'); w.className = 'pw-wrap';
    i.parentNode.insertBefore(w, i); w.appendChild(i);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'reveal'; b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Show what you typed');
    b.addEventListener('click', () => { const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', String(show)); i.focus(); });
    w.appendChild(b);
  });

  // Copy buttons: <button data-copy-text="..."> copies that text and says "Copied".
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy-text]');
    if (!b) return;
    e.preventDefault();
    const text = b.dataset.copyText, label = b.textContent;
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    b.classList.add('done'); b.textContent = 'Copied';
    setTimeout(() => { b.classList.remove('done'); b.textContent = label; }, 1600);
  });
})();

// Any other form that posts (sign up, log in, codes, contact): the button shows a spinner so a slow connection never looks like nothing happened.
// Runs a moment after the page's own handlers, and leaves alone any button they already made busy.
document.addEventListener('submit', (e) => {
  const f = e.target, b = e.submitter || f.querySelector('button[type=submit], button:not([type])');
  if (e.defaultPrevented || f.method !== 'post' || !b) return;
  setTimeout(() => {
    if (b.disabled || b.classList.contains('busy') || b.classList.contains('ux-busy')) return;
    b.classList.add('ux-busy'); b.setAttribute('aria-busy', 'true'); b.disabled = true;
  }, 40);
});
addEventListener('pageshow', () => document.querySelectorAll('.ux-busy').forEach((b) => { b.classList.remove('ux-busy'); b.removeAttribute('aria-busy'); b.disabled = false; }));
