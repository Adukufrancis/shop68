// Test chat on the WhatsApp assistant page: talk to the assistant like a customer. Nothing goes to WhatsApp.
const box = document.querySelector('[data-try]');
if (box) {
  const thread = box.querySelector('[data-thread]'), form = box.querySelector('[data-try-form]'), input = form.q;
  const notes = document.querySelector('[data-notes]');
  const history = [];
  const add = (author, text, cls = '') => {
    const hint = thread.querySelector('.hint'); if (hint) hint.remove();
    const d = document.createElement('div'); d.className = `bubble ${author} ${cls}`; d.textContent = text;
    thread.append(d); thread.scrollTop = thread.scrollHeight; return d;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim(); if (!q) return;
    input.value = ''; add('customer', q); history.push({ author: 'customer', body: q });
    const typing = add('assistant', 'typing…', 'typing');
    try {
      const r = await fetch('/admin/assistant/try', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ history, notes: notes ? notes.value : undefined }) });
      const d = await r.json();
      typing.remove();
      if (!r.ok) { add('system', d.error || 'Something went wrong.'); history.pop(); return; }
      add('assistant', d.reply); history.push({ author: 'assistant', body: d.reply });
      if (d.handoff) add('system', 'On WhatsApp, the assistant would now hand this chat to you.');
    } catch { typing.remove(); add('system', 'Could not reach the server.'); history.pop(); }
    input.focus();
  });
}
