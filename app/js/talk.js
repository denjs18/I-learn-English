// Parler : on raconte, Claude répond à voix haute et corrige. Les corrections et les mots manquants reviennent ensuite dans les séances.
import { $, $$, e, ic, chev, toast, modal, copy, plural } from './ui.js';
import * as M from './media.js'; import * as E from './engine.js'; import { store, save } from './store.js'; import { foot, fixQ } from './exercises.js'; import { sampleReady, logTime } from './flows.js'; import * as Prep from './prep.js';
let IX, home; export const setup = (ix, h) => { IX = ix; home = h; };
/** Version de l'app ouverte dans Claude : la conversation y est intégrée. */
const IN_CLAUDE = 'https://claude.ai/artifact/VAPCmGnCZaSNpw27RjrrXr';
const pick = a => a[Math.floor(Math.random() * a.length)];
const FAR = ['how bees make honey', 'why people collect old things', 'living on a boat', 'the history of your region', 'how to bring up a teenager', 'gardening with no garden', 'space tourism', 'a strange tradition', 'street art', 'what makes a good neighbour', 'learning to cook for ten people', 'renovating an old house', 'tattoos and what they mean', 'why we dream', 'buying a second-hand car', 'running a small farm', 'fashion and money', 'the best invention in your kitchen', 'dealing with a noisy dog', 'being famous for one day'];
const LIFE = ['You are a waiter in a busy London restaurant; a dish is missing from the menu.', 'You are a hotel receptionist; the booking cannot be found.', 'You are a doctor in a walk-in clinic asking about symptoms.', 'You are a new neighbour who knocks on the door to introduce yourself.', 'You are a shop assistant; the learner wants to return a faulty product without the receipt.', 'You are an airline agent; the connecting flight has been cancelled.', 'You are a landlord showing a flat to rent.', 'You are a stranger on a long train journey who loves chatting.'];
const WORK = ['You are a foreign colleague at the coffee machine. Start with small talk, then ask about the learner\'s work.', 'You run a short project meeting. The project is late: ask for an update, a cause and a new date.', 'You are a new team member. Ask the learner to explain what the team does, and how things work here.', 'You are a customer who is unhappy with a delay. Stay polite but insist on clear answers.'];
export const SCENES = [
  { id: 'journee', title: 'Raconte ta journée', sub: 'Ce que tu as fait, ce qui t\'a plu ou agacé', brief: () => 'The learner tells you about their day. You are a warm, curious friend. Open with one simple question about today, then follow up on the details they give.' },
  { id: 'inconnu', title: 'Un sujet inattendu', sub: 'Pour ne plus être pris de court en conversation', brief: () => `Talk about a topic the learner probably never discusses in English: "${pick(FAR)}". Introduce it with one interesting fact in simple words, then ask what they think.` },
  { id: 'travail', title: 'Une situation de travail', sub: 'Machine à café, réunion, retard à expliquer', brief: () => pick(WORK) + ' Stay in character.' },
  { id: 'vie', title: 'Une scène de la vie courante', sub: 'Restaurant, hôtel, médecin, voisin', brief: () => pick(LIFE) + ' Stay in character.' },
  { id: 'libre', title: 'Ce que tu veux', sub: 'Tu lances le sujet', brief: () => 'Open conversation. Ask what is on their mind and follow wherever they go.' },
];
export const topicScene = t => ({ id: 'sujet', title: t.title, brief: () => `Topic: "${t.title}". Questions to explore naturally, one at a time: ${t.q.join(' ')}` });

