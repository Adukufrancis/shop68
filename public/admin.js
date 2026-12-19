// Side menu on phones
const side = document.getElementById('side'), menuBtn = document.querySelector('[data-menu]');
if (menuBtn) menuBtn.addEventListener('click', () => { const open = side.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', open); });
document.addEventListener('click', (e) => { if (side && side.classList.contains('open') && !side.contains(e.target) && e.target !== menuBtn) side.classList.remove('open'); });

// Whole table rows open their item
document.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-href]');
  if (tr && !e.target.closest('a, button, input')) location.href = tr.dataset.href;
});

// Ask before deleting
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-confirm]');
  if (b && !confirm(b.dataset.confirm)) e.preventDefault();
});

// Photo upload: make it smaller on the phone (max 1400px JPEG) so it is quick on mobile data.
document.addEventListener('change', async (e) => {
  const input = e.target.closest('input[data-upload]');
  if (!input || !input.files[0]) return;
  const label = input.closest('label'), text = label.firstChild, was = text.textContent;
  text.textContent = 'Uploading…';
  try {
    const img = await createImageBitmap(input.files[0]);
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    const res = await fetch(input.dataset.upload, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Upload failed.');
    location.reload();
  } catch (err) {
    text.textContent = was;
    alert(err.message || 'That photo could not be used. Try another one.');
  }
});
