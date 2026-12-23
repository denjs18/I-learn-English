// Enchaînements plein écran : placement, séance, modules, bilan, conversation avec Claude.
import { $, $$, e, ic, md, toast, modal, copy, plural } from './ui.js';
import * as M from './media.js'; import * as E from './engine.js'; import * as X from './exercises.js'; import { store, save } from './store.js'; import * as Talk from './talk.js'; import * as Prep from './prep.js'; import * as Listen from './listen.js';
let IX, home; export const setup = (ix, h) => { IX = ix; home = h; Talk.setup(ix, h); Prep.setup(ix, h); Listen.setup(ix, h); };
const now = () => Date.now();
class Quit extends Error { }
/** Cadre d'exercice : barre de progression, sortie, minuteur. */
function stage(title) {
  onkeydown = null; $('#app').innerHTML = `<div class="play wrap"><div class="top"><button class="x" aria-label="Quitter">${ic('x')}</button><div class="prog" role="progressbar" aria-label="${e(title)}"><i style="width:0"></i></div></div><div class="body in" id="box"></div></div>`; scrollTo(0, 0);
  let quit; const gone = new Promise((_, no) => quit = no); gone.catch(() => { });
  const s = { box: $('#box'), left: false, a: 0, b: 1, prog: x => { const i = $('.prog i'); if (i) i.style.width = Math.min(100, (s.a + (s.b - s.a) * Math.min(1, x)) * 100) + '%'; },
    /** joue une étape ; quitter interrompt tout de suite */
    run: f => { if (s.left) throw new Quit(); const old = s.box, b = old.cloneNode(false); old.replaceWith(b); s.box = b; b.classList.remove('in'); void b.offsetWidth; b.classList.add('in'); scrollTo(0, 0); return Promise.race([f(b), gone]); } };
  $('.x').onclick = async () => { const v = await modal('<h2>Quitter maintenant ?</h2><p>Tout ce que tu as déjà fait est enregistré.</p>', ['Continuer la séance', 'Quitter']); if (v === 1) { s.left = true; M.stop(); $('.foot')?.remove(); quit(new Quit()); } };
  return s;
}
const minutesOf = t0 => Math.min(90, (now() - t0) / 6e4);
export function logTime(P, t0, strand) { const m = minutesOf(t0), d = E.dayKey(); P.days[d] = +((P.days[d] || 0) + m).toFixed(2); if (strand) P.strand[strand] = +(P.strand[strand] * 0.985 + m).toFixed(2); }
async function guard(f, back = home) { try { return await f(); } catch (x) { if (!(x instanceof Quit)) { console.error(x); toast('Un souci est survenu. Ta progression est enregistrée.'); } await save(true); back(); } }
const intro = (box, html, label) => { box.innerHTML = html; return X.foot('', { label }); };

// ---------- Test de placement ----------
export const placement = () => guard(async () => {
  const P = store.P, s = stage('Test de niveau'); X.setup(IX, P); if (!P.placed) for (const k in P.lv) P.lv[k] = P.guess ?? 0.3;
  await s.run(b => intro(b, `<h1>On cherche ton vrai niveau</h1><p>24 questions, environ 5 minutes. Elles deviennent plus faciles ou plus difficiles selon tes réponses : c'est normal d'en rater la moitié.</p><div class="note">Ne devine pas au hasard : « Je ne sais pas » donne un résultat plus juste.</div><p class="mute">Il y a de l'écoute : monte le son ou mets tes écouteurs.</p>`, 'Je commence'));
  const A = new E.Adaptive(IX, { plan: E.PLACEMENT, mean: P.guess ?? 2, sd: 1.5 }); await adaptiveRun(s, A);
  const m = A.result(); E.applyCheck(P, m, null, now(), 'placement'); P.placed = true; P.lastCheck = now(); await save(true); levelResult(P, true);
});
async function adaptiveRun(s, A, from = 0, to = 1) {
  while (!A.done) {
    s.prog(from + (to - from) * A.i / A.plan.length); const it = A.next();
    const r = await s.run(b => it.kind === 'gq' ? X.grammarQ(b, it.item, true) : it.kind === 'cloze' ? X.EX.cloze(b, it.w, true) : X.EX[it.kind](b, it.w, true)); A.answer(it, r.ok);
  }
  M.stop();
}
export const levelBars = lv => Object.entries(E.SKILLS).map(([k, t]) => `<div class="lvl"><div class="row sp"><b>${t}</b><b>${E.levelName(lv[k])}</b></div><div class="bar" role="img" aria-label="${t} : ${E.levelName(lv[k])}"><i style="width:${Math.max(3, lv[k] / 6 * 100)}%"></i></div></div>`).join('') + `<div class="scale" aria-hidden="true">${E.LV.map(l => `<span>${l}</span>`).join('')}</div>`;
const CAN = ['Tu poses les fondations : te présenter, comprendre des phrases simples.', 'Tu te débrouilles dans les situations simples et prévisibles. Le vocabulaire est ton principal levier.', 'Tu tiens une conversation sur des sujets connus. Le défi : rester à l\'aise quand le sujet change.', 'Tu échanges avec aisance sur beaucoup de sujets. Place aux nuances, aux expressions et à la vitesse.', 'Tu t\'exprimes avec souplesse. On travaille la précision, le registre et le naturel.', 'Tu es proche d\'un locuteur natif. On entretient et on affine.'];
function levelResult(P) {
  const o = E.overall(P.lv), i = Math.min(5, Math.floor(o)); const low = Object.entries(P.lv).sort((a, b) => a[1] - b[1])[0][0];
  $('#app').innerHTML = `<div class="field"><div class="wrap stack"><p>Ton niveau actuel</p><p class="fig" style="font-size:84px">${E.LV[i]}</p><p>${CAN[i]}</p></div></div><main class="wrap"><section class="section stack">${levelBars(P.lv)}</section><section class="section stack"><h2>Ce que l'app va faire</h2><p>Tes séances partent de là, avec un effort en plus sur <b>${E.SKILLS[low].toLowerCase()}</b>, ton point le plus bas. L'estimation s'affine à chaque séance, puis un bilan la vérifie environ une fois par semaine.</p></section></main>`; scrollTo(0, 0);
  X.foot('', { label: 'Voir ma première séance' }).then(home);
}