export const about = P => { const f = (P.fixes || []).slice(0, 6).map(x => `"${x.a}" → "${x.b}"`).join(' ; '); return `The learner is a French speaker. Speaking level: ${E.levelName(P.lv.speak)} (${P.lv.speak.toFixed(1)}/6), vocabulary: ${E.levelName(P.lv.vocab)}.${f ? ` Mistakes they made recently (notice if they come back): ${f}.` : ''}`; };
const rules = (P, brief) => `You are the conversation partner inside an English-learning app. ${about(P)}
Situation: ${brief}

How to talk: natural spoken English, at or just above their level${P.lv.speak < 1.5 ? ' (very short, simple sentences)' : ''}. React to what they say, share a little yourself, then ask ONE question. 2 to 4 short sentences. Never lecture, never list. Their text often comes from voice dictation: ignore punctuation, capital letters and obvious dictation errors. If they use a French word, understand it and give the English word.

Answer ONLY with these lines, each starting with its label, in this order:
SAY: your reply, plain text, on one line
TR: French translation of your reply
FIX: exact words they said => corrected words || explication très courte en français
BETTER: how a native speaker would say their whole message, on one line
WORD: english | français | Short example sentence. | Traduction de l'exemple.

FIX: 0 to 3 lines, only real mistakes, the most useful first, each a short sentence or phrase of at most 12 words. No FIX line if it was correct. BETTER: at most one line, only if it would sound clearly more natural. WORD: 0 to 2 lines, only for words they were missing. Your first message has only SAY and TR.
Start the conversation now.`;
const HELP = '[HELP] I am stuck. Do not continue the conversation. Answer only with 3 lines, each: HELP: a possible sentence start or answer I could say | traduction française';
const END = P => `[END] The conversation is over. Write in French, speaking to the learner as "tu", plain text without markdown, at most 90 words: what worked well, then the 1 or 2 things to work on first. Then on a new last line, exactly this code, valid JSON on one line:
AISANCE{"adj":{"vocab":0,"grammar":0,"speak":0},"g":[],"words":[["english","français","Example.","Exemple."]],"note":"conseil en une phrase"}
adj: level correction between -0.1 and 0.1, 0 if the estimate looks right. g: 0 to 2 lessons to review among ${IX.grammar.map(g => g.id + '=' + g.title).join(', ')}. words: up to 6 useful words or expressions they were missing.`;
const voicePrompt = (P, sc) => `Let's have a spoken conversation in English. ${about(P)}
Situation: ${sc.brief()}
Speak naturally, at or just above my level, and ask me one question at a time. After each of my answers, first tell me briefly in French if I made a mistake, say the correct sentence in English, then carry on in English. If I use a French word, give me the English one.
When I say "bilan", stop and tell me in French what went well and what to work on. Then write this code on one line so that I can paste it into my app: AISANCE{"adj":{"vocab":0,"grammar":0,"speak":0},"g":[],"words":[["english","français","Example.","Exemple."]],"fix":[["what I said","correct sentence","explication courte en français"]],"note":"conseil en une phrase"} (adj between -0.1 and 0.1; words = up to 8 words I was missing; fix = up to 8 real mistakes I made, short sentences).
Start now.`;

export const shell = (title, body) => { onkeydown = null; M.stop(); $$('.foot').forEach(f => f.remove()); $('#app').onclick = null; $('#app').innerHTML = `<div class="play wrap"><div class="top"><button class="x" aria-label="Fermer">${ic('x')}</button><h3 class="grow">${e(title)}</h3><span id="act"></span></div><div class="body in" id="box">${body}</div></div>`; scrollTo(0, 0); $('.x').onclick = () => { M.stop(); home(); }; return $('#box'); };

