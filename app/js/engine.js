// Moteur pédagogique : mémoire (FSRS-6), estimation du niveau (IRT), composition des séances, bilans.
// Fonctions pures, sans DOM : testables avec node.

export const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const DAY = 864e5;
export const SKILLS = { vocab: 'Vocabulaire', grammar: 'Grammaire', listen: 'Écoute', speak: 'Production' };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- Mémoire : FSRS-6, paramètres par défaut ----------
const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DECAY = -W[20], FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
export const recall = (days, s) => Math.pow(1 + FACTOR * Math.max(0, days) / s, DECAY);
export const interval = (s, target = 0.9) => clamp(Math.round(s / FACTOR * (Math.pow(target, 1 / DECAY) - 1)), 1, 3650);
const d0 = g => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

/** note : 1 raté, 2 difficile, 3 bien, 4 facile. Carte = {s,d,l:dernière,u:échéance,n:révisions,x:oublis} */
export function review(card, grade, now, target = 0.9) {
  if (!card || !card.s) {
    const s = W[grade - 1];
    return { s, d: d0(grade), l: now, u: now + (grade === 1 ? 0 : interval(s, target) * DAY), n: 1, x: grade === 1 ? 1 : 0 };
  }
  const t = Math.max(0, (now - card.l) / DAY), r = recall(t, card.s);
  let s;
  if (t < 1) {
    let inc = Math.exp(W[17] * (grade - 3 + W[18])) * Math.pow(card.s, -W[19]);
    if (grade >= 3) inc = Math.max(1, inc);
    s = card.s * inc;
  } else if (grade === 1) {
    s = Math.min(W[11] * Math.pow(card.d, -W[12]) * (Math.pow(card.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)), card.s / Math.exp(W[17] * W[18]));
  } else {
    s = card.s * (1 + Math.exp(W[8]) * (11 - card.d) * Math.pow(card.s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * (grade === 2 ? W[15] : 1) * (grade === 4 ? W[16] : 1));
  }
  s = clamp(s, 0.01, 3650);
  const dd = card.d - W[6] * (grade - 3) * (10 - card.d) / 9;
  const d = clamp(W[7] * d0(4) + (1 - W[7]) * dd, 1, 10);
  return { ...card, s, d, l: now, u: now + (grade === 1 ? 0 : interval(s, target) * DAY), n: card.n + 1, x: card.x + (grade === 1 ? 1 : 0) };
}
/** Mot que la personne dit (ou montre) déjà connaître : on le revérifiera une fois, plus tard. */
export const knownCard = (now, jitter = 0.5) => { const s = 18 + 14 * jitter; return { s, d: 4, l: now, u: now + Math.round(s) * DAY, n: 1, x: 0, k: 1 }; };
export const isMature = c => !!c && c.s >= 21;
export const strength = (c, now) => !c || !c.s ? 0 : recall((now - c.l) / DAY, c.s);

// ---------- Niveau : modèle de réponse à l'item ----------
// Le niveau est un nombre continu : 0 = début A1, 1 = début A2 … 6 = C2 acquis. L'item de niveau i a pour difficulté i + 0,5.
const GRID = Array.from({ length: 71 }, (_, i) => -0.5 + i * 0.1);
const SLOPE = 1.9;
export const pCorrect = (theta, b, guess = 0.25) => guess + (1 - guess) / (1 + Math.exp(-SLOPE * (theta - b)));
export function prior(mean = 2, sd = 1.4) {
  const p = GRID.map(t => Math.exp(-0.5 * ((t - mean) / sd) ** 2)); const z = p.reduce((a, b) => a + b); return p.map(x => x / z);
}
export function update(post, b, ok, guess = 0.25) {
  const p = post.map((w, i) => { const q = pCorrect(GRID[i], b, guess); return w * (ok ? q : 1 - q); });
  const z = p.reduce((a, c) => a + c) || 1; return p.map(x => x / z);
}
export function summary(post) {
  const m = post.reduce((a, p, i) => a + p * GRID[i], 0);
  return { m, sd: Math.sqrt(post.reduce((a, p, i) => a + p * (GRID[i] - m) ** 2, 0)) };
}
export const levelName = t => LV[clamp(Math.floor(t), 0, 5)];
export const levelPart = t => clamp(t - clamp(Math.floor(t), 0, 5), 0, 1);
/** Petit ajustement continu, sur du contenu jamais vu seulement (les révisions mesurent la mémoire, pas le niveau). */
export const nudge = (theta, b, ok, guess = 0.25, k = 0.05) => clamp(theta + k * ((ok ? 1 : 0) - pCorrect(theta, b, guess)) * 2, 0, 6);
export const overall = lv => (lv.vocab * 0.35 + lv.grammar * 0.25 + lv.listen * 0.2 + lv.speak * 0.2);

// ---------- Accès au contenu ----------
export function indexContent(C) {
  const words = [], byId = new Map(), themes = new Map();
  for (const t of C.themes) {
    themes.set(t.id, t);
    t.list = t.words.map(([sl, en, fr, lv, ex, exfr, a, b]) => {
      const w = { id: t.id + ':' + sl, en, fr, lv, ex, exfr, cz: a === undefined ? null : [a, b], th: t.id };
      words.push(w); byId.set(w.id, w); return w;
    });
  }
  return { ...C, all: words, byId, themeById: themes };
}
export function addCustom(ix, custom) {
  let t = ix.themeById.get('perso');
  if (!t) { t = { id: 'perso', title: 'Mes mots', domain: 'mes mots', list: [] }; ix.themeById.set('perso', t); ix.themes.push(t); }
  for (const w of t.list) ix.byId.delete(w.id);
  ix.all = ix.all.filter(w => w.th !== 'perso');
  t.list = custom.map(c => ({ ...c, th: 'perso', cz: findCloze(c.en, c.ex) }));
  for (const w of t.list) { ix.byId.set(w.id, w); ix.all.push(w); }
}
export function findCloze(en, ex) {
  const core = en.replace(/^to /i, '').replace(/\(.*?\)/g, '').trim(); const i = ex ? ex.toLowerCase().indexOf(core.toLowerCase()) : -1;
  return i < 0 ? null : [i, i + core.length];
}

// ---------- Profil ----------
export function newProfile(name) {
  return {
    v: 1, id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, created: Date.now(),
    goals: [], themes: [], minutes: 15, accent: 'mix', lv: { vocab: 0.3, grammar: 0.3, listen: 0.3, speak: 0.3 }, placed: false,
    cards: {}, custom: [], gram: {}, done: {}, strand: { input: 0, output: 0, study: 0, fluency: 0 }, theme: {}, ex: {},
    days: {}, recent: [], sessions: 0, sinceCheck: 0, lastCheck: 0, history: [], focus: { g: [], t: [] }, pace: 1, notes: [],
  };
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const decay = (o, k, ok, keep = 0.96) => { const s = o[k] || { n: 0, ok: 0 }; o[k] = { n: s.n * keep + 1, ok: s.ok * keep + (ok ? 1 : 0) }; };
export const rate = s => s && s.n ? s.ok / s.n : null;

/** Enregistre une réponse sur un mot. kind = type d'exercice, first = premier contact (mesure du niveau). */
export function recordWord(P, w, grade, kind, now, { first = false, isReview = false } = {}) {
  const ok = grade > 1;
  P.cards[w.id] = review(P.cards[w.id], grade, now);
  decay(P.theme, w.th, ok); decay(P.ex, kind, ok);
  if (isReview) { P.recent.push(ok ? 1 : 0); if (P.recent.length > 120) P.recent.shift(); }
  if (first) P.lv.vocab = nudge(P.lv.vocab, w.lv + 0.5, ok);
  if (!first && isReview) {
    const sk = { listen: 'listen', dictation: 'listen', type: 'speak', cloze: 'speak', say: 'speak', build: 'speak' }[kind];
    if (sk) P.lv[sk] = nudge(P.lv[sk], w.lv + 0.5, ok, kind === 'listen' ? 0.25 : 0.03, 0.02);
  }
}
export function recordGrammar(P, lesson, ok, now) {
  const g = P.gram[lesson.id] || { n: 0, ok: 0, last: 0, due: 0, step: 0 };
  g.n = g.n * 0.9 + 1; g.ok = g.ok * 0.9 + (ok ? 1 : 0); g.last = now; P.gram[lesson.id] = g;
  P.lv.grammar = nudge(P.lv.grammar, lesson.lv + 0.5, ok, 0.25, 0.03);
}
/** Fin d'une leçon de grammaire : on la reprogramme, de plus en plus loin si c'est réussi. */
export function closeGrammar(P, lesson, score, now) {
  const g = P.gram[lesson.id]; if (!g) return;
  g.step = score >= 0.8 ? Math.min((g.step || 0) + 1, 6) : Math.max(0, (g.step || 0) - 1);
  g.due = now + [1, 3, 8, 20, 45, 90, 180][g.step] * DAY;
}

// ---------- Choix du contenu ----------
export const dueCards = (P, ix, now) => Object.entries(P.cards).filter(([id, c]) => c.u <= now && ix.byId.has(id))
  .map(([id, c]) => ({ w: ix.byId.get(id), c, r: strength(c, now) })).sort((a, b) => a.r - b.r);

export function newWords(P, ix, count, now, { theme = null, rnd = Math.random } = {}) {
  const L = P.lv.vocab, pool = [];
  for (const w of ix.all) {
    if (P.cards[w.id] || (theme && w.th !== theme)) continue;
    const gap = w.lv + 0.5 - L;                                   // 0 = pile au niveau
    let s = theme ? -Math.abs(gap - 0.2) * 0.6 : -Math.abs(gap - 0.25) * 2.2;
    if (!theme && gap > 1.4) continue;
    if (P.themes.includes(w.th)) s += 1.1;
    if (P.focus.t.includes(w.th)) s += 1.3;
    if (w.th === 'perso') s += 4;
    if (w.th === 'conversation' || w.th === 'connecteurs') s += 0.5; // tenir une conversation : utile à tous
    if (!w.ex) s -= 0.6;
    if (!theme && gap < 1 && L > 0.8 && transparent(w)) s -= 0.8;     // les mots transparents passent après les autres
    pool.push([s + rnd() * 1.2, w]);
  }
  pool.sort((a, b) => b[0] - a[0]);
  const out = [], per = {};                                        // variété : 3 mots max par thème
  for (const [, w] of pool) { if (!theme && (per[w.th] = (per[w.th] || 0) + 1) > 3) continue; out.push(w); if (out.length >= count) break; }
  return out;
}
export function nextGrammar(P, ix, now) {
  const L = P.lv.grammar, due = ix.grammar.filter(g => P.gram[g.id] && P.gram[g.id].due <= now).sort((a, b) => P.gram[a.id].due - P.gram[b.id].due);
  const focus = ix.grammar.find(g => P.focus.g.includes(g.id) && (!P.gram[g.id] || P.gram[g.id].due <= now));
  if (focus) return focus; if (due.length) return due[0];
  const fresh = ix.grammar.filter(g => !P.gram[g.id]);
  return fresh.filter(g => g.lv + 0.5 >= L - 0.9 && g.lv + 0.5 <= L + 1).sort((a, b) => a.lv - b.lv)[0] || fresh.sort((a, b) => Math.abs(a.lv + 0.5 - L) - Math.abs(b.lv + 0.5 - L))[0] || null;
}
const nearest = (P, list, L) => {
  const seen = x => P.done[x.id]?.n || 0;
  return [...list].sort((a, b) => (seen(a) * 1.5 + Math.abs(a.lv + 0.4 - L) - (P.themes.includes(a.theme) ? 0.4 : 0)) - (seen(b) * 1.5 + Math.abs(b.lv + 0.4 - L) - (P.themes.includes(b.theme) ? 0.4 : 0)))[0];
};
export const nextInput = (P, ix) => nearest(P, [...ix.dialogues, ...ix.texts], P.lv.listen);
export const nextTopic = (P, ix) => nearest(P, ix.topics, P.lv.speak);
export const nextSound = (P, ix) => nearest(P, ix.sounds, P.lv.speak);

/** Rétention récente -> rythme. On vise 85–92 % : en dessous on ralentit, au-dessus on accélère. */
export function retention(P) { return P.recent.length < 20 ? null : P.recent.reduce((a, b) => a + b, 0) / P.recent.length; }
export function adaptPace(P) {
  const r = retention(P); if (r === null) return P.pace;
  P.pace = clamp(P.pace * (r < 0.75 ? 0.85 : r < 0.83 ? 0.94 : r > 0.94 ? 1.08 : r > 0.9 ? 1.03 : 1), 0.4, 1.8); return P.pace;
}
/** Exercice choisi selon la solidité du souvenir : reconnaître, puis compléter, puis produire. */
export function pickExercise(P, w, card, { rnd = Math.random, speech = false } = {}) {
  const s = card?.s || 0, multi = w.en.split(' ').length > 5, opts = [];
  if (s < 2.5) opts.push('enfr', 'listen', 'fren');
  else if (s < 9) { opts.push('listen', 'fren'); if (w.cz) opts.push('cloze', 'cloze'); }
  else { if (!multi) opts.push('type'); if (w.cz) opts.push('cloze'); if (w.ex && w.ex.split(' ').length <= 9) opts.push('build', 'dictation'); if (speech && w.ex) opts.push('say'); if (!opts.length) opts.push('fren', 'listen'); }
  const weight = k => { const r = rate(P.ex[k]); return 1 + (r === null ? 0.3 : (1 - r) * 1.5); }; // insiste là où ça coince
  let tot = opts.reduce((a, k) => a + weight(k), 0) * rnd();
  for (const k of opts) if ((tot -= weight(k)) <= 0) return k; return opts[0];
}
/** Compose la séance : révisions dues, mots nouveaux, puis le module qui manque le plus (4 brins de Nation). */
export function planSession(P, ix, now, { minutes = P.minutes, rnd = Math.random } = {}) {
  const due = dueCards(P, ix, now), cap = Math.round(minutes * 2.4);
  const reviews = due.slice(0, cap), backlog = due.length / Math.max(1, cap);
  let fresh = Math.round(minutes * 0.55 * P.pace * (backlog > 2 ? 0.2 : backlog > 1 ? 0.5 : 1));
  if (reviews.length < cap * 0.3) fresh = Math.round(fresh * 1.5);
  const words = newWords(P, ix, clamp(fresh, backlog > 2 ? 0 : 2, 24), now, { rnd });
  const mods = [], st = P.strand, tot = Object.values(st).reduce((a, b) => a + b, 0) || 1;
  const want = [['input', st.input / tot], ['study', st.study / tot - 0.02], ['output', st.output / tot]].sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const make = { input: () => { const x = nextInput(P, ix); return x && { k: x.lines ? 'dialogue' : 'text', x, strand: 'input' }; }, study: () => { const x = nextGrammar(P, ix, now); return x && { k: 'grammar', x, strand: 'study' }; }, output: () => { const a = nextTopic(P, ix), b = nextSound(P, ix); const x = (P.done[a?.id]?.n || 0) <= (P.done[b?.id]?.n || 0) && P.lv.speak >= 1 ? a : b; return x && { k: x === a ? 'topic' : 'sound', x, strand: 'output' }; } };
  const nb = minutes >= 35 ? 3 : minutes >= 20 ? 2 : minutes >= 10 ? 1 : 0;
  for (const k of want) { if (mods.length >= nb) break; const m = make[k](); if (m) mods.push(m); }
  return { reviews, words, mods, due: due.length, minutes };
}

// ---------- Bilan périodique ----------
export function checkDue(P, now) { return P.placed && P.sessions >= 4 && ((now - P.lastCheck >= 7 * DAY && P.sinceCheck >= 3) || P.sinceCheck >= 10); }
/** Compare le niveau mesuré à celui utilisé, ajuste et explique. m = {vocab:{m,sd}, grammar, listen, speak}, kept = part des mots appris retenus */
export function applyCheck(P, m, kept, now, kind = 'bilan') {
  const before = { ...P.lv }, lines = [];
  for (const k of Object.keys(m)) {
    if (!m[k]) continue;
    const trust = kind === 'placement' ? 1 : clamp(1 - m[k].sd * 0.9, 0.35, 0.8);
    P.lv[k] = clamp(before[k] * (1 - trust) + m[k].m * trust, 0, 6);
    const d = P.lv[k] - before[k];
    if (kind !== 'placement') lines.push({ k, d, t: d > 0.15 ? 'up' : d < -0.15 ? 'down' : 'ok' });
  }
  if (kept !== null && kind !== 'placement') P.pace = clamp(P.pace * (kept < 0.7 ? 0.8 : kept < 0.8 ? 0.92 : kept > 0.93 ? 1.15 : 1), 0.4, 1.8);
  P.lastCheck = now; P.sinceCheck = 0;
  P.history.push({ t: now, kind, lv: { ...P.lv }, kept, known: Object.keys(P.cards).length, pace: P.pace });
  return { before, after: { ...P.lv }, lines, kept };
}
/** Points forts / faibles, à partir d'au moins 6 réponses récentes. */
export function insights(P, ix) {
  const th = Object.entries(P.theme).filter(([k, s]) => s.n >= 6 && ix.themeById.has(k)).map(([k, s]) => ({ id: k, title: ix.themeById.get(k).title, r: s.ok / s.n })).sort((a, b) => a.r - b.r);
  const gr = Object.entries(P.gram).filter(([, s]) => s.n >= 3).map(([k, s]) => ({ id: k, title: ix.grammar.find(g => g.id === k)?.title, r: s.ok / s.n })).filter(x => x.title).sort((a, b) => a.r - b.r);
  const hard = Object.entries(P.cards).filter(([id, c]) => c.x >= 3 && c.s < 15 && ix.byId.has(id)).map(([id, c]) => ({ w: ix.byId.get(id), c })).sort((a, b) => b.c.x - a.c.x);
  return { weakThemes: th.filter(x => x.r < 0.78).slice(0, 4), strongThemes: th.filter(x => x.r >= 0.9).reverse().slice(0, 4), weakGrammar: gr.filter(x => x.r < 0.75).slice(0, 4), strongGrammar: gr.filter(x => x.r >= 0.9).reverse().slice(0, 4), hard };
}

// ---------- Correction ----------
export const norm = s => s.toLowerCase().replace(/[’‘`]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const EXPAND = [["won't", 'will not'], ["can't", 'can not'], ['cannot', 'can not'], ["n't", ' not'], ["'re", ' are'], ["'ll", ' will'], ["'ve", ' have'], ["i'm", 'i am'], ["let's", 'let us'], ["'d", ' would']];
const full = s => { let t = norm(s); for (const [a, b] of EXPAND) t = t.replaceAll(a, b); return t.replace(/\b(it|he|she|that|there|what|where|who|how)'s\b/g, '$1 is').replace(/\s+/g, ' ').trim(); };
export function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) { let p = d[0]; d[0] = j; for (let i = 1; i <= a.length; i++) { const t = d[i]; d[i] = Math.min(d[i] + 1, d[i - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[a.length];
}
/** 'ok' | 'near' (faute de frappe) | 'no' */
export function checkTyped(input, answers) {
  const strip = s => full(s.replace(/\(.*?\)/g, '')).replace(/^(to|the|a|an) /, ''); const g = strip(input); if (!g) return 'no';
  let best = 'no';
  for (const a of [].concat(answers)) {
    const t = strip(a); if (g === t) return 'ok';
    if (t.length >= 5 && lev(g, t) <= (t.length > 14 ? 2 : 1)) best = 'near';
  }
  return best;
}
/** Autre mot du corpus dont la traduction recoupe celle demandée : juste, mais ce n'est pas le mot travaillé. */
export function isSynonym(input, w, ix) {
  const g = norm(input).replace(/^to /, ''); if (!g) return false;
  const senses = fr => norm(fr.replace(/\(.*?\)/g, '')).split(/ *, */).concat(fr.replace(/\(.*?\)/g, '').split(',').map(norm)).filter(Boolean);
  const mine = new Set(senses(w.fr));
  return ix.all.some(o => o.id !== w.id && norm(o.en.replace(/\(.*?\)/g, '')).replace(/^to /, '') === g && senses(o.fr).some(s => mine.has(s)));
}
export function matchSpoken(heard, target) {
  const h = full(heard).split(' '), t = full(target).split(' '); let j = 0;
  const words = t.map(w => { for (let k = j; k < Math.min(h.length, j + 4); k++) if (h[k] === w || (w.length > 3 && lev(h[k], w) <= 1)) { j = k + 1; return { w, ok: true }; } return { w, ok: false }; });
  return { words, score: words.filter(x => x.ok).length / words.length };
}
export function distractors(w, ix, n, rnd = Math.random) {
  const mine = new Set(w.fr.split(',').map(s => norm(s.replace(/\(.*?\)/g, '')))), verb = w.en.startsWith('to '), phrase = w.en.split(' ').length > 3, out = [];
  const same = ix.themeById.get(w.th).list, near = ix.all;
  const ok = o => o.id !== w.id && o.en !== w.en && o.en.startsWith('to ') === verb && !o.fr.split(',').some(s => mine.has(norm(s.replace(/\(.*?\)/g, '')))) && !out.some(x => x.fr === o.fr || x.en === o.en);
  for (let i = 0; i < 400 && out.length < n; i++) { const src = i < 60 && same.length > 8 ? same : near; const o = src[Math.floor(rnd() * src.length)]; if (ok(o) && (i > 200 || (Math.abs(o.lv - w.lv) <= 1 && (o.en.split(' ').length > 3) === phrase))) out.push(o); }
  return out;
}
export const shuffle = (a, rnd = Math.random) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Mot transparent pour un francophone (patient, situation…) : il ne dit rien du niveau et s'apprend tout seul. */
export const transparent = w => w.tr ??= looksFrench(w); // calculé une seule fois par mot
function looksFrench(w) {
  const a = norm(w.en.replace(/\(.*?\)/g, '')).replace(/^to /, ''); if (a.length < 4) return false;
  const root = x => x.replace(/ement$|ment$|ly$|er$|e$/, '');
  return w.fr.replace(/\(.*?\)/g, '').split(',').slice(0, 1).some(f => { const b = norm(f).replace(/^(le|la|les|un|une|des|se|s'|l'|d') ?/, ''); return Math.min(lev(a, b), lev(root(a), root(b))) / Math.max(a.length, b.length) <= (a.length < 6 ? 0.25 : 0.34); });
}

// ---------- Test adaptatif (placement et bilan) ----------
/** Pose l'item le plus informatif : celui dont la difficulté est la plus proche du niveau estimé. */
export class Adaptive {
  constructor(ix, { plan, mean = 2, sd = 1.4, exclude = () => false, rnd = Math.random }) {
    this.ix = ix; this.rnd = rnd; this.exclude = exclude; this.used = new Set(); this.plan = plan; this.i = 0;
    this.post = Object.fromEntries(['vocab', 'grammar', 'listen', 'speak'].map(k => [k, prior(typeof mean === 'object' ? mean[k] : mean, sd)]));
    this.log = [];
  }
  get done() { return this.i >= this.plan.length; }
  next() {
    const skill = this.plan[this.i], { m } = summary(this.post[skill]), R = this.rnd;
    const best = list => list.map(x => [Math.abs(x.lv + 0.5 - m) + R() * 0.45, x]).sort((a, b) => a[0] - b[0])[0][1];
    if (skill === 'grammar') {
      const L = this.ix.grammar.flatMap(g => g.items.map((it, n) => ({ g, it, n, lv: g.lv, id: g.id + n }))).filter(x => x.it.k === 'q' && !this.used.has(x.id) && !this.used.has(x.g.id));
      const x = best(L.length ? L : this.ix.grammar.flatMap(g => g.items.filter(i => i.k === 'q').map((it, n) => ({ g, it, lv: g.lv, id: g.id + n })))); this.used.add(x.id).add(x.g.id); return { skill, kind: 'gq', lv: x.lv, lesson: x.g, item: x.it };
    }
    const L = this.ix.all.filter(w => w.ex && w.th !== 'perso' && !this.used.has(w.id) && !this.exclude(w) && (skill === 'vocab' ? !transparent(w) : (w.cz && w.ex.split(' ').length <= 9)));
    const w = best(L); this.used.add(w.id); return { skill, kind: { vocab: 'enfr', listen: 'dictpick', speak: 'cloze' }[skill], lv: w.lv, w };
  }
  answer(item, ok) {
    const guess = item.skill === 'speak' ? 0.03 : 0.2;
    // compléter une phrase sans choix est plus dur que reconnaître : difficulté décalée
    this.post[item.skill] = update(this.post[item.skill], item.lv + 0.5 + (item.skill === 'speak' ? 0.35 : 0), ok, guess);
    if (item.skill === 'vocab') for (const k of ['grammar', 'listen', 'speak']) this.post[k] = update(this.post[k], item.lv + 0.5, ok, 0.55); // les compétences vont ensemble
    this.log.push([item.skill, item.lv, ok]); this.i++;
  }
  result() { return Object.fromEntries(Object.entries(this.post).map(([k, p]) => [k, summary(p)])); }
}
export const PLACEMENT = 'vocab vocab vocab grammar vocab listen grammar vocab speak listen vocab grammar vocab speak listen grammar vocab listen speak vocab grammar listen vocab speak'.split(' ');
export const CHECK = 'vocab grammar listen vocab speak vocab grammar listen vocab speak grammar vocab listen speak vocab grammar'.split(' ');

// ---------- Pont avec Claude ----------
export function claudeReport(P, ix, now) {
  const i = insights(P, ix), r = retention(P), l = k => `${levelName(P.lv[k])} (${P.lv[k].toFixed(1)}/6)`;
  const lastErr = i.hard.slice(0, 15).map(x => `${x.w.en} = ${x.w.fr}`).join(' ; ');
  return `Tu es mon coach d'anglais (je suis francophone). Voici l'état de mon application d'apprentissage « Aisance » :
- Niveau estimé : vocabulaire ${l('vocab')}, grammaire ${l('grammar')}, écoute ${l('listen')}, production ${l('speak')}
- Mots rencontrés : ${Object.keys(P.cards).length} ; rétention récente : ${r === null ? 'pas encore mesurée' : Math.round(r * 100) + ' %'} ; séances : ${P.sessions}
- Objectifs : ${P.goals.join(', ') || 'non précisés'}
- Thèmes fragiles : ${i.weakThemes.map(x => x.title + ' [' + x.id + ']').join(', ') || 'aucun'}
- Grammaire fragile : ${i.weakGrammar.map(x => x.title + ' [' + x.id + ']').join(', ') || 'aucune'}
- Mots qui résistent : ${lastErr || 'aucun'}

Fais-moi passer un vrai bilan de 10 minutes, en anglais, à mon niveau :
1. Pose-moi UNE question à la fois et attends ma réponse (6 à 8 questions) : conversation, un sujet que je ne maîtrise pas, une situation de travail, et 2 questions qui vérifient mes points fragiles.
2. Après chaque réponse, corrige brièvement mes erreurs et donne la formulation naturelle.
3. À la fin, fais un court bilan en français, puis donne un code d'ajustement dans un bloc de code, sur une seule ligne, exactement à ce format :
AISANCE{"adj":{"vocab":0,"grammar":0,"listen":0,"speak":0},"g":[],"t":[],"words":[["english","français","Example sentence.","Phrase d'exemple."]],"note":"conseil en une phrase"}
- adj : correction de niveau entre -0.5 et 0.5 pour chaque compétence (0 si l'estimation te semble juste)
- g : 1 à 3 leçons à revoir parmi ${ix.grammar.map(g => g.id + '=' + g.title).join(', ')}
- t : 0 à 3 thèmes de vocabulaire à renforcer parmi ${ix.themes.filter(t => t.id !== 'perso').map(t => t.id).join(', ')}
- words : 5 à 10 mots ou expressions qui m'ont manqué pendant notre échange
Commence maintenant par la première question.`;
}
/** Applique le code renvoyé par Claude. Tout est borné et vérifié : un code abîmé ne casse rien. */
export function applyClaude(P, ix, text, now, max = 0.5) {
  const at = text.indexOf('AISANCE'); if (at < 0) throw new Error('Je ne trouve pas de code « AISANCE{…} » dans ce texte.');
  const raw = text.slice(at + 7).trim(); let depth = 0, end = -1, str = false;
  for (let i = 0; i < raw.length; i++) { const c = raw[i]; if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) { end = i + 1; break; } }
  let o; try { o = JSON.parse(raw.slice(0, end).replace(/[“”]/g, '"')); } catch { throw new Error('Le code est incomplet. Copie toute la ligne, de AISANCE jusqu\'à la dernière accolade.'); }
  const res = { adj: {}, g: [], t: [], words: 0, fixes: 0, note: '' };
  for (const k of Object.keys(SKILLS)) { const d = clamp(Number(o.adj?.[k]) || 0, -max, max); if (d) { P.lv[k] = clamp(P.lv[k] + d, 0, 6); res.adj[k] = d; } }
  const arr = x => Array.isArray(x) ? x : [];
  res.g = arr(o.g).filter(id => ix.grammar.some(g => g.id === id)).slice(0, 3); res.t = arr(o.t).filter(id => ix.themeById.has(id)).slice(0, 3);
  if (res.g.length) { P.focus.g = res.g; for (const g of res.g) if (P.gram[g]) P.gram[g].due = now; } if (res.t.length) P.focus.t = res.t;
  for (const w of arr(o.words).slice(0, 15)) if (Array.isArray(w) && w[0] && w[1] && addWord(P, ix, w[0], w[1], w[2], w[3])) res.words++;
  for (const x of arr(o.fix).slice(0, 15)) if (Array.isArray(x) && x[0] && x[1]) { addFix(P, { a: x[0], b: x[1], w: x[2] || '' }, now); res.fixes++; }
  if (o.prep && typeof o.prep === 'object') res.prep = addPrep(P, ix, o.prep, now);
  res.note = String(o.note || '').slice(0, 300); if (res.note) P.notes.unshift({ t: now, n: res.note });
  if (Object.keys(res.adj).length || res.g.length || res.note) P.history.push({ t: now, kind: 'claude', lv: { ...P.lv }, kept: null, known: Object.keys(P.cards).length, pace: P.pace });
  return res;
}
// ---------- Conversation ----------
/** Lit une réponse balisée (SAY, TR, FIX, BETTER, WORD, HELP), même incomplète pendant qu'elle s'écrit. */
export function parseTalk(text) {
  const r = { say: '', tr: '', fixes: [], better: '', words: [], help: [] }; let last = null;
  const cut = s => s.replace(/^["“”«\s]+|["“”»\s]+$/g, '');
  for (const raw of String(text).replace(/[*`]/g, '').split('\n')) {
    const m = raw.match(/^\s*(SAY|TR|FIX|BETTER|WORD|HELP)\s*:\s*(.*)$/); const k = m ? m[1] : last, v = (m ? m[2] : raw).trim(); if (m) last = k; if (!v) continue;
    if (k === 'SAY') r.say = (r.say + ' ' + v).trim(); else if (k === 'TR') r.tr = (r.tr + ' ' + v).trim(); else if (k === 'BETTER') r.better = (r.better + ' ' + v).trim();
    else if (k === 'FIX' && m) { const [ab, w = ''] = v.split('||'), i = ab.search(/=>|→/); if (i > 0) { const a = cut(ab.slice(0, i)), b = cut(ab.slice(i).replace(/^(=>|→)/, '')); if (a && b && norm(a) !== norm(b)) r.fixes.push({ a, b, w: w.trim() }); } }
    else if (k === 'WORD' && m) { const p = v.split('|').map(s => s.trim()); if (p[0] && p[1]) r.words.push([p[0], p[1], p[2] || '', p[3] || '']); }
    else if (k === 'HELP' && m) r.help.push(v.split('|').map(s => s.trim()));
    else if (!k) r.say = (r.say + ' ' + v).trim();
  }
  if (/^(S|SA|SAY)$/.test(r.say)) r.say = ''; return r;
}
/** Code à recopier d'une version de l'app à l'autre après une conversation. */
const uniq = (L, key) => [...new Map(L.map(x => [norm(key(x)), x])).values()].slice(0, 15);
export const talkCode = ({ words = [], fixes = [] }) => 'AISANCE' + JSON.stringify({ words: uniq(words, w => w[0]), fix: uniq(fixes, x => x.b).map(x => [x.a, x.b, x.w]) });
/** Niveau passé dans l'adresse (#parler-25-20-22-30) : la version ouverte dans Claude parle tout de suite au bon niveau. */
const ORDER = ['vocab', 'grammar', 'listen', 'speak'];
export const talkHash = P => '#parler-' + ORDER.map(k => Math.round(P.lv[k] * 10)).join('-');
export function levelsFromHash(h) { const m = /^#parler-(\d\d?)-(\d\d?)-(\d\d?)-(\d\d?)$/.exec(h || ''); return m ? Object.fromEntries(ORDER.map((k, i) => [k, clamp(m[i + 1] / 10, 0, 6)])) : null; }
/** Phrases corrigées : elles reviennent après 1, 3, 8 puis 21 jours, jusqu'à être acquises. */
export function addFix(P, { a, b, w = '' }, now) {
  P.fixes ??= []; const old = P.fixes.find(x => norm(x.b) === norm(b)), c = s => String(s).slice(0, 200);
  if (old) { old.n = 0; old.u = now + DAY / 2; return; } P.fixes.unshift({ a: c(a), b: c(b), w: c(w), n: 0, u: now + DAY / 2 }); if (P.fixes.length > 80) P.fixes.length = 80;
}
export const dueFixes = (P, now) => (P.fixes || []).filter(x => x.n < 4 && x.u <= now).sort((a, b) => a.u - b.u);
export function gradeFix(x, ok, now) { x.n = ok ? x.n + 1 : 0; x.u = now + [1, 3, 8, 21, 60][Math.min(4, x.n)] * DAY; }
const wordId = en => 'perso:' + norm(String(en).replace(/\s+/g, ' ').trim().slice(0, 160)).replace(/[^a-z0-9]+/g, '-');
export function addWord(P, ix, en, fr, ex = '', exfr = '') {
  const c = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 160); en = c(en); fr = c(fr); if (!en || !fr) return false;
  const id = wordId(en); if (P.custom.some(w => w.id === id)) return false;
  P.custom.push({ id, en, fr, lv: clamp(Math.floor(P.lv.vocab), 0, 5), ex: c(ex), exfr: c(exfr) }); addCustom(ix, P.custom); return true;
}

// ---------- Mode écouteurs ----------
/** Phrases d'une séance à écouter : ce qui est à revoir, puis ce qui est fragile, plus un peu de nouveau. */
export function planAudio(P, ix, now, minutes, ok = () => true, rnd = Math.random) {
  const n = Math.round(minutes * 2.4), can = w => w.ex && w.exfr && ok(w), due = dueCards(P, ix, now).filter(x => can(x.w)).map(x => x.w), seen = new Set(due.map(w => w.id));
  const weak = Object.keys(P.cards).filter(id => ix.byId.has(id) && !seen.has(id) && !P.cards[id].k).map(id => ({ w: ix.byId.get(id), r: strength(P.cards[id], now) })).filter(x => can(x.w)).sort((a, b) => a.r - b.r).map(x => x.w);
  const known = [...due, ...weak], fresh = clamp(n - known.length, Math.round(n * 0.15), Math.max(4, Math.round(n * 0.4))), isDue = new Set(due);
  const news = newWords(P, ix, fresh * 3, now, { rnd }).filter(can).slice(0, fresh).map(w => ({ w, fresh: true })), old = known.slice(0, n - news.length).map(w => ({ w, due: isDue.has(w) })), out = [];
  const every = Math.max(1, Math.round(old.length / (news.length || 1))); while (old.length || news.length) { out.push(...old.splice(0, every)); if (news.length) out.push(news.shift()); } return out;
}
const FRAME = 24, fr = ms => Math.max(1, Math.round(ms / FRAME));
/** Déroulé de la piste. ms : { w, en, fr } par phrase et { intro, new, again, end } pour les consignes. Durées en millisecondes, silences en trames entières.
 *  Chaque morceau dit aussi quoi montrer : l (libellé), f (français visible), v (anglais visible). */
export function audioScript(ms, cues, minutes, pace = 1.3) {
  const S = [], max = minutes * 6e4; let t = 0, view = {};
  const seg = (i, k, d, v) => { if (v) view = v; if (d > 0) { S.push({ i, k, t, d, ...view }); t += d; } }, gap = (i, d, k = 'gap', v) => seg(i, k, fr(d) * FRAME, v), cue = c => { if (cues[c]) { S.push({ i: -1, k: 'cue', c, t, d: cues[c] }); t += cues[c]; view = {}; gap(-1, 500); } };
  const answer = m => m.en * pace + 1200, both = l => ({ l, f: 1, v: 1 }), ask = l => ({ l, f: 1, v: 0 });
  const first = i => {
    const m = ms[i];
    if (m.fresh) { seg(i, 'word', m.w, both('Mot nouveau')); gap(i, 450); seg(i, 'en', m.en, { l: 'Écoute', f: 0, v: 1 }); gap(i, 500); seg(i, 'fr', m.fr, both('Écoute')); gap(i, 500); seg(i, 'en', m.en); gap(i, m.en + 700, 'rep', both('Répète')); gap(i, 500); }
    else { seg(i, 'fr', m.fr, ask('Écoute')); gap(i, answer(m), 'say', ask('À toi, en anglais')); seg(i, 'en', m.en, both('La bonne version')); gap(i, m.en + 600, 'rep', both('Répète')); seg(i, 'en', m.en, both('La bonne version')); gap(i, 900); }
  };
  const again = i => { const m = ms[i]; seg(i, 'fr', m.fr, ask('Écoute')); gap(i, answer(m) * 0.85, 'say', ask('À toi, en anglais')); seg(i, 'en', m.en, both('La bonne version')); gap(i, 900); };
  cue('intro'); let i = 0, told = false, toldNew = false;
  while (i < ms.length && t < max - 4e4) { const to = Math.min(ms.length, i + 5); for (let k = i; k < to; k++) { if (ms[k].fresh && !toldNew) { cue('new'); toldNew = true; } first(k); } if (!told) { cue('again'); told = true; } for (let k = i; k < to; k++) again(k); i = to; }
  for (let k = 0; i && t < max - 12e3; k++) { if (k >= i * 3) break; again(k % i); }
  cue('end'); return { segs: S, ms: t, used: i };
}
/** Fin d'écoute : ce qui a manqué revient vite, ce qui était à revoir et réussi est espacé, le nouveau entre dans les révisions. */
export function closeAudio(P, items, missed, now) {
  let n = 0; for (const it of items) { const c = P.cards[it.w.id]; if (!c) recordWord(P, it.w, 1, 'enfr', now); else if (missed.has(it.w.id)) recordWord(P, it.w, 1, 'say', now, { isReview: true }); else if (it.due) recordWord(P, it.w, 3, 'say', now, { isReview: true }); else continue; n++; }
  P.listens = (P.listens || 0) + 1; return n;
}

// ---------- « Prépare-moi à… » ----------
const cells = (v, n) => { const p = v.split('|').map(s => s.trim()); return p[0] && p[1] ? [...p, '', '', ''].slice(0, n).map(s => s.slice(0, 160)) : null; };
/** Lit une préparation balisée (TITLE, SCENE, WORD, LINE, ASK), même pendant qu'elle s'écrit. */
export function parsePrep(text) {
  const r = { title: '', scene: '', words: [], lines: [], asks: [] };
  for (const raw of String(text).replace(/[*`]/g, '').split('\n')) {
    const m = raw.match(/^\s*(TITLE|SCENE|WORD|LINE|ASK)\s*:\s*(.+)$/); if (!m) continue; const [, k, v] = m;
    if (k === 'TITLE') r.title = v.trim().slice(0, 60); else if (k === 'SCENE') r.scene = v.trim().slice(0, 600); else { const c = cells(v, k === 'WORD' ? 4 : 2); if (c) r[k === 'WORD' ? 'words' : k === 'LINE' ? 'lines' : 'asks'].push(c); }
  } return r;
}
/** Range une préparation dans le profil. Un mot déjà dans l'app garde sa fiche et sa voix ; les autres entrent dans « Mes mots ». */
export function addPrep(P, ix, d, now) {
  const L = x => (Array.isArray(x) ? x : []).filter(w => Array.isArray(w) && w[0] && w[1]).map(w => w.map(s => String(s ?? '').slice(0, 160))), words = L(d.words).slice(0, 12), lines = L(d.lines).slice(0, 10), asks = L(d.asks).slice(0, 6); if (!words.length && !lines.length) return null;
  const bare = s => norm(s).replace(/^(to|a|an|the) /, ''), base = new Map(); for (const w of ix.all) if (!base.has(bare(w.en))) base.set(bare(w.en), w);
  const ids = []; for (const w of [...words, ...lines.map(l => [l[0], l[1], '', ''])]) { let hit = base.get(bare(w[0])); if (!hit) { addWord(P, ix, ...w); hit = ix.byId.get(wordId(w[0])); } if (hit && !ids.includes(hit.id)) ids.push(hit.id); }
  const prep = { id: 'x' + now.toString(36), t: now, title: String(d.title || 'Ma situation').slice(0, 60), scene: String(d.scene || '').slice(0, 600), ids, lines, asks }; P.preps = [prep, ...(P.preps || [])].slice(0, 12); return prep;
}
export const prepTodo = (P, ix, x) => x.ids.filter(id => ix.byId.has(id) && !P.cards[id]);
export const prepCode = (ix, x) => 'AISANCE' + JSON.stringify({ prep: { title: x.title, scene: x.scene, words: x.ids.map(id => ix.byId.get(id)).filter(w => w && !x.lines.some(l => norm(l[0]) === norm(w.en))).map(w => [w.en, w.fr, w.ex, w.exfr]), lines: x.lines, asks: x.asks } });
