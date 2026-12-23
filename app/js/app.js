import { $ } from './ui.js'; import * as E from './engine.js'; import * as M from './media.js'; import * as S from './screens.js'; import * as F from './flows.js'; import { open, save, connectCloud } from './store.js';
try { const t = localStorage.getItem('aisance:theme'); if (t) S.setTheme(t); } catch { }
// Typographie française : pas de « ? » ni de « : » seuls en début de ligne.
const nb = n => { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) if (/ [:;!?»]|« /.test(t.data) && !t.parentElement?.closest('[lang=en],textarea')) t.data = t.data.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'); };
new MutationObserver(L => { for (const m of L) for (const n of m.addedNodes) if (n.nodeType === 1) nb(n); }).observe(document.body, { childList: true, subtree: true });
addEventListener('pointerdown', M.unlock, { once: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { save(true); if (!M.isTrack()) M.stop(); } });
try {
  const [r] = await Promise.all([fetch('data/content.json').then(x => { if (!x.ok) throw new Error(x.status); return x.json(); }), open()]);
  const ix = E.indexContent(r); await M.initAudio(ix); S.setup(ix); F.setup(ix, S.home); S.boot(); F.askSample();
  connectCloud(() => { if (!$('.play')) S.boot(); });
} catch (x) { console.error(x); $('#app').innerHTML = '<div class="boot"><strong>Aisance</strong><p>Les leçons n\'ont pas pu se charger. Vérifie ta connexion.</p><button class="btn white" id="retry">Réessayer</button></div>'; $('#retry').onclick = () => location.reload(); }
if ('serviceWorker' in navigator && !window.claude && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