export function menu() {
  const P = store.P, T = P.talk, n = (P.fixes || []).length;
  const box = shell('Parler', `<h1>De quoi on parle ?</h1><p>Tu parles ou tu écris en anglais. Claude te répond, corrige tes phrases et t'explique en français. Un mot te manque ? Dis-le en français.</p>
  ${T ? `<div class="call"><h3>Conversation en cours</h3><p>${e(T.title)}</p><button class="btn" data-resume>Reprendre</button></div>` : ''}
  <div><button class="item" data-prep><span class="grow"><b>Prépare-moi à…</b><br><span class="mute">Un dîner, une réunion, un voyage : les mots, puis la répétition</span></span>${chev}</button>${SCENES.map((s, i) => `<button class="item" data-s="${i}"><span class="grow"><b>${s.title}</b><br><span class="mute">${s.sub}</span></span>${chev}</button>`).join('')}</div>
  ${n ? `<button class="btn ghost full" data-fixes>Revoir mes ${plural(n, 'phrase corrigée', 'phrases corrigées')}</button>` : ''}`);
  box.onclick = ev => { const s = ev.target.closest('[data-s]'); if (s || ev.target.closest('[data-resume]')) M.unlockVoice(); if (s) start(SCENES[+s.dataset.s]); else if (ev.target.closest('[data-prep]')) Prep.menu(); else if (ev.target.closest('[data-resume]')) chat(T); else if (ev.target.closest('[data-fixes]')) fixes(); };
}
/** Autoriser le micro recharge la page dans Claude : on revient droit dans la conversation. */
export function resume() { let on = false; try { on = sessionStorage.getItem('aisance:mic') === '1'; sessionStorage.removeItem('aisance:mic'); } catch { } const T = store.P.talk; if (!on || !T || Date.now() - T.t > 6e6) return false; chat(T); return true; }
export async function start(sc) {
  const P = store.P, box = shell(sc.title, '<p class="mute">Connexion à Claude…</p>'); const sample = await sampleReady(); if (!box.isConnected) return;
  if (!sample) return outside(sc);
  P.talk = { id: sc.id, title: sc.title, t: Date.now(), msgs: [{ role: 'user', content: rules(P, sc.brief()) }], fixes: [], words: [], n: 0 }; chat(P.talk);
}
/** Version installée hors de Claude : la conversation s'ouvre à côté. */
function outside(sc) {
  const P = store.P, prompt = voicePrompt(P, sc), url = 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
  const box = shell(sc.title, `<h1>Deux façons de parler</h1><p>Cette version installée ne peut pas joindre Claude directement. La conversation s'ouvre donc à côté, avec ton niveau et tes erreurs habituelles déjà expliqués.</p>
  <div class="call"><h3>Avec corrections écrites</h3><p>Claude répond à voix haute et chaque phrase est corrigée à l'écran. Il faut un compte Claude avec lequel cette page est partagée.</p><a class="btn" href="${IN_CLAUDE + E.talkHash(P)}" target="_blank" rel="noopener">Ouvrir « Parler »</a></div>
  <div class="call"><h3>Mains libres</h3><p>Le message part dans l'app Claude. Envoie-le, puis touche l'icône du mode vocal. Dis « bilan » pour finir.</p><a class="btn ghost" href="${e(url)}" target="_blank" rel="noopener">Ouvrir Claude</a><button class="btn txt" data-copy>Copier le message</button></div>
  <div class="call"><h3>Après la conversation</h3><p>Colle ici le code donné à la fin : tes mots manquants et tes phrases corrigées entreront dans tes séances.</p><textarea id="code" class="inp" placeholder="AISANCE{…}" aria-label="Code donné par Claude"></textarea><button class="btn" data-apply>Ajouter à mon app</button></div>`);
  box.onclick = async ev => {
    if (ev.target.closest('[data-copy]')) toast(await copy(prompt) ? 'Message copié' : 'Copie refusée par le navigateur');
    if (ev.target.closest('[data-apply]')) try { const r = E.applyClaude(P, IX, $('#code').value, Date.now(), 0.1); await save(true); if (r.prep) return Prep.open(r.prep); const n = r.words + r.fixes; toast(n ? `${plural(n, 'élément ajouté', 'éléments ajoutés')} à tes séances` : 'App ajustée'); home(); } catch (x) { toast(x.message); }
  };
}

