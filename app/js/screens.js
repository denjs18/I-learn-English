// Les quatre onglets, les pages de détail, l'accueil des nouveaux et les réglages.
import { $, $$, e, ic, chev, toast, modal, copy, plural, md } from './ui.js';
import * as M from './media.js'; import * as E from './engine.js'; import * as F from './flows.js'; import { lit } from './exercises.js'; import * as Talk from './talk.js'; import * as Prep from './prep.js'; import * as Listen from './listen.js';
import { store, save, use, remove, exportText, importText } from './store.js';
let IX; let plan = null, planKey = ''; let tab = 'day';
export const setup = ix => { IX = ix; };
const app = () => $('#app'), P = () => store.P;
const TABS = [['day', 'Aujourd\'hui', 'day'], ['path', 'Parcours', 'map'], ['train', 'Pratiquer', 'book'], ['me', 'Progrès', 'up']];
const tabsHtml = cur => `<nav class="tabs" aria-label="Navigation principale"><div>${TABS.map(([k, t, i]) => `<button data-tab="${k}" ${k === cur ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span></button>`).join('')}</div></nav>`;
/** Affiche une page. on : { sélecteur: (élément) => … } */
function page(html, on = {}, cur = tab) {
  M.stop(); onkeydown = null; $$('.foot').forEach(f => f.remove()); app().innerHTML = `<div class="in">${html}</div>${tabsHtml(cur)}`; scrollTo(0, 0);
  app().onclick = ev => { const t = ev.target.closest('[data-tab]'); if (t) return go(t.dataset.tab); for (const [s, f] of Object.entries(on)) { const b = ev.target.closest(s); if (b) return f(b, ev); } };
}
export function go(t = tab) { tab = t; ({ day, path, train, me })[t](); }
export const home = () => { app().onclick = null; go('day'); };
const start = f => { app().onclick = null; f(); };
const head = (title, back, sub = '') => `<header class="field flat"><div class="wrap stack" style="gap:8px"><button class="btn txt" data-back style="color:#fff;justify-self:start;min-height:44px;padding:0">‹ ${e(back)}</button><h1>${e(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div></header>`;
const thTitle = id => IX.themeById.get(id)?.title || '';

// ---------- Aujourd'hui ----------
const KIND = { dialogue: 'Dialogue', text: 'Écoute', grammar: 'Grammaire', topic: 'Parler', sound: 'Prononciation' };
function getPlan() { const p = P(), k = [p.id, E.dayKey(), p.sessions, p.minutes, Object.keys(p.cards).length, p.lastCheck, p.themes.join(), p.focus.g.join(), p.history.length, p.listens || 0, p.custom.length].join(); if (k !== planKey) { plan = E.planSession(p, IX, Date.now()); planKey = k; } return plan; }
function weekHtml(p) {
  const t = new Date(), mon = new Date(t); mon.setDate(t.getDate() - (t.getDay() + 6) % 7);
  return `<div class="week">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); const k = E.dayKey(d), on = p.days[k] >= 1; return `<div class="${on ? 'on' : ''} ${k === E.dayKey() ? 'now' : ''}"><i>${on ? ic('ok') : ''}</i><span aria-label="${d.toLocaleDateString('fr-FR', { weekday: 'long' })}${on ? ', fait' : ''}">${n}</span></div>`; }).join('')}</div>`;
}
function day() {
  const p = P(), S = getPlan(), done = p.days[E.dayKey()] || 0, full = done >= p.minutes * 0.7, hard = E.insights(p, IX).hard, due = E.checkDue(p, Date.now()), h = new Date().getHours();
  const stops = [S.reviews.length && ['Révisions', plural(S.reviews.length, 'mot')], S.words.length && ['Mots nouveaux', S.words.length], ...S.mods.map(m => [m.x.title, KIND[m.k]]), p.minutes >= 15 && Object.values(p.cards).filter(c => c.s > 6).length >= 20 && ['Sprint', '45 s']].filter(Boolean);
  const prep = Prep.current(p), nDays = Object.keys(p.days).filter(k => p.days[k] >= 1).length;
  page(`<header class="field"><div class="wrap"><p>${h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour'} ${e(p.name)}</p><h1>${full ? 'Séance du jour faite' : done >= 1 ? 'On continue ?' : 'Ta séance du jour'}</h1>
  <div class="route">${stops.map(([a, b]) => `<div class="stop"><i></i><b>${e(a)}</b><span>${e(b)}</span></div>`).join('')}</div>
  <button class="btn ${full ? 'white' : 'hot'} full" data-start>${full ? 'Faire une séance de plus' : `Commencer · ${p.minutes} min`}</button></div></header>
  <main class="wrap">${due ? `<section class="section"><div class="call"><h2>C'est l'heure du bilan</h2><p>Six minutes pour vérifier que l'app te donne le bon niveau, et la régler si besoin.</p><button class="btn" data-check>Faire le bilan</button></div></section>` : ''}
  <section class="section stack"><div class="row sp"><h2>Ta semaine</h2>${nDays ? `<span class="mute">${plural(nDays, 'jour')} au total</span>` : ''}</div>${weekHtml(p)}</section>
  <section class="section"><h2>Tu as un moment ?</h2><button class="item" data-quick><span class="grow"><b>Pause de 5 minutes</b><br><span class="mute">Révisions et quelques mots, sans module</span></span>${chev}</button>
  <button class="item" data-listen><span class="grow"><b>Mode écouteurs</b><br><span class="mute">En voiture ou en marchant, sans regarder l'écran</span></span>${chev}</button>
  <button class="item" data-talk><span class="grow"><b>Parler avec Claude</b><br><span class="mute">Raconte ta journée : il répond et te corrige</span></span>${chev}</button>
  ${prep ? `<button class="item" data-prep><span class="grow"><b>${e(prep.title)}</b><br><span class="mute">Ta préparation : ${plural(E.prepTodo(p, IX, prep).length, 'mot')} à apprendre</span></span>${chev}</button>` : ''}
  ${hard.length >= 3 ? `<button class="item" data-hard><span class="grow"><b>Mots qui te résistent</b><br><span class="mute" lang="en">${hard.slice(0, 4).map(x => e(x.w.en)).join(', ')}</span></span><span class="tag hot">${hard.length}</span></button>` : ''}</section>
  ${p.notes[0] ? `<section class="section"><div class="note"><b>Le conseil de Claude</b><br>${e(p.notes[0].n)}</div></section>` : ''}</main>`, {
    '[data-start]': () => start(() => F.session({ plan: S, daily: true })), '[data-check]': () => start(F.check),
    '[data-quick]': () => start(() => F.session({ plan: E.planSession(p, IX, Date.now(), { minutes: 5 }), quick: true })),
    '[data-hard]': () => start(() => F.session({ quick: true, plan: { reviews: hard.slice(0, 15), words: [], mods: [], minutes: 5 } })), '[data-talk]': () => start(Talk.menu), '[data-listen]': () => start(Listen.menu), '[data-prep]': () => start(() => Prep.open(prep)),
  });
}

// ---------- Parcours ----------
const COL = { quotidien: ['#1d3fbb', '#8fa6ff'], cuisine: ['#c2410c', '#ff9a5c'], corps: ['#b3164f', '#ff86ad'], esprit: ['#7a2fb0', '#cf9bff'], monde: ['#0b7a50', '#4fd6a0'], loisirs: ['#8a6400', '#f0c64a'], travail: ['#3d4a73', '#b3bfe6'], 'société': ['#0b7285', '#5fd0e6'], langue: ['#9c3a1e', '#f2a288'], 'parler vrai': ['#a3228f', '#f394e2'], 'mots courants': ['#4a5a1f', '#bcd06a'], 'mes mots': ['#d43d1a', '#ff7a55'] };
const DOM = { quotidien: 'Au quotidien', cuisine: 'Cuisine et repas', corps: 'Corps et santé', esprit: 'Dans la tête', monde: 'Le monde autour', loisirs: 'Loisirs', travail: 'Travail', 'société': 'Société', langue: 'Mots de base', 'parler vrai': 'Parler vrai', 'mots courants': 'Grand vocabulaire', 'mes mots': 'Mes mots' };
const knownIn = t => t.list.reduce((a, w) => a + (P().cards[w.id] ? 1 : 0), 0);
function path() {
  const p = P(), by = {}; for (const t of IX.themes) if (t.list.length) (by[t.domain] ??= []).push(t); const n = Object.keys(p.cards).filter(id => IX.byId.has(id)).length;
  page(`<header class="field flat"><div class="wrap stack" style="gap:6px"><h1>Parcours</h1><p>${n.toLocaleString('fr-FR')} mots rencontrés sur ${IX.all.length.toLocaleString('fr-FR')}. Tes séances piochent partout ; ici, tu choisis ta destination.</p></div></header>
  <main class="wrap">${Object.entries(by).map(([d, L]) => `<section class="section line" style="--c:light-dark(${(COL[d] || COL.travail).join()})"><h2>${DOM[d] || e(d)}</h2>${L.map(t => { const k = knownIn(t); return `<button class="st ${k >= t.list.length * 0.9 ? 'full' : ''}" data-th="${e(t.id)}"><i></i><span>${e(t.title)}${p.themes.includes(t.id) ? ' <span class="tag">prioritaire</span>' : ''}</span><em aria-label="${k} mots rencontrés sur ${t.list.length}">${k ? k + ' / ' : ''}${t.list.length}</em></button>`; }).join('')}</section>`).join('')}</main>`, { '[data-th]': b => theme(b.dataset.th) });
}
const wordRow = w => { const c = P().cards[w.id], s = !c ? '' : E.isMature(c) ? 'solide' : c.s > 5 ? 'en bonne voie' : 'fragile'; return `<li class="item"><button class="round soft" data-say="${e(w.id)}" aria-label="Écouter ${e(w.en)}">${ic('play')}</button><button class="grow" data-word="${e(w.id)}" style="background:none;border:0;padding:0;text-align:left"><b lang="en">${e(w.en)}</b><br><span class="mute">${e(w.fr)}</span></button>${s ? `<span class="tag ${s === 'fragile' ? 'hot' : ''}">${s}</span>` : `<span class="mute small">${E.LV[w.lv]}</span>`}</li>`; };
const wordActs = { '[data-say]': b => M.sayWord(IX.byId.get(b.dataset.say)), '[data-word]': b => card(IX.byId.get(b.dataset.word)) };
async function card(w) {
  M.sayWord(w); const c = P().cards[w.id], mine = w.th === 'perso';
  const acts = ['Écouter l\'exemple', c ? (E.isMature(c) ? 'Le revoir plus souvent' : 'Je le connais bien') : 'L\'ajouter à mes révisions', 'Fermer'], off = w.ex ? 0 : 1;
  const v = await modal(`<div><span class="tag">${E.LV[w.lv]}</span> <span class="small mute">${e(thTitle(w.th))}</span></div><p class="word" lang="en">${e(w.en)}</p><p class="phrase">${e(w.fr)}</p>${w.ex ? `<p lang="en">${lit(w)}</p><p class="mute">${e(w.exfr)}</p>` : ''}${mine ? '<p class="small mute">Mot ajouté par toi ou par Claude.</p>' : ''}`, acts.slice(off));
  if (v < 0) return; const i = v + off; if (i === 0) { M.sayWord(w, true); return; }
  if (i === 1) { const now = Date.now(); if (!c) { E.recordWord(P(), w, 1, 'enfr', now); toast('Ajouté : il sera dans ta prochaine séance'); } else if (E.isMature(c)) { c.s = 3; c.u = now; toast('Il reviendra dès la prochaine séance'); } else { P().cards[w.id] = E.knownCard(now, Math.random()); toast('Noté, on vérifiera dans quelques semaines'); } save(); }
}
function theme(id) {
  const p = P(), t = IX.themeById.get(id), k = knownIn(t), due = E.dueCards(p, IX, Date.now()).filter(x => x.w.th === id), left = t.list.length - k, pr = p.themes.includes(id); let show = 60;
  const L = [...t.list].sort((a, b) => a.lv - b.lv);
  page(`${head(t.title, 'Parcours', `${k} sur ${t.list.length} mots rencontrés`)}<main class="wrap"><section class="section stack">${left || due.length ? `<button class="btn full hot" data-learn>${left ? `Apprendre ${plural(Math.min(8, left), 'mot')}${due.length ? ` et en revoir ${Math.min(15, due.length)}` : ''}` : `Revoir ${plural(due.length, 'mot')}`}</button>` : '<div class="note">Tu as rencontré tous les mots de ce thème. L\'app les ramène quand il faut.</div>'}<button class="btn ghost full" data-pr aria-pressed="${pr}">${pr ? 'Retirer de mes priorités' : 'Donner la priorité à ce thème'}</button></section><section class="section"><h2>Les mots</h2><ul id="wl">${L.slice(0, show).map(wordRow).join('')}</ul>${L.length > show ? '<button class="btn ghost full" data-more>Voir plus de mots</button>' : ''}</section></main>`, {
    '[data-back]': () => go('path'), '[data-learn]': () => start(() => F.session({ quick: true, plan: { reviews: due.slice(0, 15), words: E.newWords(p, IX, 8, Date.now(), { theme: id }), mods: [], minutes: 8 } })),
    '[data-pr]': () => { p.themes = pr ? p.themes.filter(x => x !== id) : [...p.themes, id]; save(); theme(id); }, '[data-more]': b => { $('#wl').insertAdjacentHTML('beforeend', L.slice(show, show += 100).map(wordRow).join('')); if (show >= L.length) b.remove(); }, ...wordActs,
  }, 'path');
}

// ---------- Pratiquer ----------
const LISTS = { grammar: ['Grammaire', 'Les règles qui font la différence, expliquées en français'], dialogue: ['Dialogues', 'Écouter, comprendre, puis jouer ton rôle'], text: ['Histoires à écouter', 'Entraîner l\'oreille sur des textes suivis'], topic: ['Sujets de conversation', 'Parler une minute sur un thème, avec des phrases d\'appui'], sound: ['Prononciation', 'Les sons que les francophones confondent'] };
const listOf = k => ({ grammar: IX.grammar, dialogue: IX.dialogues, text: IX.texts, topic: IX.topics, sound: IX.sounds })[k];
function train() {
  page(`<header class="field flat"><div class="wrap stack" style="gap:14px"><h1>Pratiquer</h1><form role="search" id="sf"><input class="inp" id="q" type="search" style="color:var(--ink)" placeholder="Chercher un mot" aria-label="Chercher un mot" autocomplete="off" autocapitalize="off"></form></div></header><main class="wrap"><section class="section" id="res" hidden></section><section class="section" id="menu">
  <button class="item" data-talk><span class="grow"><b>Parler avec Claude</b><br><span class="mute">Raconte ta journée, joue une scène, sois corrigé</span></span>${chev}</button>
  <button class="item" data-prepare><span class="grow"><b>Prépare-moi à…</b><br><span class="mute">Une situation qui arrive : les mots, puis la répétition</span></span>${chev}</button>
  <button class="item" data-listen><span class="grow"><b>Mode écouteurs</b><br><span class="mute">Une phrase en français, un silence, la bonne version</span></span>${chev}</button>${P().fixes?.length ? `<button class="item" data-fixes><span class="grow"><b>Mes phrases corrigées</b><br><span class="mute">Tes erreurs de conversation, à transformer en réflexes</span></span><span class="mute">${P().fixes.length}</span>${chev}</button>` : ''}
  ${Object.entries(LISTS).map(([k, [t, d]]) => { const L = listOf(k), n = L.filter(x => P().done[x.id]).length; return `<button class="item" data-list="${k}"><span class="grow"><b>${t}</b><br><span class="mute">${d}</span></span><span class="mute">${n ? n + ' / ' : ''}${L.length}</span>${chev}</button>`; }).join('')}
  <button class="item" data-irr><span class="grow"><b>Verbes irréguliers</b><br><span class="mute">be, was, been : à écouter et à réciter</span></span><span class="mute">${IX.irregular.length}</span>${chev}</button>
  <button class="item" data-add><span class="grow"><b>Ajouter un mot</b><br><span class="mute">Croisé au travail ou dans une série ? Mets-le dans tes révisions</span></span>${chev}</button></section></main>`, {
    '[data-talk]': () => start(Talk.menu), '[data-prepare]': () => start(Prep.menu), '[data-listen]': () => start(Listen.menu), '[data-fixes]': () => start(Talk.fixes), '[data-list]': b => list(b.dataset.list), '[data-irr]': irregular, '[data-add]': () => addForm(''), '[data-addq]': b => addForm(b.dataset.addq), ...wordActs,
  });
  const q = $('#q'); $('#sf').onsubmit = ev => { ev.preventDefault(); q.blur(); };
  q.oninput = () => { const s = E.norm(q.value), r = $('#res'); $('#menu').hidden = !!s; r.hidden = !s; if (!s) return; r.innerHTML = found(s); };
}
function found(s) {
  const L = []; for (const w of IX.all) { const a = E.norm(w.en), b = E.norm(w.fr); const sc = a === s || a === 'to ' + s ? 0 : b.split(/[ ,]+/).includes(s) ? 1 : a.startsWith(s) || a.startsWith('to ' + s) ? 2 : b.startsWith(s) ? 3 : s.length > 2 && (a.includes(s) || b.includes(s)) ? 4 : 9; if (sc < 9) L.push([sc, w]); }
  L.sort((x, y) => x[0] - y[0] || x[1].lv - y[1].lv); const raw = $('#q').value.trim();
  return `<ul>${L.slice(0, 40).map(x => wordRow(x[1])).join('')}</ul>${L.length ? '' : `<p class="mute">Ce mot n'est pas encore dans l'app.</p>`}<button class="btn ghost full" style="margin-top:14px" data-addq="${e(raw)}">Ajouter « ${e(raw)} » à mes mots</button>`;
}
function addForm(v) {
  page(`${head('Ajouter un mot', 'Pratiquer')}<main class="wrap"><form class="section stack" id="af"><label class="stack" style="gap:6px"><b>En anglais</b><input class="inp" name="en" lang="en" required maxlength="80" autocapitalize="off" value="${e(v)}"></label><label class="stack" style="gap:6px"><b>En français</b><input class="inp" name="fr" required maxlength="80"></label><label class="stack" style="gap:6px"><b>Une phrase où tu l'as vu <span class="mute">(facultatif)</span></b><textarea class="inp" name="ex" lang="en" maxlength="160"></textarea></label><label class="stack" style="gap:6px"><b>Sa traduction <span class="mute">(facultatif)</span></b><textarea class="inp" name="exfr" maxlength="160"></textarea></label><button class="btn full">Ajouter à mes révisions</button></form></main>`, { '[data-back]': () => go('train') }, 'train');
  $('#af').onsubmit = ev => { ev.preventDefault(); const f = ev.target.elements; if (E.addWord(P(), IX, f.en.value, f.fr.value, f.ex.value, f.exfr.value)) { const w = IX.byId.get(P().custom.at(-1).id); E.recordWord(P(), w, 1, 'enfr', Date.now()); save(); toast('Ajouté à « Mes mots »'); go('train'); } else toast('Ce mot est déjà dans ta liste'); };
}
function list(k) {
  const [t, d] = LISTS[k], p = P(), L = [...listOf(k)].sort((a, b) => a.lv - b.lv), back = () => { app().onclick = null; list(k); };
  page(`${head(t, 'Pratiquer', e(d))}<main class="wrap"><section class="section"><ul>${L.map(x => { const n = p.done[x.id]; return `<li><button class="item" data-go="${e(x.id)}"><span class="tag">${E.LV[x.lv]}</span><span class="grow"><b>${e(x.title)}</b>${n ? `<br><span class="mute small">Fait ${plural(n.n, 'fois', 'fois')}, meilleur score ${Math.round(n.best * 100)} %</span>` : ''}</span>${chev}</button></li>`; }).join('')}</ul></section></main>`, { '[data-back]': () => go('train'), '[data-go]': b => start(() => F.module(k, b.dataset.go, back)) }, 'train');
}
function irregular() {
  const L = [...IX.irregular].sort((a, b) => a[4] - b[4] || a[0].localeCompare(b[0])); const f = s => s.split('/')[0];
  page(`${head('Verbes irréguliers', 'Pratiquer', 'Cache une colonne, récite, puis touche une ligne pour vérifier.')}<main class="wrap"><section class="section stack"><button class="btn ghost" data-hide aria-pressed="false">Cacher les formes</button><table><thead><tr><th>Base</th><th>Prétérit</th><th>Participe</th></tr></thead><tbody>${L.map((v, i) => `<tr data-v="${i}" role="button" tabindex="0"><td><b lang="en">${e(v[0])}</b><br><span class="small mute">${e(v[3])}</span></td><td lang="en" class="h">${e(v[1])}</td><td lang="en" class="h">${e(v[2])}</td></tr>`).join('')}</tbody></table></section></main>`, {
    '[data-back]': () => go('train'), '[data-hide]': b => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.textContent = on ? 'Montrer les formes' : 'Cacher les formes'; $$('.h').forEach(x => x.style.opacity = on ? 0 : 1); },
    '[data-v]': r => { $$('.h', r).forEach(x => x.style.opacity = 1); const v = L[+r.dataset.v]; M.sayText('bf_emma', v[0] === 'read' ? 'read, red, red' : [v[0], f(v[1]), f(v[2])].join(', ')); },
  }, 'train');
}

// ---------- Progrès ----------
function curve(H) {
  if (H.length < 2) return ''; const X = i => 34 + i / (H.length - 1) * 256, t0 = H[0].t, t1 = H.at(-1).t, x = h => t1 > t0 ? 34 + (h.t - t0) / (t1 - t0) * 250 : X(0), v = H.map(h => E.overall(h.lv)), lo = Math.max(0, Math.floor(Math.min(...v) - 0.3)), hi = Math.min(6, Math.max(lo + 2, Math.ceil(Math.max(...v) + 0.3))), y = q => 140 - (q - lo) / (hi - lo) * 125;
  const f = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), pts = H.map((h, i) => [x(h), y(v[i])]);
  return `<svg class="curve" viewBox="0 0 300 165" style="height:auto" role="img" aria-label="Niveau global de ${E.levelName(v[0])} à ${E.levelName(v.at(-1))}">${Array.from({ length: hi - lo }, (_, i) => `<line x1="30" x2="294" y1="${y(lo + i)}" y2="${y(lo + i)}" stroke="var(--line)"/><text x="0" y="${y(lo + i + 0.5) + 5}">${E.LV[lo + i]}</text>`).join('')}<polyline points="${pts.map(q => q.join()).join(' ')}" fill="none" stroke="var(--link)" stroke-width="2" stroke-linejoin="round"/>${pts.map((q, i) => `<g><circle cx="${q[0]}" cy="${q[1]}" r="12" fill="transparent"/><circle cx="${q[0]}" cy="${q[1]}" r="4" fill="var(--link)" stroke="var(--bg)" stroke-width="2"/><title>${f(H[i].t)} : ${E.levelName(v[i])}, ${v[i].toFixed(1)} sur 6</title></g>`).join('')}<text x="34" y="162">${f(t0)}</text><text x="292" y="162" text-anchor="end">${f(t1)}</text></svg>`;
}
const NAMES = { placement: 'Test de départ', bilan: 'Bilan', claude: 'Bilan avec Claude' };
function me() {
  const p = P(), i = E.insights(p, IX), C = Object.entries(p.cards).filter(([id]) => IX.byId.has(id)).map(x => x[1]), solid = C.filter(E.isMature).length, h = Object.values(p.days).reduce((a, b) => a + b, 0), r = E.retention(p), H = p.history, li = (L, f) => L.map(f).join('');
  page(`<header class="field flat"><div class="wrap stack"><div class="row sp"><h1>Progrès</h1><button class="btn white sm" data-set>Réglages</button></div><div class="figs"><div><span class="fig">${E.levelName(E.overall(p.lv))}</span><small>niveau global</small></div><div><span class="fig">${solid}</span><small>mots solides</small></div><div><span class="fig">${h < 60 ? Math.round(h) : (h / 60).toFixed(h < 600 ? 1 : 0).replace('.', ',')}</span><small>${h < 60 ? 'minutes' : 'heures'}</small></div></div></div></header>
  <main class="wrap"><section class="section stack"><h2>Tes quatre compétences</h2>${F.levelBars(p.lv)}</section>
  <section class="section stack"><h2>Cap des 3 000 mots</h2><div class="bar" role="img" aria-label="${solid} mots solides sur 3000"><i style="width:${Math.max(solid ? 1.5 : 0, Math.min(100, solid / 30))}%;background:var(--accent)"></i></div><p class="mute">Avec environ 3 000 familles de mots, on suit à peu près 95 % d'une conversation courante. Tu en as ${solid} de solides et ${C.length - solid} en cours${p.lv.vocab > 1.5 ? ', sans compter ceux que tu connaissais déjà' : ''}.</p></section>
  ${H.length > 1 ? `<section class="section stack"><h2>Ton niveau dans le temps</h2>${curve(H)}<details><summary class="mute" style="min-height:44px;display:flex;align-items:center;cursor:pointer">Voir les bilans en détail</summary><table><thead><tr><th>Date</th><th>Mesure</th><th>Niveau</th></tr></thead><tbody>${li([...H].reverse().slice(0, 20), x => `<tr><td>${new Date(x.t).toLocaleDateString('fr-FR')}</td><td>${NAMES[x.kind] || 'Bilan'}</td><td>${E.levelName(E.overall(x.lv))} (${E.overall(x.lv).toFixed(1).replace('.', ',')})</td></tr>`)}</tbody></table></details></section>` : ''}
  <section class="section stack"><h2>Forces et points à travailler</h2>${i.strongThemes.length || i.strongGrammar.length || i.weakThemes.length || i.weakGrammar.length ? `${i.strongThemes.length + i.strongGrammar.length ? `<p><b>Tu es à l'aise :</b> ${li([...i.strongThemes, ...i.strongGrammar], x => e(x.title) + ' · ').slice(0, -3)}</p>` : ''}${li(i.weakGrammar, x => `<button class="item" data-gr="${e(x.id)}"><span class="grow"><b>${e(x.title)}</b><br><span class="mute">${Math.round(x.r * 100)} % de réussite</span></span>${chev}</button>`)}${li(i.weakThemes, x => `<button class="item" data-th="${e(x.id)}"><span class="grow"><b>${e(x.title)}</b><br><span class="mute">${Math.round(x.r * 100)} % de réussite</span></span>${chev}</button>`)}` : '<p class="mute">Encore quelques séances et l\'app saura te dire où tu es fort et où tu bloques.</p>'}${r !== null ? `<p class="mute">Tu retrouves ${Math.round(r * 100)} % des mots révisés. ${r < 0.8 ? 'C\'est un peu juste : l\'app ralentit les nouveautés.' : r > 0.93 ? 'C\'est très haut : l\'app accélère.' : 'C\'est la bonne zone.'}</p>` : ''}</section>
  <section class="section stack"><h2>Vérifier et ajuster</h2><p>L'app se règle seule à chaque séance et te propose un bilan environ une fois par semaine. Claude peut aller plus loin en discutant vraiment avec toi.</p><button class="btn full" data-check>Faire un bilan maintenant</button><button class="btn ghost full" data-coach>Bilan de la semaine avec Claude</button></section></main>`, { '[data-set]': settings, '[data-check]': () => start(F.check), '[data-coach]': () => start(F.coach), '[data-th]': b => theme(b.dataset.th), '[data-gr]': b => start(() => F.module('grammar', b.dataset.gr, () => go('me'))) });
}