// ---------- Séance ----------
export const session = (opts = {}) => guard(async () => {
  const P = store.P, t0 = now(), s = stage('Séance'); X.setup(IX, P); const S = opts.plan || E.planSession(P, IX, now(), opts), T = { ok: 0, n: 0, fresh: 0, learnt: [], hard: [] };
  let q = []; const rev = S.reviews.map(r => ({ w: r.w, rv: true })), nw = S.words.map(w => ({ w, first: true }));
  while (rev.length || nw.length) { q.push(...rev.splice(0, 5)); q.push(...nw.splice(0, 4)); }
  if (!q.length && !S.mods.length) { await s.run(b => intro(b, '<h1>Rien à revoir pour l\'instant</h1><p>Ta mémoire est à jour. Reviens demain, ou explore un thème dans « Parcours ».</p>', 'Retour')); return home(); }
  const total = q.length * 1.35 + S.mods.length * 8 || 1; let done = 0, mods = [...S.mods], half = Math.ceil(q.length * 0.6), cnt = 0;
  const tick = (k = 1) => { done += k; s.prog(done / total); };
  let tw = now(); const runMod = async () => { logTime(P, tw, 'study'); s.a = Math.min(0.9, done / total); s.b = Math.min(1, (done + 8) / total); await runModule(s, mods.shift()); s.a = 0; s.b = 1; tw = now(); tick(8); };
  while (q.length) {
    const it = q.shift(), w = it.w; let r;
    if (it.first) {
      r = await s.run(b => X.EX.pre(b, w)); if (r.known) { E.recordWord(P, w, 4, 'enfr', now(), { first: true }); P.cards[w.id] = E.knownCard(now(), Math.random()); }
      else { E.recordWord(P, w, r.grade, 'enfr', now(), { first: true }); if (!r.ok) { T.fresh++; T.learnt.push(w); q.splice(Math.min(3, q.length), 0, { w, drill: 'listen' }); q.splice(Math.min(8, q.length), 0, { w, drill: w.cz ? 'cloze' : 'fren', last: true }); } }
    } else if (it.drill) {
      r = await s.run(b => X.EX[it.drill](b, w)); if (it.last) { if (r.ok) E.recordWord(P, w, 3, it.drill, now()); else if (!it.again) q.splice(Math.min(5, q.length), 0, { w, drill: 'fren', last: true, again: true }); }
    } else {
      const k = it.k || E.pickExercise(P, w, P.cards[w.id], { speech: true }); r = await s.run(b => X.EX[k](b, w));
      if (it.rv) { if (!(r.skip)) { E.recordWord(P, w, r.grade, k, now(), { isReview: true }); T.n++; if (r.ok) T.ok++; } if (!r.ok) { if (!r.skip) T.hard.push(w); q.splice(Math.min(5, q.length), 0, { w, k: 'fren', redo: true }); } }
      else if (r.ok) E.recordWord(P, w, 3, k, now());
    }
    save(); tick(); if (++cnt === half && mods.length) await runMod();
  }
  while (mods.length) await runMod();
  const solid = Object.entries(P.cards).filter(([id, c]) => c.s > 6 && IX.byId.has(id)).map(([id]) => IX.byId.get(id));
  if (!opts.plan || opts.daily) for (const x of E.dueFixes(P, now()).slice(0, 3)) { const r = await s.run(b => X.fixQ(b, x)); E.gradeFix(x, r.ok, now()); save(); }
  if (!opts.quick && S.minutes >= 15 && solid.length >= 20) { logTime(P, tw, 'study'); tw = now(); await sprint(s, P, solid); logTime(P, tw, 'fluency'); tw = now(); }
  logTime(P, tw, 'study'); P.sessions++; P.sinceCheck++; E.adaptPace(P); await save(true); s.prog(1);
  const mins = Math.max(1, Math.round(minutesOf(t0))), due = !opts.back && E.checkDue(P, now());
  await s.run(b => { b.innerHTML = `<h1>${T.n && T.ok / T.n > 0.9 ? 'Très solide aujourd\'hui' : 'Séance terminée'}</h1><div class="figs"><div><span class="fig">${mins}</span><small>${mins > 1 ? 'minutes' : 'minute'}</small></div><div><span class="fig">${T.n ? Math.round(T.ok / T.n * 100) + ' %' : '–'}</span><small>de souvenirs retrouvés</small></div><div><span class="fig">${T.fresh}</span><small>${T.fresh > 1 ? 'mots appris' : 'mot appris'}</small></div></div>${T.learnt.length ? `<div class="stack"><h2>Tes nouveaux mots</h2><ul>${T.learnt.map(w => `<li class="item" data-w="${e(w.id)}"><button class="round soft" aria-label="Écouter ${e(w.en)}" data-say="${e(w.id)}">${ic('play')}</button><span class="grow"><b lang="en">${e(w.en)}</b><br><span class="mute">${e(w.fr)}</span></span></li>`).join('')}</ul></div>` : ''}${T.hard.length ? `<div class="note"><b>À surveiller :</b> ${T.hard.slice(0, 6).map(w => e(w.en)).join(', ')}. Ils reviendront vite, c'est prévu.</div>` : ''}<p class="mute">${E.dueCards(P, IX, now() + E.DAY).length ? `Demain, ${plural(E.dueCards(P, IX, now() + E.DAY).length, 'mot')} à revoir juste avant l'oubli.` : 'Rien à revoir demain : tu pourras découvrir de nouveaux mots.'}</p>`; $$('[data-say]', b).forEach(x => x.onclick = () => M.sayWord(IX.byId.get(x.dataset.say))); return X.foot('', { label: due ? 'Faire mon bilan' : 'Terminer', extra: due ? '<button class="btn txt" data-v="later">Plus tard</button>' : '' }).then(v => { if (due && v === 'go') setTimeout(check); else (opts.back || home)(); }); });
}, opts.back);
/** 45 secondes de vitesse sur des mots déjà solides : la fluidité se travaille sur du connu. */
async function sprint(s, P, solid) {
  const go = await s.run(b => { b.innerHTML = '<h1>Sprint de 45 secondes</h1><p>Uniquement des mots que tu connais déjà. Le but est de les reconnaître sans réfléchir, comme dans une vraie conversation.</p>'; return X.foot('', { label: 'C\'est parti', extra: '<button class="btn txt" data-v="no">Passer</button>' }); }); if (go !== 'go') return;
  let n = 0, ok = 0; const end = now() + 45e3;
  await s.run(b => new Promise(res => {
    const next = () => {
      if (now() >= end) return fin(); const w = solid[Math.floor(Math.random() * solid.length)], d = E.distractors(w, IX, 1)[0], L = E.shuffle([w, d]);
      b.innerHTML = `<p class="ask"><span id="clk">${Math.ceil((end - now()) / 1000)}</span> s · ${plural(ok, 'mot')}</p><p class="word" lang="en">${e(w.en)}</p><div class="opts">${L.map((x, i) => `<button class="opt" data-i="${i}">${e(x.fr)}</button>`).join('')}</div>`;
      b.onclick = ev => { const x = ev.target.closest('[data-i]'); if (!x) return; b.onclick = null; n++; const good = L[+x.dataset.i] === w; if (good) ok++; x.classList.add(good ? 'ok' : 'no'); setTimeout(next, good ? 120 : 700); };
    };
    const iv = setInterval(() => { if (!b.isConnected) return clearInterval(iv); const c = $('#clk', b), l = Math.ceil((end - now()) / 1000); if (c) c.textContent = Math.max(0, l); if (l <= 0) fin(); }, 250); let over = false;
    const fin = () => { if (over) return; over = true; clearInterval(iv); b.onclick = null; const rec = Math.max(P.sprint || 0, ok), nu = ok > (P.sprint || 0); P.sprint = rec; b.innerHTML = `<h1>${plural(ok, 'mot')} en 45 secondes</h1><p>${n - ok ? plural(n - ok, 'erreur') + '. ' : 'Aucune erreur. '}${nu ? 'C\'est ton meilleur score.' : `Ton meilleur score : ${rec}.`}</p>`; X.foot('').then(res); }; next();
  }));
}
export const strandOf = { dialogue: 'input', text: 'input', grammar: 'study', topic: 'output', sound: 'output' };
const markDone = (P, id, score) => { const d = P.done[id] || { n: 0, best: 0 }; P.done[id] = { n: d.n + 1, best: Math.max(d.best, score), last: now() }; };
async function runModule(s, m) { const P = store.P, t = now(); await ({ grammar, dialogue, text, topic, sound }[m.k])(s, m.x, P); logTime(P, t, strandOf[m.k]); save(); }
export const module = (k, id, back) => guard(async () => { X.setup(IX, store.P); const x = { grammar: IX.grammar, dialogue: IX.dialogues, text: IX.texts, topic: IX.topics, sound: IX.sounds }[k].find(z => z.id === id), s = stage(x.title); await runModule(s, { k, x }); await save(true); (back || home)(); }, back || home);