export const ERR = { rate_limited: 'Tu as atteint la limite de Claude pour le moment. Réessaie un peu plus tard.', not_granted: 'Claude n\'est pas autorisé pour cette page. Recharge-la et accepte la demande.', sampling_disabled: 'Claude n\'est pas disponible sur ce compte.', session_expired: 'Reconnecte-toi à Claude, puis reviens ici.' };
async function chat(T) {
  const P = store.P, sample = await sampleReady(); if (!sample) return start(SCENES.find(s => s.id === T.id) || SCENES[0]);
  const box = shell(T.title, '<div class="stack" id="log" aria-live="polite"></div>'), log = $('#log'), v = P.accent === 'gb' ? 'bf' : 'af'; box.style.paddingBottom = '200px'; let ctl, busy = false, rec = null, t0 = Date.now(), closed = false;
  const say = t => { if (!P.mute) M.sayLong(t, v === 'bf'); };
  $('#act').innerHTML = `<button class="round soft" style="width:44px;height:44px" data-mute aria-label="Réponse à voix haute" aria-pressed="${!P.mute}">${ic('play')}</button>`; const mb = $('[data-mute]'); mb.style.opacity = P.mute ? 0.4 : 1;
  mb.onclick = () => { P.mute = !P.mute; mb.setAttribute('aria-pressed', !P.mute); mb.style.opacity = P.mute ? 0.4 : 1; if (P.mute) M.stop(); save(); toast(P.mute ? 'Voix coupée' : 'Voix activée'); };
  const f = document.createElement('div'); f.className = 'foot'; f.innerHTML = `<form class="wrap"><div class="row"><textarea id="msg" class="inp grow" rows="1" style="min-height:52px;max-height:34dvh" lang="en" placeholder="Parle ou écris…" aria-label="Ton message"></textarea>${M.canRecognise() ? `<button type="button" class="round soft" data-mic aria-label="Parler">${ic('mic')}</button>` : ''}<button class="round" aria-label="Envoyer">${ic('go')}</button></div><div class="row sp"><button type="button" class="btn txt sm" data-help>Je bloque</button><button type="button" class="btn txt sm" data-end hidden>Voir le bilan</button></div></form>`; $('#app').append(f);
  const ta = $('#msg', f), vv = window.visualViewport, lift = () => { f.style.bottom = Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'; }; vv?.addEventListener('resize', lift); vv?.addEventListener('scroll', lift);
  const grow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 4 + 'px'; }; ta.oninput = grow; const down = () => scrollTo(0, document.body.scrollHeight);
  const el = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.append(d); return d; };
  const bubble = r => `<span lang="en">${e(r.say)}</span>${r.tr ? `<span class="small mute" hidden>${e(r.tr)}</span>` : ''}`;
  /** Corrections, sous le message de la personne. */
  const marks = (r, first) => {
    if (first) return; const h = r.fixes.map(x => `<div class="stack" style="gap:2px"><p lang="en"><s class="mute">${e(x.a)}</s></p><p lang="en"><b>${e(x.b)}</b></p>${x.w ? `<p class="small">${e(x.w)}</p>` : ''}</div>`).join('') + (r.better ? `<div><p class="small mute">Plus naturel</p><p lang="en">${e(r.better)}</p></div>` : '') + r.words.map(w => `<p><b lang="en">${e(w[0])}</b> = ${e(w[1])}</p>`).join('');
    const say = r.better || r.fixes[0]?.b; return el('call fix' + (h ? '' : ' good'), h ? h + (say ? `<button class="btn ghost sm" data-say="${e(say)}">Écouter la correction</button>` : '') : '<p><b>Rien à corriger.</b></p>');
  };
  const show = (r, first) => { marks(r, first); const b = el('bubble', bubble(r)); b.dataset.reply = r.say; };
  log.onclick = ev => { const s = ev.target.closest('[data-say]'); if (s) return M.sayLong(s.dataset.say, v === 'bf'); const h = ev.target.closest('[data-use]'); if (h) { ta.value = h.dataset.use.replace(/\s*(…|\.\.\.)$/, ' '); grow(); return ta.focus(); } const b = ev.target.closest('[data-reply]'); if (b) { const t = $('.small', b); if (t) t.hidden = false; M.sayLong(b.dataset.reply, v === 'bf'); } };
  const enough = () => { $('[data-end]', f).hidden = T.n < 2; };
  // reprise d'une conversation interrompue
  T.msgs.slice(1).forEach((m, i) => { if (m.role === 'user') el('bubble me', `<span lang="en">${e(m.content)}</span>`); else show(E.parseTalk(m.content), i === 0); }); if (T.msgs.length > 1) el('small mute', 'Touche une réponse pour l\'écouter et voir sa traduction.'); enough(); down();
  const call = async (msgs, on) => { ctl = new AbortController(); const keep = msgs.length > 32 ? [msgs[0], ...msgs.slice(-30)] : msgs; return (await sample(keep, { cache: false, signal: ctl.signal, onText: ({ text }) => on?.(text) })).text; };
  const fail = (x, again) => { if (closed || x?.code === 'cancelled') return; const d = el('note', `<p>${e(ERR[x?.code] || 'Claude n\'a pas pu répondre.')}</p><button class="btn ghost sm">Réessayer</button>`); $('button', d).onclick = () => { d.remove(); again(); }; down(); };
  const turn = async () => {
    if (busy) return; busy = true; const first = T.msgs.length === 1, w = el('bubble', '<span class="mute">Claude réfléchit…</span>'); down();
    try {
      const text = await call(T.msgs, t => { const r = E.parseTalk(t); if (r.say) { w.innerHTML = `<span lang="en">${e(r.say)}</span>`; down(); } }); if (closed) return; const r = E.parseTalk(text); w.remove();
      T.msgs.push({ role: 'assistant', content: text }); show(r, first); if (first) el('small mute', 'Touche une réponse pour l\'écouter et voir sa traduction.');
      for (const x of r.fixes) { if (!T.fixes.some(y => y.b === x.b)) T.fixes.push(x); E.addFix(P, x, Date.now()); } T.words.push(...r.words); save(); down(); say(r.say);
    } catch (x) { w.remove(); fail(x, turn); } busy = false; enough();
  };
  const send = () => { const t = ta.value.trim(); if (!t || busy) return; M.unlockVoice(); ta.value = ''; grow(); el('bubble me', `<span lang="en">${e(t)}</span>`); T.msgs.push({ role: 'user', content: t }); T.n++; save(); turn(); };
  const mic = $('[data-mic]', f), micOff = () => { rec = null; mic?.classList.remove('on', 'pulse'); };
  if (mic) mic.onclick = async () => {
    if (rec) return rec.stop(); try { sessionStorage.setItem('aisance:mic', '1'); } catch { } await save(true); M.stop(); M.unlockVoice(); const was = ta.value; mic.classList.add('on', 'pulse'); const my = rec = M.dictate({ lang: v === 'bf' ? 'en-GB' : 'en-US', onPartial: t => { ta.value = (was + ' ' + t).trim(); grow(); } });
    const r = await my.done; if (rec === my) micOff(); if (r.text) { ta.value = (was + ' ' + r.text).trim(); grow(); if (my.send) send(); } else if (r.error && r.error !== 'aborted') { toast(M.canRecognise() ? 'Je n\'ai rien entendu. Réessaie.' : 'Micro indisponible ici : utilise le micro de ton clavier, réglé en anglais.'); if (!M.canRecognise()) mic.hidden = true; }
  };
  $('form', f).onsubmit = ev => { ev.preventDefault(); if (rec) { rec.send = true; return rec.stop(); } send(); };
  $('[data-help]', f).onclick = async () => {
    if (busy || T.msgs.length < 2) return; busy = true; const w = el('note', '<p class="mute">Je cherche des idées…</p>'); down();
    try { const r = E.parseTalk(await call([...T.msgs, { role: 'user', content: HELP }])); if (closed) return; w.innerHTML = r.help.length ? `<p class="small mute">Touche une phrase pour t'en servir</p>${r.help.map(h => `<button class="item" data-use="${e(h[0])}"><span><b lang="en">${e(h[0])}</b><br><span class="mute">${e(h[1] || '')}</span></span></button>`).join('')}` : '<p>Dis simplement la première idée qui vient, même en mélangeant du français.</p>'; down(); } catch (x) { w.remove(); if (!closed) toast(ERR[x?.code] || 'Pas d\'idée cette fois. Réessaie.'); } busy = false;
  };
  const leave = () => { closed = true; ctl?.abort(); rec?.stop(); M.stop(); vv?.removeEventListener('resize', lift); vv?.removeEventListener('scroll', lift); f.remove(); logTime(P, t0, 'output'); };
  $('.x').onclick = async () => { const n = T.n; leave(); if (!n) P.talk = null; await save(true); home(); if (n) toast('Conversation gardée : tu pourras la reprendre'); };
  $('[data-end]', f).onclick = () => { if (busy) return; leave(); finish(T, sample); };
  T.msgs.length === 1 || T.msgs.at(-1).role === 'user' ? turn() : 0;
}
async function finish(T, sample) {
  const P = store.P, box = shell('Bilan', '<h1>Claude relit la conversation…</h1><p class="mute">Quelques secondes.</p>'); let text = '', r = { adj: {}, words: 0 };
  try { text = (await sample([...(T.msgs.length > 32 ? [T.msgs[0], ...T.msgs.slice(-30)] : T.msgs), { role: 'user', content: END(P) }], { cache: false })).text; } catch (x) { text = ''; }
  try { if (text.includes('AISANCE{')) { r = E.applyClaude(P, IX, text, Date.now(), 0.1); } } catch { /* bilan sans code lisible : on garde le texte */ }
  for (const w of T.words) if (E.addWord(P, IX, ...w)) r.words++;
  P.lv.speak = Math.min(6, P.lv.speak); P.talks = (P.talks || 0) + 1; P.talk = null; await save(true); if (!box.isConnected) return;
  const words = [...T.words]; try { words.push(...(JSON.parse(text.slice(text.indexOf('AISANCE{') + 7).split('\n')[0].replace(/`+$/, '')).words || [])); } catch { /* code absent */ }
  const msg = text.split('AISANCE{')[0].replace(/```\w*\s*$/, '').trim();
  box.innerHTML = `<h1>${plural(T.n, 'prise de parole', 'prises de parole')}</h1>${msg ? `<p style="white-space:pre-line">${e(msg)}</p>` : '<p>Le bilan écrit n\'est pas arrivé, mais tes corrections sont enregistrées.</p>'}
  ${T.fixes.length ? `<div class="stack"><h2>Tes phrases corrigées</h2>${T.fixes.map(fixRow).join('')}</div><p class="mute">Elles reviendront dans tes séances, pour que la bonne forme devienne un réflexe.</p>` : '<div class="note">Aucune erreur relevée. La prochaine fois, choisis un sujet plus éloigné de toi.</div>'}
  ${r.words ? `<div class="note">${plural(r.words, 'mot qui te manquait est ajouté', 'mots qui te manquaient sont ajoutés')} à tes prochaines séances.</div>` : ''}`;
  if (P.guest && (words.length || T.fixes.length)) { const d = document.createElement('div'); d.className = 'call'; d.innerHTML = '<h3>Les retrouver dans l\'app installée</h3><p>Copie ce code, puis colle-le dans Aisance : Parler, choisis un sujet, « Après la conversation ».</p><button class="btn ghost" data-code>Copier le code</button>'; box.append(d); $('[data-code]', d).onclick = async () => toast(await copy(E.talkCode({ words, fixes: T.fixes })) ? 'Code copié' : 'Copie refusée par le navigateur'); }
  box.onclick = hear; foot('', { label: 'Terminer' }).then(home);
}
const fixRow = x => `<button class="item" data-say="${e(x.b)}"><span class="grow"><s class="mute" lang="en">${e(x.a)}</s><br><b lang="en">${e(x.b)}</b>${x.w ? `<br><span class="small">${e(x.w)}</span>` : ''}</span><span style="width:24px;color:var(--link)">${ic('play')}</span></button>`;
const hear = ev => { const b = ev.target.closest('[data-say]'); if (b) M.sayLong(b.dataset.say, store.P.accent === 'gb'); };
export function fixes() {
  const P = store.P, L = P.fixes || [], box = shell('Mes phrases corrigées', `<h1>Tes erreurs, une par une</h1><p>Touche une phrase pour l'entendre. Le test te fait retrouver la bonne forme.</p>${L.length ? '<button class="btn full" data-test>Me tester sur 5 phrases</button>' : ''}<div>${L.map(fixRow).join('')}</div>`);
  box.onclick = async ev => { if (!ev.target.closest('[data-test]')) return hear(ev); for (const x of [...L].sort((a, b) => a.u - b.u).slice(0, 5)) { const b = shell('Mes phrases corrigées', ''); const r = await fixQ(b, x); E.gradeFix(x, r.ok, Date.now()); save(); if (!b.isConnected) return; } fixes(); };
}
