// Petits outils d'affichage. Toute donnée passe par e() avant d'entrer dans du HTML.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** **gras** et *italique* dans nos propres textes de leçons */
export const md = s => e(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i lang="en">$1</i>');
const P = {
  play: '<path d="M4 9v6h4l6 5V4L8 9z" fill="currentColor"/><path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a9 9 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  x: '<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  ear: '<path d="M4 15v-3a8 8 0 0 1 16 0v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="3" y="13.5" width="5" height="7.5" rx="2" fill="currentColor"/><rect x="16" y="13.5" width="5" height="7.5" rx="2" fill="currentColor"/>',
  run: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  hold: '<path d="M8.5 6v12M15.5 6v12" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
  prev: '<path d="M18 6v12l-9-6z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"/><path d="M6.5 6v12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  next: '<path d="M6 6v12l9-6z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"/><path d="M17.5 6v12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  go: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  day: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  map: '<path d="M4 6h7a3 3 0 0 1 3 3v6a3 3 0 0 0 3 3h3" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="4.5" cy="6" r="2.5" fill="currentColor"/><circle cx="19.5" cy="18" r="2.5" fill="currentColor"/><circle cx="14" cy="12" r="2.5" fill="currentColor"/>',
  book: '<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  up: '<path d="M5 20v-6M12 20V9M19 20V4" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
  slow: '<path d="M2.5 16a7.5 7.5 0 0 1 15 0zM17.5 13.5h2.3a1.7 1.7 0 0 1 0 3.4h-2.3M6 16.5v3M14 16.5v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};
export const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
export const chev = `<svg class="chev" viewBox="0 0 24 24" aria-hidden="true">${P.go}</svg>`;
let tt; export function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
export function modal(html, actions) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.innerHTML = `<div class="stack">${html}<div class="stack">${actions.map((a, i) => `<button class="btn ${i ? 'ghost' : ''} full" data-i="${i}">${e(a)}</button>`).join('')}</div></div>`;
    document.body.append(d); d.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (b) { res(+b.dataset.i); d.close(); } }); d.addEventListener('close', () => { res(-1); d.remove(); }); d.showModal();
  });
}
export async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } t.remove(); return ok; } }
export const plural = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;
