// « Prépare-moi à… » : une situation qui arrive, les mots qu'il faut, puis la répétition avec Claude.
import { $, $$, e, ic, chev, toast, modal, copy, plural } from './ui.js';
import * as M from './media.js'; import * as E from './engine.js'; import { store, save } from './store.js'; import { foot } from './exercises.js'; import * as F from './flows.js'; import * as Talk from './talk.js';
let IX, home; export const setup = (ix, h) => { IX = ix; home = h; };
const IDEAS = ['Dîner avec des amis américains', 'Réunion pour expliquer un retard', 'Rendez-vous chez le médecin à l\'étranger', 'Entretien d\'embauche', 'Louer une voiture en voyage', 'Mariage où je ne connais personne'];
const day = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
/** La préparation à mettre en avant à l'accueil : récente, et pas encore apprise. */
export const current = P => (P.preps || []).find(x => Date.now() - x.t < 7 * E.DAY && E.prepTodo(P, IX, x).length);

export function menu() {
  const P = store.P, L = P.preps || [], box = Talk.shell('Prépare-moi à…', `<h1>Qu'est-ce qui t'attend ?</h1><p>Décris la situation en français. Claude te donne les mots et les phrases qu'il te faut, puis vous la jouez ensemble.</p><textarea id="what" class="inp" maxlength="500" aria-label="Ta situation" placeholder="Samedi, je dîne avec des amis américains de mon frère…"></textarea>
  <div class="chips">${IDEAS.map(t => `<button class="chip" data-idea>${e(t)}</button>`).join('')}</div>${L.length ? `<div><h2>Mes préparations</h2>${L.map((x, i) => { const n = E.prepTodo(P, IX, x).length; return `<button class="item" data-p="${i}"><span class="grow"><b>${e(x.title)}</b><br><span class="mute">${day(x.t)}${n ? `, ${plural(n, 'mot')} à apprendre` : ', mots appris'}</span></span>${chev}</button>`; }).join('')}</div>` : ''}`);
  box.onclick = ev => { const i = ev.target.closest('[data-idea]'), p = ev.target.closest('[data-p]'); if (i) { $('#what').value = i.textContent; $('#what').focus(); } if (p) open(L[+p.dataset.p]); };
  const wait = () => foot('', { label: 'Préparer' }).then(() => { if (!box.isConnected) return; const t = $('#what').value.trim(); if (t.length < 4) { toast('Décris la situation en quelques mots'); $('#what').focus(); return wait(); } M.unlockVoice(); make(t); }); wait();
}
const ask = (P, what) => `You prepare a French speaker for a real situation in English, inside a learning app. ${Talk.about(P)}
The situation, in their own words: «${what.replace(/[«»]/g, '"')}»

Answer ONLY with these lines, each starting with its label, no other text:
TITLE: titre très court en français (2 à 5 mots)
SCENE: one paragraph in English telling a conversation partner who to play, where, and what should happen, with one small surprise
WORD: english word or expression | français | Short natural example from this situation. | Traduction de l'exemple.
LINE: a ready-to-use sentence they could really say, at most 10 words | traduction française
ASK: a question they will probably be asked | traduction française

Exactly 8 WORD lines, 6 LINE lines, 4 ASK lines. WORD: useful, a little above their level, nothing they surely know already, verbs with "to". British or American spelling, but consistent. French must be natural and correct, with accents.`;
const outsidePrompt = (P, what) => `Prepare me for a real situation in English. ${Talk.about(P)}
The situation, in my own words: «${what}»
1. First write this code on one line, valid JSON, so that I can paste it into my learning app: AISANCE{"prep":{"title":"titre court en français","scene":"who you play, where, what happens (English)","words":[["english","français","Example.","Exemple."]],"lines":[["sentence I could say","traduction"]],"asks":[["question I may be asked","traduction"]]}} with 8 words a little above my level, 6 lines of at most 10 words, 4 asks.
2. Then play the scene with me, one short turn at a time. After each of my answers, tell me briefly in French if I made a mistake, give the correct sentence, and carry on in English.`;

