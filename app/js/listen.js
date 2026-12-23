// Mode écouteurs : une séance tout audio, en une seule piste, qui continue téléphone verrouillé.
import { $, $$, e, ic, toast, plural } from './ui.js';
import * as M from './media.js'; import * as E from './engine.js'; import { store, save } from './store.js'; import { foot } from './exercises.js'; import { logTime } from './flows.js';
let IX, home; export const setup = (ix, h) => { IX = ix; home = h; };
const PACE = [[0.9, 'Court'], [1.3, 'Normal'], [2, 'Long']], MIN = [5, 10, 20];
const shell = (title, body) => { onkeydown = null; M.stop(); $$('.foot').forEach(f => f.remove()); $('#app').onclick = null; $('#app').innerHTML = `<div class="play wrap"><div class="top"><button class="x" aria-label="Fermer">${ic('x')}</button><h3 class="grow">${e(title)}</h3></div><div class="body in" id="box">${body}</div></div>`; scrollTo(0, 0); $('.x').onclick = home; return $('#box'); };

export function menu() {
  const P = store.P, o = P.audio ||= { m: 10, g: 1.3 }, chips = (L, cur, k) => `<div class="chips">${L.map(([v, t]) => `<button class="chip" data-${k}="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const box = shell('Mode écouteurs', `<h1>Travaille sans regarder</h1><p>Tu entends une phrase en français, puis un silence pour la dire en anglais, puis la bonne version. Tu peux verrouiller ton téléphone et le ranger.</p>
  <div class="stack"><h3>Durée</h3>${chips(MIN.map(m => [m, m + ' min']), o.m, 'm')}</div><div class="stack"><h3>Silence pour répondre</h3>${chips(PACE, o.g, 'g')}</div><p class="mute">En voiture, lance la séance avant de démarrer.</p>`);
  box.onclick = ev => { const b = ev.target.closest('.chip'); if (!b) return; const k = 'm' in b.dataset ? 'm' : 'g'; o[k] = +b.dataset[k]; $$(`[data-${k}]`, box).forEach(x => x.setAttribute('aria-pressed', x === b)); save(); };
  foot('', { label: 'Lancer la séance' }).then(() => { M.unlock(); prepare(o); });
}
async function prepare(o) {
  const P = store.P, box = shell('Mode écouteurs', '<h1>Je prépare ta séance…</h1><div class="prog" style="flex:none"><i style="width:4%"></i></div>'), items = E.planAudio(P, IX, Date.now(), o.m, M.canTrack);
  const g = await M.gather(items, x => { const i = $('.prog i', box); if (i) i.style.width = Math.max(4, x * 100) + '%'; }); if (!box.isConnected) return;
  if (g.items.length < 4) { box.innerHTML = '<h1>Les voix ne sont pas dans ton téléphone</h1><p>Connecte-toi le temps de préparer la séance. Pour t\'en servir partout, va une fois dans Progrès, Réglages, puis « Voix du mode écouteurs ».</p>'; return foot('', { label: 'Retour' }).then(home); }
  const sc = E.audioScript(g.ms, g.cues, o.m, o.g); player(P, g.items.slice(0, sc.used), sc, g.blob(sc.segs));
}
function player(P, items, sc, blob) {
  const S = sc.segs, box = shell('Mode écouteurs', `<div class="prog" style="flex:none"><i style="width:0"></i></div><div class="stack" style="flex:1;align-content:center;text-align:center;min-height:240px"><p class="ask" id="ph"></p><p class="phrase" id="fr"></p><p class="phrase" id="en" lang="en" style="color:var(--link)"></p></div>
  <div class="row" style="justify-content:center;gap:26px"><button class="round soft" data-prev aria-label="Phrase précédente">${ic('prev')}</button><button class="round big" data-pp aria-label="Pause">${ic('hold')}</button><button class="round soft" data-next aria-label="Phrase suivante">${ic('next')}</button></div><p class="mute" id="left" style="text-align:center"></p>`); box.style.paddingBottom = '40px';
  const heard = new Set(); let cur = -1, last = 0, listened = 0, done = false; const starts = S.map((s, j) => j).filter(j => S[j].k === 'word' || (S[j].k === 'fr' && S[j + 1]?.k === 'say'));
  const at = t => { let a = 0, b = S.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (S[m].t <= t) a = m; else b = m - 1; } return a; };
  const time = t => {
    const dt = t - last; if (dt > 0 && dt < 5000) listened += dt; last = t; const j = at(t); $('.prog i', box).style.width = t / sc.ms * 100 + '%'; const r = Math.max(0, Math.ceil((sc.ms - t) / 6e4)); $('#left').textContent = r > 1 ? `Encore ${r} minutes` : 'Moins d\'une minute'; if (j === cur) return; const s = S[cur = j], w = items[s.i]?.w;
    $('#ph').textContent = s.l || 'Mode écouteurs'; $('#fr').textContent = !w || !s.f ? '' : s.k === 'word' ? w.fr : w.exfr; $('#en').textContent = !w || !s.v ? '' : s.k === 'word' ? w.en : w.ex;
    if (s.k === 'gap' && S[j - 1]?.k === 'word') { $('#fr').textContent = w.fr; $('#en').textContent = w.en; } if (s.k === 'en') heard.add(s.i);
    if (!w) tr.label('Mode écouteurs', 'Aisance'); else if (s.k === 'fr') tr.label(w.exfr, 'À toi, en anglais'); else if (s.k === 'word') tr.label(w.en, w.fr); else if (s.k === 'en' && s.f) tr.label(w.ex, w.exfr);
  };
  const jump = d => { const t = tr.at(), L = starts.map(j => S[j].t), k = d > 0 ? L.find(x => x > t + 50) : [...L].reverse().find(x => x < t - 1500); tr.seek(k ?? (d > 0 ? sc.ms - 300 : 0)); last = k ?? 0; time(tr.at()); };
  const finish = async bad => { if (done) return; done = true; const n = heard.size; tr.close(); if (listened > 3e4) { logTime(P, Date.now() - listened, 'output'); await save(true); } if (bad && !n) { toast('La lecture n\'a pas démarré. Réessaie.'); return home(); } n ? review(P, items.filter((_, i) => heard.has(i)), listened) : home(); };
  const tr = M.playTrack(blob, { time, end: finish, prev: () => jump(-1), next: () => jump(1), state: on => { const b = $('[data-pp]', box); if (b) { b.innerHTML = ic(on ? 'hold' : 'run'); b.setAttribute('aria-label', on ? 'Pause' : 'Lire'); } } });
  $('.x').onclick = () => finish(); $('[data-prev]', box).onclick = () => jump(-1); $('[data-next]', box).onclick = () => jump(1); $('[data-pp]', box).onclick = () => tr.paused() ? tr.play() : tr.pause();
  time(0); tr.play().then(ok => { if (!ok && !done) { $('[data-pp]', box).innerHTML = ic('run'); $('#ph').textContent = 'Prêt : touche le bouton pour écouter'; } });
}
function review(P, items, listened) {
  const miss = new Set(), mins = Math.max(1, Math.round(listened / 6e4)), box = shell('Mode écouteurs', `<h1>${plural(items.length, 'phrase travaillée', 'phrases travaillées')}</h1><p>${plural(mins, 'minute')} d'écoute. Touche les phrases que tu n'as pas su dire : elles reviendront plus vite.</p><div>${items.map((it, i) => `<button class="item" data-i="${i}" aria-pressed="false"><span class="grow"><b lang="en">${e(it.w.ex)}</b><br><span class="mute">${e(it.w.exfr)}</span></span><span class="tag" data-t>${it.fresh ? 'nouveau' : ''}</span></button>`).join('')}</div>`);
  $$('[data-t]', box).forEach(t => t.hidden = !t.textContent);
  box.onclick = ev => { const b = ev.target.closest('[data-i]'); if (!b) return; const it = items[+b.dataset.i], id = it.w.id, on = !miss.has(id), t = $('[data-t]', b); on ? miss.add(id) : miss.delete(id); b.setAttribute('aria-pressed', on); t.hidden = !on && !it.fresh; t.className = 'tag' + (on ? ' hot' : ''); t.textContent = on ? 'à revoir' : it.fresh ? 'nouveau' : ''; };
  const end = async () => { E.closeAudio(P, items, miss, Date.now()); await save(true); home(); toast('Tes révisions sont à jour'); };
  $('.x').onclick = end; foot('', { label: 'Terminer' }).then(end);
}