// ---------- Réglages ----------
const MIN = [[10, 'Un petit pas chaque jour'], [15, 'Le bon rythme pour progresser'], [25, 'Progression rapide'], [40, 'Immersion']];
/** Téléchargement des voix ; fr ajoute celles du mode écouteurs. */
async function dl(fr) {
  const B = $$('[data-dl],[data-dlfr]'), say = t => { const d = $('#dl'); if (d) d.textContent = t; }; B.forEach(x => x.disabled = true);
  const bad = await M.downloadAll(x => say(`${Math.round(x * 100)} %`), fr);
  say(bad ? `${plural(bad, 'paquet')} n'ont pas pu être téléchargés. Réessaie en Wi-Fi.` : fr ? 'Le mode écouteurs marche maintenant sans connexion.' : 'Toutes les voix sont dans ton téléphone.'); B.forEach(x => x.disabled = false);
}
function settings() {
  const p = P(), others = store.list.filter(x => x.id !== p.id), inClaude = !!window.claude?.use, th = document.documentElement.dataset.theme || '';
  page(`${head('Réglages', 'Progrès')}<main class="wrap"><section class="section stack"><h2>Temps par jour</h2><div class="chips">${MIN.map(([m]) => `<button class="chip" data-min="${m}" aria-pressed="${p.minutes === m}">${m} min</button>`).join('')}</div></section>
  <section class="section stack"><h2>Affichage</h2><div class="chips">${[['', 'Comme le téléphone'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, t]) => `<button class="chip" data-theme="${k}" aria-pressed="${th === k}">${t}</button>`).join('')}</div></section>
  <section class="section"><h2>Profils sur ce téléphone</h2><div class="item"><span class="grow"><b>${e(p.name)}</b><br><span class="mute">En cours</span></span></div>${others.map(o => `<button class="item" data-use="${e(o.id)}"><span class="grow"><b>${e(o.name)}</b></span><span class="mute">Passer à ce profil</span>${chev}</button>`).join('')}<button class="btn ghost full" data-new>Ajouter une personne</button></section>
  ${inClaude ? '' : `<section class="section stack"><h2>Utiliser sans connexion</h2><p>Les leçons sont déjà dans le téléphone. Les voix se téléchargent au fur et à mesure, ou d'un coup en Wi-Fi.</p><button class="btn ghost full" data-dl>Télécharger toutes les voix</button><button class="btn ghost full" data-dlfr>Voix du mode écouteurs</button><p id="dl" class="mute" role="status"></p></section>`}
  <section class="section stack"><h2>Sauvegarde</h2><p>${store.cloud ? 'Ta progression est aussi copiée en ligne, dans un espace privé lié à ton compte Claude.' : 'Ta progression reste sur ce téléphone. Copie-la de temps en temps dans une note, ou pour changer d\'appareil.'}</p><button class="btn ghost full" data-exp>Copier ma sauvegarde</button><details><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">Restaurer une sauvegarde</summary><div class="stack"><textarea class="inp" id="imp" aria-label="Sauvegarde à restaurer" placeholder="Colle ici ta sauvegarde"></textarea><button class="btn" data-imp>Restaurer</button></div></details></section>
  <section class="section stack"><h2>Repartir</h2><button class="btn ghost full" data-again>Refaire le test de niveau</button><button class="btn txt" data-del>Supprimer ce profil</button></section>
  <section class="section"><details><summary class="mute" style="min-height:44px;display:flex;align-items:center;cursor:pointer">Sources et licences</summary><p class="small mute">Niveaux de vocabulaire : CEFR-J Wordlist (Tono Laboratory, TUFS) et Octanove Vocabulary Profile C1/C2 (CC BY-SA 4.0). Une partie des phrases d'exemple : Tatoeba (CC BY 2.0 FR), auteurs cités dans le dépôt. Voix : Kokoro (Apache 2.0). Police : Cabin (OFL). Mémoire : algorithme FSRS.</p></details></section></main>`, {
    '[data-back]': () => go('me'), '[data-min]': b => { p.minutes = +b.dataset.min; save(); settings(); }, '[data-theme]': b => { setTheme(b.dataset.theme); settings(); },
    '[data-use]': async b => { await use(b.dataset.use); E.addCustom(IX, P().custom); toast(`Bonjour ${P().name}`); boot(); }, '[data-new]': async () => { await save(true); store.P = null; onboard(true); },
    '[data-dl]': () => dl(false), '[data-dlfr]': () => dl(true),
    '[data-exp]': async () => toast(await copy(exportText()) ? 'Sauvegarde copiée : colle-la dans une note' : 'Copie refusée par le navigateur'),
    '[data-imp]': async () => { try { await importText($('#imp').value); E.addCustom(IX, P().custom); toast('Progression restaurée'); boot(); } catch (x) { toast(x instanceof SyntaxError ? 'Ce texte n\'est pas une sauvegarde complète.' : x.message); } },
    '[data-again]': () => start(F.placement), '[data-del]': async () => { if (await modal(`<h2>Supprimer ${e(p.name)} ?</h2><p>Toute sa progression sera effacée de ce téléphone.</p>`, ['Garder', 'Supprimer']) === 1) { await remove(p.id); if (store.list[0]) await use(store.list[0].id); boot(); } },
  }, 'me');
}
export function setTheme(t) { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; try { localStorage.setItem('aisance:theme', t); } catch { } }