const notesHtml = L => L.notes.map(n => `<div class="note">${md(n)}</div>`).join('');
async function grammar(s, L, P) {
  const seen = P.gram[L.id]; let ok = 0, n = 0;
  if (!seen) await s.run(b => intro(b, `<p class="ask">Grammaire · ${E.LV[L.lv]}</p><h1>${e(L.title)}</h1>${notesHtml(L)}`, 'Je m\'entraîne'));
  else await s.run(b => intro(b, `<p class="ask">On vérifie que c'est resté</p><h1>${e(L.title)}</h1><p>Essaie d'abord sans relire la règle. Elle te sera rappelée si besoin.</p>`, 'C\'est parti'));
  const wrong = [], one = async (it, again) => {
    const r = await s.run(b => it.k === 'q' ? X.grammarQ(b, it) : it.k === 'o' ? X.buildSentence(b, it.fr, it.en, () => M.sayText(it.v, it.en)) : X.grammarF(b, it)); if (it.k === 'f') M.sayText(it.v, it.a[0]);
    if (!again) { E.recordGrammar(P, L, r.ok, now()); n++; if (r.ok) ok++; else wrong.push(it); } s.prog(Math.min(1, n / L.items.length)); return r.ok;
  };
  for (const it of [...E.shuffle(L.items.filter(i => i.k === 'q')), ...L.items.filter(i => i.k !== 'q')]) await one(it);
  if (wrong.length) { await s.run(b => intro(b, `<p class="ask">Relis la règle, puis on reprend tes erreurs</p><h2>${e(L.title)}</h2>${notesHtml(L)}`, 'Je corrige')); for (const it of wrong) await one(it, true); }
  E.closeGrammar(P, L, ok / n, now()); P.focus.g = P.focus.g.filter(g => g !== L.id || ok / n < 0.8); markDone(P, L.id, ok / n);
  await s.run(b => intro(b, `<h1>${ok} sur ${n}</h1><p>${ok / n >= 0.8 ? 'C\'est acquis pour l\'instant. L\'app te reposera la question dans quelques jours pour en être sûre.' : 'Pas encore automatique. Cette leçon reviendra très vite dans tes séances.'}</p>`, 'Continuer'));
}
async function playAll(items, on, alive) { for (let i = 0; i < items.length; i++) { if (!alive()) return; on(i); if (!await M.sayText(...items[i])) return; await new Promise(r => setTimeout(r, 260)); } on(-1); }
async function listenFirst(s, x, items, kind) {
  await s.run(b => {
    b.innerHTML = `<p class="ask">${kind} · ${E.LV[x.lv]}</p><h1>${e(x.title)}</h1><p>Écoute une première fois sans lire. Cherche l'idée générale, pas chaque mot.</p><div class="row" style="justify-content:center;padding:22px 0;gap:18px"><button class="round big" data-p aria-label="Écouter">${ic('play')}</button><button class="round soft" data-l aria-label="Écouter lentement">${ic('slow')}</button></div><p class="mute" id="pos" style="text-align:center" role="status"></p>`;
    let run = 0; const go = sp => { const my = ++run; playAll(items.map(i => [...i, sp]), i => { const p = $('#pos', b); if (p) p.textContent = i < 0 ? 'Terminé. Tu peux réécouter.' : `${i + 1} / ${items.length}`; }, () => my === run && b.isConnected); };
    $('[data-p]', b).onclick = () => go(1); $('[data-l]', b).onclick = () => go(0.78); go(1); return X.foot('', { label: 'Répondre aux questions' }).then(() => { run++; });
  });
}
async function questions(s, x, P) { let ok = 0; for (const q of E.shuffle(x.q)) { const r = await s.run(b => X.comprehension(b, q)); if (r) ok++; if (!P.done[x.id]) P.lv.listen = E.nudge(P.lv.listen, x.lv + 0.5, r, 0.33, 0.04); } return ok / x.q.length; }
async function dialogue(s, D, P) {
  await listenFirst(s, D, D.lines.map(([w, en]) => [D.voices[w], en]), 'Dialogue'); s.prog(0.25); const sc = await questions(s, D, P); s.prog(0.45);
  const v = await s.run(b => {
    b.innerHTML = `<p class="ask">Lis et réécoute</p><div class="row sp"><h2>${e(D.title)}</h2><button class="btn ghost sm" data-tr aria-pressed="false">Traduction</button></div><div class="stack">${D.lines.map(([w, en, fr], i) => `<button class="bubble ${w === 'A' ? 'me' : ''}" data-i="${i}"><span lang="en">${e(en)}</span><span class="small mute" hidden>${e(fr)}</span></button>`).join('')}</div>`;
    b.onclick = ev => { const l = ev.target.closest('[data-i]'); if (l) { const x = D.lines[+l.dataset.i]; $('.small', l).hidden = false; M.sayText(D.voices[x[0]], x[1]); } const t = ev.target.closest('[data-tr]'); if (t) { const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on); $$('.bubble .small', b).forEach(x => x.hidden = !on); } };
    return X.foot('', { label: 'Jouer mon rôle', extra: '<button class="btn txt" data-v="skip">Passer le jeu de rôle</button>' });
  });
  if (v === 'go') { const mine = D.lines.filter(l => l[0] === 'A').length; let k = 0, good = 0;
    for (const [w, en, fr] of D.lines) {
      if (w === 'B') { await s.run(async b => { b.innerHTML = `<p class="ask">On te dit</p><div class="bubble"><span class="phrase" lang="en">${e(en)}</span><span class="small mute">${e(fr)}</span></div>`; const f = X.foot('', { label: 'Je réponds' }); M.sayText(D.voices.B, en); return f; }); continue; }
      const r = await s.run(b => X.speakTask(b, { fr, en, showEn: k < 1 && P.lv.speak < 2, play: sp => M.sayText(D.voices.A, en, sp), ask: 'À toi : dis-le en anglais' })); if (r.ok) good++; k++; s.prog(0.5 + 0.5 * k / mine);
    }
    P.lv.speak = E.nudge(P.lv.speak, D.lv + 0.5, good / mine > 0.6, 0.1, 0.03);
  }
  markDone(P, D.id, sc);
}
async function text(s, T, P) {
  await listenFirst(s, T, T.s.map(x => [T.voice, x]), 'Écoute'); s.prog(0.4); const sc = await questions(s, T, P); s.prog(0.75);
  await s.run(b => { b.innerHTML = `<p class="ask">Touche une phrase pour la réécouter</p><h2>${e(T.title)}</h2><p class="phrase" style="font-weight:500;font-size:20px" lang="en">${T.s.map((x, i) => `<span data-i="${i}" role="button" tabindex="0">${e(x)}</span>`).join(' ')}</p>`; b.onclick = ev => { const x = ev.target.closest('[data-i]'); if (x) { $$('[data-i]', b).forEach(y => y.style.background = ''); x.style.background = 'var(--soft)'; M.sayText(T.voice, T.s[+x.dataset.i]); } }; return X.foot('', { label: 'Terminer' }); }); markDone(P, T.id, sc);
}
async function sound(s, S, P) {
  await s.run(b => intro(b, `<p class="ask">Prononciation</p><h1>${e(S.title)}</h1>${notesHtml(S)}`, 'J\'écoute')); let ok = 0; const L = E.shuffle(S.pairs).slice(0, 6), n = L.length + S.s.length;
  for (const [i, p] of L.entries()) { if (await s.run(b => X.pairQ(b, p))) ok++; s.prog((i + 1) / n); }
  for (const [i, [v, t]] of S.s.entries()) { await s.run(b => X.speakTask(b, { fr: '', en: t, play: sp => M.sayText(v, t, sp), ask: 'Écoute, puis répète' })); s.prog((L.length + i + 1) / n); } markDone(P, S.id, L.length ? ok / L.length : 1);
}
async function topic(s, T, P) {
  await s.run(b => { b.innerHTML = `<p class="ask">Conversation · ${E.LV[T.lv]}</p><h1>${e(T.title)}</h1><p>Tu vas répondre à voix haute à ${T.q.length} questions, une minute chacune. Hésiter est permis, s'arrêter non : si un mot manque, contourne-le.</p><div class="call"><h3>Phrases pour t'aider</h3>${T.p.map(([en, fr]) => `<p><b lang="en">${e(en)}</b><br><span class="small mute">${e(fr)}</span></p>`).join('')}</div>`; return X.foot('', { label: 'Je me lance' }); });
  for (const [i, q] of T.q.entries()) {
    await s.run(b => new Promise(async res => {
      b.innerHTML = `<p class="ask">Question ${i + 1} sur ${T.q.length}</p><p class="phrase" lang="en">${e(q)}</p><div class="row" style="justify-content:center;gap:18px;padding-block:10px"><button class="round soft" data-h aria-label="Écouter la question">${ic('play')}</button><button class="round big" data-m aria-label="S'enregistrer">${ic('mic')}</button></div><p id="live" class="mute" style="text-align:center" role="status">Touche le micro et parle pendant une minute.</p><div class="note small">${T.p.map(p => `<span lang="en">${e(p[0])}</span>`).join('<br>')}</div>`;
      $('[data-h]', b).onclick = () => M.sayText('bf_emma', q); M.sayText('bf_emma', q); const f = X.foot('', { label: i < T.q.length - 1 ? 'Question suivante' : 'Terminer' }); let R = null, iv; f.then(async () => { clearInterval(iv); await R?.stop(); res(); });
      const mic = $('[data-m]', b); mic.onclick = async () => { const live = $('#live', b); if (R) { clearInterval(iv); const u = await R.stop(); R = null; mic.classList.remove('on', 'pulse'); live.innerHTML = '<button class="btn ghost sm" data-me>Me réécouter</button>'; $('[data-me]', live).onclick = () => M.playUrl(u); return; } M.stop(); R = await M.recorder(); const t = now(); mic.classList.add('on', 'pulse'); iv = setInterval(() => { const x = Math.floor((now() - t) / 1000); live.textContent = `${x} s${x >= 60 ? ' : une minute, bravo !' : ''}`; }, 500); if (!R) R = { stop: async () => '' }; };
    })); s.prog((i + 1) / (T.q.length + 1));
  }
  const v = await s.run(b => { b.innerHTML = '<h1>Comment tu t\'es senti ?</h1><p>Ta réponse aide à choisir le prochain sujet.</p>'; return X.foot('', { label: 'Plutôt à l\'aise', extra: '<button class="btn ghost full" data-v="mid">J\'ai cherché mes mots</button><button class="btn ghost full" data-v="hard">C\'était trop dur</button>' }); });
  P.lv.speak = E.nudge(P.lv.speak, T.lv + 0.5, v === 'go', 0.1, v === 'mid' ? 0.01 : 0.04); markDone(P, T.id, v === 'go' ? 1 : v === 'mid' ? 0.6 : 0.3);
  const c = await s.run(b => { b.innerHTML = '<h1>Envie de vraie conversation ?</h1><p>Claude peut continuer sur ce sujet avec toi, à ton niveau, et corriger tes phrases au fil de l\'échange.</p>'; return X.foot('', { label: 'Continuer avec Claude', extra: '<button class="btn txt" data-v="no">Pas maintenant</button>' }); }); if (c === 'go') { await save(true); const scene = Talk.topicScene(T); setTimeout(() => Talk.start(scene)); throw new Quit(); }
}