async function make(what) {
  const P = store.P, box = Talk.shell('Prépare-moi à…', '<h1>Je prépare ta situation…</h1><p class="mute" id="st" role="status">Connexion à Claude</p><div class="stack" id="pre"></div>'), sample = await F.sampleReady(); if (!box.isConnected) return; if (!sample) return outside(what);
  const ctl = new AbortController(); $('.x').onclick = () => { ctl.abort(); home(); }; $('#st').textContent = 'Claude choisit les mots utiles. Cela prend une trentaine de secondes.';
  try {
    const { text } = await sample(ask(P, what), { cache: false, signal: ctl.signal, onText: ({ text }) => { const r = E.parsePrep(text.slice(0, text.lastIndexOf('\n') + 1)); if (box.isConnected) $('#pre').innerHTML = r.words.map(w => `<p><b lang="en">${e(w[0])}</b> <span class="mute">${e(w[1])}</span></p>`).join(''); } });
    if (!box.isConnected) return; const x = E.addPrep(P, IX, E.parsePrep(text), Date.now()); if (!x) throw { code: 'empty' }; await save(true); open(x);
  } catch (x) { if (!box.isConnected || x?.code === 'cancelled') return; box.innerHTML = `<h1>Ça n'a pas marché</h1><p>${e(Talk.ERR[x?.code] || 'Claude n\'a pas pu répondre.')}</p>`; foot('', { label: 'Réessayer', extra: '<button class="btn txt" data-v="no">Retour</button>' }).then(v => v === 'no' ? menu() : make(what)); }
}
function outside(what) {
  const P = store.P, prompt = outsidePrompt(P, what), box = Talk.shell('Prépare-moi à…', `<h1>Encore deux gestes</h1><p>Cette version installée ne peut pas joindre Claude directement.</p>
  <div class="call"><h3>1. Demande à Claude</h3><p>Ton message est prêt, avec ta situation et ton niveau. Envoie-le, puis copie la ligne qui commence par AISANCE.</p><a class="btn" href="${e('https://claude.ai/new?q=' + encodeURIComponent(prompt))}" target="_blank" rel="noopener">Ouvrir Claude</a><button class="btn txt" data-copy>Copier le message</button></div>
  <div class="call"><h3>2. Colle sa réponse ici</h3><p>Les mots entrent dans l'app, puis tu reprends la conversation avec Claude pour jouer la scène.</p><textarea id="code" class="inp" placeholder="AISANCE{…}" aria-label="Code donné par Claude"></textarea><button class="btn" data-apply>Ajouter à mon app</button></div>`);
  box.onclick = async ev => {
    if (ev.target.closest('[data-copy]')) toast(await copy(prompt) ? 'Message copié' : 'Copie refusée par le navigateur');
    if (ev.target.closest('[data-apply]')) try { const r = E.applyClaude(P, IX, $('#code').value, Date.now(), 0.1); await save(true); if (r.prep) return open(r.prep); toast('Ce code ne contient pas de préparation'); } catch (x) { toast(x.message); }
  };
}
/** Page d'une préparation : les mots, les phrases prêtes, les questions probables. */
export function open(x) {
  const P = store.P, W = x.ids.map(id => IX.byId.get(id)).filter(Boolean), isLine = w => x.lines.some(l => E.norm(l[0]) === E.norm(w.en)), words = W.filter(w => !isLine(w)), todo = E.prepTodo(P, IX, x), row = (en, fr, a) => `<button class="item" ${a}><span class="grow"><b lang="en">${e(en)}</b><br><span class="mute">${e(fr)}</span></span><span style="width:24px;color:var(--link)">${ic('play')}</span></button>`;
  const box = Talk.shell('Prépare-moi à…', `<h1>${e(x.title)}</h1><p class="mute">${todo.length ? 'Apprends les mots, puis joue la scène.' : 'Tes mots sont lancés. Il reste à jouer la scène.'}</p>
  ${words.length ? `<div><h2>Les mots utiles</h2>${words.map(w => row(w.en, w.fr, `data-w="${e(w.id)}"`)).join('')}</div>` : ''}${x.lines.length ? `<div><h2>Des phrases prêtes à dire</h2>${x.lines.map(l => row(l[0], l[1], `data-say="${e(l[0])}"`)).join('')}</div>` : ''}${x.asks.length ? `<div><h2>Ce qu'on risque de te demander</h2>${x.asks.map(l => row(l[0], l[1], `data-say="${e(l[0])}"`)).join('')}</div>` : ''}
  ${P.guest ? '<button class="btn ghost" data-code>Copier pour mon app installée</button>' : ''}<button class="btn txt" data-del>Supprimer cette préparation</button>`); box.style.paddingBottom = '210px'; $('.x').onclick = home;
  box.onclick = async ev => {
    const w = ev.target.closest('[data-w]'), s = ev.target.closest('[data-say]'); if (w) return M.sayWord(IX.byId.get(w.dataset.w)); if (s) return M.sayLong(s.dataset.say, P.accent === 'gb');
    if (ev.target.closest('[data-code]')) toast(await copy(E.prepCode(IX, x)) ? 'Code copié : colle-le dans l\'app installée, après « Préparer »' : 'Copie refusée par le navigateur');
    if (ev.target.closest('[data-del]') && await modal('<h2>Supprimer cette préparation ?</h2><p>Les mots restent dans tes révisions.</p>', ['Garder', 'Supprimer']) === 1) { P.preps = P.preps.filter(y => y.id !== x.id); await save(true); menu(); }
  };
  const learn = todo.length ? `Apprendre ${plural(todo.length, 'mot et phrase', 'mots et phrases')}` : 'Jouer la scène';
  foot('', { label: learn, extra: todo.length ? '<button class="btn ghost full" data-v="play">Jouer la scène</button>' : '' }).then(v => {
    if (!box.isConnected) return; if (todo.length && v !== 'play') return F.session({ quick: true, back: () => open(x), plan: { reviews: [], words: todo.map(id => IX.byId.get(id)), mods: [], minutes: 8 } });
    M.unlockVoice(); Talk.start(scene(x));
  });
}
const scene = x => ({ id: 'prep', title: x.title, brief: () => `The learner is rehearsing a real situation: "${x.title}". ${x.scene} Stay in character. Create natural chances to use these expressions, without listing them: ${x.ids.map(id => IX.byId.get(id)?.en).filter(Boolean).slice(0, 14).join('; ')}. Ask some of these at some point: ${x.asks.map(a => a[0]).join(' ')}` });