// ---------- Accueil d'une nouvelle personne ----------
const GOALS = ['Parler avec aisance au travail', 'Tenir une conversation sur tout', 'Voyager', 'Comprendre films et séries', 'Lire en anglais', 'Préparer un examen', 'Pour le plaisir'];
const SELF = [[null, 'Je débute vraiment', 'Presque aucun mot. On commence par le tout début.'], [1.2, 'Quelques bases', 'Je comprends des phrases simples, j\'ai du mal à en faire.'], [2.4, 'Je me débrouille', 'Je gère les sujets connus, je bloque sur les autres.'], [3.5, 'Plutôt à l\'aise', 'Je discute, mais il me manque des mots et des nuances.'], [4.6, 'Très à l\'aise', 'Je veux de la précision et du naturel.']];
export function onboard(extra = false) {
  const p = E.newProfile(''), d = { goals: [], themes: [], self: undefined, minutes: 15 }; let n = 0; app().onclick = null;
  const groups = Object.entries({ 'Travail et réunions': ['bureau', 'reunions', 'mails', 'projet'], 'Business et finance': ['affaires', 'carriere'], 'Industrie et aéronautique': ['industrie', 'aero'], 'Informatique': ['informatique'], 'Cuisine et restaurants': ['aliments', 'cuisiner', 'restaurant'], 'Corps et santé': ['corps', 'sante'], 'Voyages': ['voyage', 'transport', 'ville'], 'Sport': ['sport'], 'Cinéma, musique, lecture': ['culture', 'hobbies'], 'Vie de famille et maison': ['famille', 'maison', 'routine'], 'Nature et animaux': ['nature', 'animaux'], 'Actualité et société': ['medias', 'politique', 'justice'], 'Sciences': ['sciences'], 'Émotions et relations': ['emotions', 'personnalite'] });
  const chips = (L, sel) => `<div class="chips">${L.map(x => `<button class="chip" data-c="${e(x)}" aria-pressed="${sel.includes(x)}">${e(x)}</button>`).join('')}</div>`;
  const steps = [
    () => ['Comment tu t\'appelles ?', '<input class="inp" id="nm" autocomplete="given-name" maxlength="30" aria-label="Ton prénom">', () => { const v = $('#nm').value.trim(); if (!v) { $('#nm').focus(); return false; } p.name = v; }],
    () => ['Pourquoi l\'anglais ?', `<p class="mute">Plusieurs réponses possibles.</p>${chips(GOALS, d.goals)}`, () => { }, d.goals],
    () => ['Qu\'est-ce qui t\'intéresse ?', `<p class="mute">Ces thèmes viendront plus souvent. Tu verras quand même de tout : c'est ce qui permet de suivre n'importe quelle conversation.</p>${chips(groups.map(g => g[0]), d.themes)}`, () => { }, d.themes],
    () => ['Aujourd\'hui, tu dirais que…', `<div class="stack">${SELF.map(([, t, s], i) => `<button class="choice" data-self="${i}" aria-pressed="${d.self === i}"><b>${t}</b><span class="mute">${s}</span></button>`).join('')}</div>`, () => d.self === undefined ? (toast('Choisis ce qui te ressemble le plus'), false) : undefined],
    () => ['Combien de temps par jour ?', `<div class="stack">${MIN.map(([m, t]) => `<button class="choice" data-m="${m}" aria-pressed="${d.minutes === m}"><b>${m} minutes</b><span class="mute">${t}</span></button>`).join('')}</div><p class="mute">Mieux vaut 10 minutes tous les jours que deux heures le dimanche. Modifiable à tout moment.</p>`, () => { }],
  ];
  const show = () => {
    if (n < 0) { if (extra) return boot(); n = 0; return welcome(); } const [t, body, next, sel] = steps[n]();
    app().innerHTML = `<div class="play wrap"><div class="top"><button class="btn txt" data-prev style="min-height:44px">‹ Retour</button><div class="prog"><i style="width:${(n + 1) / steps.length * 100}%"></i></div></div><div class="body in"><h1>${t}</h1>${body}</div></div><div class="foot"><div class="wrap"><button class="btn full" data-next>Continuer</button></div></div>`; scrollTo(0, 0); $('#nm')?.focus();
    const nx = () => { if (next() === false) return; if (++n >= steps.length) finish(); else show(); }; $('#nm') && ($('#nm').onkeydown = ev => { if (ev.key === 'Enter') nx(); });
    app().onclick = ev => { const b = ev.target.closest('button'); if (!b) return; M.unlock(); const q = b.dataset; if ('prev' in q) { n--; show(); } else if ('next' in q) nx(); else if ('c' in q) { const i = sel.indexOf(q.c); i < 0 ? sel.push(q.c) : sel.splice(i, 1); b.setAttribute('aria-pressed', i < 0); } else if ('self' in q || 'm' in q) { if ('self' in q) d.self = +q.self; else d.minutes = +q.m; $$('.choice').forEach(x => x.setAttribute('aria-pressed', x === b)); } };
  };
  const welcome = () => { app().innerHTML = `<div class="field" style="min-height:100dvh;display:grid"><div class="wrap" style="display:grid;align-content:space-between;gap:30px;width:100%"><p style="font-size:22px;font-weight:700">Aisance</p><div class="stack lg"><h1 style="font-size:clamp(42px,13vw,64px)">Parler de tout, en anglais.</h1><div class="route" style="margin:0"><div class="stop"><i></i><b>On mesure ton vrai niveau</b></div><div class="stop"><i></i><b>Chaque jour, une séance faite pour toi</b></div><div class="stop"><i></i><b>L'app vérifie et s'ajuste chaque semaine</b></div></div></div><div class="stack"><button class="btn white full" data-begin>Commencer</button><button class="btn txt" style="color:#fff" data-restore>J'ai déjà une sauvegarde</button></div></div></div>`; app().onclick = ev => { if (ev.target.closest('[data-begin]')) { M.unlock(); n = 0; show(); } if (ev.target.closest('[data-restore]')) restore(); }; };
  const restore = () => { app().innerHTML = `<div class="play wrap"><div class="body"><h1>Restaurer ma progression</h1><textarea class="inp" id="imp" aria-label="Sauvegarde" placeholder="Colle ici ta sauvegarde"></textarea><button class="btn full" data-ok>Restaurer</button><button class="btn txt" data-no>Retour</button></div></div>`; app().onclick = async ev => { if (ev.target.closest('[data-no]')) welcome(); if (ev.target.closest('[data-ok]')) try { await importText($('#imp').value); E.addCustom(IX, P().custom); boot(); } catch (x) { toast(x instanceof SyntaxError ? 'Ce texte n\'est pas une sauvegarde complète.' : x.message); } }; };
  const finish = async () => {
    app().onclick = null; $$('.foot').forEach(f => f.remove()); p.goals = d.goals; p.themes = [...new Set(groups.filter(g => d.themes.includes(g[0])).flatMap(g => g[1]))].filter(t => IX.themeById.has(t)); if (d.goals.some(g => /travail/.test(g))) p.themes = [...new Set([...p.themes, 'reunions', 'conversation'])]; p.minutes = d.minutes; p.guess = SELF[d.self][0] ?? 0.3; store.P = p; E.addCustom(IX, []);
    if (SELF[d.self][0] === null) { p.placed = true; p.lastCheck = Date.now(); p.history.push({ t: Date.now(), kind: 'placement', lv: { ...p.lv }, kept: null, known: 0, pace: 1 }); await save(true); home(); toast('On commence par les bases. L\'app accélérera si c\'est trop facile.'); }
    else { await save(true); F.placement(); }
  };
  extra ? show() : welcome();
}
/** Arrivée depuis l'app installée, par « Ouvrir Parler » : pas de questions, on parle au niveau reçu. */
async function guest(lv) {
  app().innerHTML = '<div class="boot"><strong>Aisance</strong><p>Je prépare la conversation…</p></div>'; await F.sampleReady(); await new Promise(r => setTimeout(r, 1500)); if (store.P) return;
  const p = E.newProfile('Moi'); Object.assign(p, { lv, placed: true, guest: true, lastCheck: Date.now() }); p.history.push({ t: Date.now(), kind: 'placement', lv: { ...lv }, kept: null, known: 0, pace: 1 }); store.P = p; await save(true); boot();
}
export function boot() { const lv = E.levelsFromHash(location.hash); if (!store.P) return lv && window.claude?.use ? guest(lv) : onboard(); E.addCustom(IX, store.P.custom); if (!store.P.placed) return app().onclick = null, F.placement(); home(); if (Talk.resume()) return; if (/^#parler/.test(location.hash)) { if (lv && store.P.guest) store.P.lv = lv; try { history.replaceState(null, '', location.pathname); } catch { } start(Talk.menu); } }