// ---------- Bilan ----------
export const check = () => guard(async () => {
  const P = store.P, s = stage('Bilan'), t0 = now(); X.setup(IX, P);
  await s.run(b => intro(b, `<h1>Ton bilan</h1><p>Environ 6 minutes. D'abord des mots que tu as appris ici, puis des questions nouvelles pour vérifier que l'app te donne le bon niveau.</p><p class="mute">Si ton niveau a bougé, tes séances seront ajustées automatiquement.</p>`, 'Commencer'));
  const learnt = E.shuffle(Object.entries(P.cards).filter(([id, c]) => IX.byId.has(id) && c.n > 1 && !c.k && now() - c.l > E.DAY)).slice(0, 8); let kept = 0;
  for (const [i, [id]] of learnt.entries()) { const w = IX.byId.get(id), k = P.cards[id].s > 8 && w.cz ? 'cloze' : 'fren', r = await s.run(b => X.EX[k](b, w)); E.recordWord(P, w, r.grade, k, now(), { isReview: true }); if (r.ok) kept++; s.prog(i / 25); }
  const A = new E.Adaptive(IX, { plan: E.CHECK, mean: P.lv, sd: 0.8, exclude: w => !!P.cards[w.id] }); await adaptiveRun(s, A, learnt.length / 25, 1);
  const r = E.applyCheck(P, A.result(), learnt.length >= 4 ? kept / learnt.length : null, now()); logTime(P, t0); await save(true); checkResult(P, r);
});
const pct = x => Math.round(x * 100) + ' %';
const step = (l, r) => { const a = E.levelName(r.before[l.k]), b = E.levelName(r.after[l.k]); return a !== b ? `${a} → ${b}` : l.t === 'ok' ? a : `${a}, ${l.t === 'up' ? 'en hausse' : 'en baisse'}`; };
function checkResult(P, r) {
  const T = { up: ['Plus haut que prévu', 'le contenu devient plus exigeant'], down: ['Un peu trop dur', 'on consolide avant de monter'], ok: ['Bien calé', 'rien à changer'] }, i = E.insights(P, IX), any = r.lines.some(l => l.t !== 'ok');
  $('#app').innerHTML = `<div class="field"><div class="wrap stack"><p>Résultat du bilan</p><h1>${any ? 'On ajuste tes séances' : 'L\'app est bien réglée pour toi'}</h1><p>Niveau global : <b>${E.levelName(E.overall(r.after))}</b>${r.kept !== null ? ` · ${pct(r.kept)} des mots appris sont restés` : ''}</p></div></div><main class="wrap"><section class="section stack">${r.lines.map(l => `<div class="row sp"><div><b>${E.SKILLS[l.k]}</b><br><span class="small mute">${T[l.t][0]} : ${T[l.t][1]}.</span></div><span class="delta ${l.t}">${step(l, r)}</span></div>`).join('')}</section><section class="section stack">${levelBars(P.lv)}</section>${r.kept !== null ? `<section class="section stack"><h2>Rythme</h2><p>${r.kept < 0.8 ? 'Tu oublies un peu trop : il y aura moins de mots nouveaux et plus de révisions.' : r.kept > 0.93 ? 'Tu retiens très bien : l\'app augmente le nombre de mots nouveaux.' : 'Ta mémoire suit bien. On garde ce rythme.'}</p></section>` : ''}${i.weakGrammar.length || i.weakThemes.length ? `<section class="section stack"><h2>À renforcer</h2><p>${[...i.weakGrammar, ...i.weakThemes].map(x => e(x.title)).join(', ')}</p></section>` : ''}</main>`; scrollTo(0, 0);
  X.foot('', { label: 'Compléter avec Claude', extra: '<button class="btn txt" data-v="home">Retour à l\'accueil</button>' }).then(v => v === 'go' ? coach() : home());
}

// ---------- Claude ----------
let sampler; /** Demandé dès l'ouverture : la réponse peut mettre du temps à venir, et n'existe que dans la version ouverte dans Claude. */
export const askSample = () => sampler ||= (async () => { try { return window.claude?.use ? await window.claude.use('sample') : null; } catch { return null; } })();
export const sampleReady = () => Promise.race([askSample(), new Promise(r => setTimeout(r, 12000, null))]);
export const coach = () => talk(E.claudeReport(store.P, IX, now()), 'Bilan avec Claude', true);
export async function talk(prompt, title, isCheck = false) {
  M.stop(); $('.foot')?.remove(); const P = store.P, back = () => { M.stop(); M.stopListening(); home(); };
  $('#app').innerHTML = `<div class="play wrap"><div class="top"><button class="x" aria-label="Fermer">${ic('x')}</button><h3 class="grow">${e(title)}</h3></div><div class="body" id="box"><p class="mute">Connexion…</p></div></div>`; scrollTo(0, 0); $('.x').onclick = back;
  const sample = await sampleReady(), box = $('#box'); if (!box) return;
  if (!sample) {
    const url = 'https://claude.ai/new?q=' + encodeURIComponent(prompt), short = url.length < 7000;
    box.innerHTML = `<h1>${isCheck ? 'Un vrai échange pour affiner ton niveau' : 'La conversation continue avec Claude'}</h1><p>${isCheck ? 'L\'app a préparé un message avec ton niveau et tes points fragiles. Claude te pose des questions, te corrige, puis te donne un code à coller ici.' : 'L\'app a préparé un message avec le sujet et ton niveau. Tu peux répondre en écrivant ou avec la dictée de ton téléphone.'}</p><div class="stack"><button class="btn full" data-copy>1. Copier le message</button><a class="btn ghost full" href="${e(short ? url : 'https://claude.ai/new')}" target="_blank" rel="noopener">2. Ouvrir Claude${short ? '' : ' et coller'}</a></div>${isCheck ? '<div class="call"><h3>3. Colle ici la réponse de Claude</h3><textarea id="code" class="inp" placeholder="AISANCE{…}" aria-label="Code donné par Claude"></textarea><button class="btn" data-apply>Ajuster mon app</button></div>' : ''}`;
    box.onclick = async ev => { if (ev.target.closest('[data-copy]')) toast(await copy(prompt) ? 'Message copié' : 'Copie refusée par le navigateur'); if (ev.target.closest('[data-apply]')) apply($('#code').value); }; return;
  }
  const msgs = [{ role: 'user', content: prompt }]; let ctl, busy = false;
  box.innerHTML = `<div class="stack" id="log" aria-live="polite"></div>`; box.style.paddingBottom = '190px';
  const f = document.createElement('div'); f.className = 'foot'; f.innerHTML = `<form class="wrap"><div class="row"><textarea id="msg" class="inp grow" rows="1" style="min-height:52px" lang="en" placeholder="Réponds en anglais…" aria-label="Ta réponse"></textarea>${M.canRecognise() ? `<button type="button" class="round soft" data-mic aria-label="Dicter">${ic('mic')}</button>` : ''}<button class="round" aria-label="Envoyer">${ic('go')}</button></div></form>`; $('#app').append(f);
  const log = $('#log'), ta = $('#msg', f), add = (t, me) => { const d = document.createElement('div'); d.className = 'bubble' + (me ? ' me' : ''); d.textContent = t; log.append(d); scrollTo(0, document.body.scrollHeight); return d; };
  const ask = async () => {
    busy = true; const d = add('…'); ctl = new AbortController();
    try { const r = await sample(msgs, { onText: ({ text }) => { d.textContent = plain(text); }, signal: ctl.signal }); d.textContent = plain(r.text); msgs.push({ role: 'assistant', content: r.text }); if (r.text.includes('AISANCE{')) { const b = document.createElement('button'); b.className = 'btn hot'; b.textContent = 'Ajuster mon app avec ce bilan'; b.onclick = () => { b.disabled = true; apply(r.text); }; log.append(b); } scrollTo(0, document.body.scrollHeight); }
    catch (x) { d.textContent = x?.code === 'rate_limited' ? 'Claude est très demandé. Réessaie dans une minute.' : 'Claude n\'a pas pu répondre.'; const b = document.createElement('button'); b.className = 'btn ghost sm'; b.textContent = 'Réessayer'; b.onclick = () => { b.remove(); d.remove(); ask(); }; log.append(b); }
    busy = false;
  };
  $('form', f).onsubmit = ev => { ev.preventDefault(); const t = ta.value.trim(); if (!t || busy) return; ta.value = ''; add(t, true); msgs.push({ role: 'user', content: t }); ask(); };
  const mic = $('[data-mic]', f); if (mic) mic.onclick = async () => { if (mic.classList.contains('on')) return M.stopListening(); mic.classList.add('on', 'pulse'); const was = ta.value; const r = await M.listenOnce({ max: 40000, onPartial: t => ta.value = (was + ' ' + t).trim() }); mic.classList.remove('on', 'pulse'); if (r.heard) ta.value = (was + ' ' + r.heard[0]).trim(); else toast('Dictée indisponible ici : écris ta réponse.'); };
  $('.x').onclick = () => { ctl?.abort(); f.remove(); back(); }; ask();
}
/** Le code d'ajustement est pour l'app : inutile de le montrer. */
const plain = t => t.split('AISANCE{')[0].replace(/```\w*\s*$/, '').trimEnd() || '…';
async function apply(t) {
  try { const P = store.P, r = E.applyClaude(P, IX, t, now()); await save(true); const A = Object.entries(r.adj).map(([k, d]) => `${E.SKILLS[k]} ${d > 0 ? '+' : ''}${d.toFixed(1)}`);
    await modal(`<h2>App ajustée</h2><ul class="stack">${A.length ? `<li>Niveau : ${A.join(', ')}</li>` : '<li>Niveau confirmé</li>'}${r.g.length ? `<li>Leçons à revoir : ${r.g.map(g => e(IX.grammar.find(x => x.id === g).title)).join(', ')}</li>` : ''}${r.t.length ? `<li>Thèmes renforcés : ${r.t.map(x => e(IX.themeById.get(x).title)).join(', ')}</li>` : ''}${r.words ? `<li>${plural(r.words, 'mot ajouté', 'mots ajoutés')} à « Mes mots »</li>` : ''}</ul>${r.note ? `<div class="note">${e(r.note)}</div>` : ''}`, ['Super']); $('.foot')?.remove(); home();
  } catch (x) { toast(x.message); }
}
