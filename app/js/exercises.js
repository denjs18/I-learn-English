// Un exercice = une fonction qui affiche dans `box` et rend une promesse {ok, grade, skip}.
import { $, $$, e, ic, md } from './ui.js';
import * as M from './media.js';
import { checkTyped, isSynonym, matchSpoken, distractors, shuffle } from './engine.js';

let IX, P; export const setup = (ix, p) => { IX = ix; P = p; };
const speed = () => 1;
const hearBtn = (big = false) => `<button class="round ${big ? 'big' : ''}" data-hear aria-label="Écouter">${ic('play')}</button><button class="round soft" data-slow aria-label="Écouter lentement">${ic('slow')}</button>`;
const bindHear = (box, fn) => { $$('[data-hear]', box).forEach(b => b.onclick = () => fn(speed())); $$('[data-slow]', box).forEach(b => b.onclick = () => fn(0.72)); };
const gap = w => `${e(w.ex.slice(0, w.cz[0]))}<u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u>${e(w.ex.slice(w.cz[1]))}`;
export const lit = w => w.cz ? `${e(w.ex.slice(0, w.cz[0]))}<u>${e(w.ex.slice(...w.cz))}</u>${e(w.ex.slice(w.cz[1]))}` : e(w.ex);

/** Pied de page : verdict + bouton Continuer. Rend une promesse. */
export function foot(html, { cls = '', label = 'Continuer', extra = '', hear, soft = false } = {}) {
  return new Promise(res => {
    $('.foot')?.remove(); const f = document.createElement('div'); f.className = 'foot ' + cls;
    f.innerHTML = `<div class="wrap">${html ? `<div class="fb" role="status">${html}</div>` : ''}<button class="btn full ${soft ? 'ghost' : ''}" data-go>${e(label)}</button>${extra}</div>`;
    $('#app').append(f); const go = v => { f.remove(); M.stop(); res(v); };
    f.addEventListener('click', ev => { const h = ev.target.closest('[data-say]'); if (h) return hear?.(h.dataset.say); const b = ev.target.closest('[data-go],[data-v]'); if (b) go(b.dataset.v ?? 'go'); }); f.querySelector('[data-go]').focus({ preventScroll: true });
  });
}
const clearFoot = () => $('.foot')?.remove();
const wordFb = w => `<p class="en" lang="en"><b>${e(w.en)}</b> <span lang="fr">= ${e(w.fr)}</span></p>${w.ex ? `<p class="small"><span lang="en">${lit(w)}</span><br><span class="mute">${e(w.exfr)}</span></p>` : ''}`;
const praise = ['Exact', 'C\'est ça', 'Bien vu', 'Parfait', 'Oui !']; const pr = () => praise[Math.floor(Math.random() * praise.length)];

/** Choix multiple générique. opts : [{t, ok, lang}] */
function choose(box, { ask, head, opts, dunno = true, quiet = false, after, sound }) {
  return new Promise(res => {
    const t0 = Date.now(), list = shuffle(opts);
    box.innerHTML = `<p class="ask">${ask}</p>${head}<div class="opts">${list.map((o, i) => `<button class="opt" data-i="${i}" ${o.lang ? `lang="${o.lang}"` : ''}>${e(o.t)}</button>`).join('')}</div>${dunno ? '<button class="btn txt" data-i="-1">Je ne sais pas</button>' : ''}`;
    if (sound) { bindHear(box, sound); sound(1); }
    const pick = async i => {
      const ok = i >= 0 && !!list[i].ok, ms = Date.now() - t0; $$('.opt,.btn.txt', box).forEach(b => b.disabled = true);
      if (quiet) return res({ ok, ms, dunno: i < 0 });
      $$('.opt', box).forEach((b, k) => b.classList.add(list[k].ok ? 'ok' : k === i ? 'no' : 'dim')); $('.btn.txt', box)?.remove();
      const v = await after(ok, ms, i < 0); res({ ok, ms, dunno: i < 0, v });
    };
    box.onclick = ev => { const b = ev.target.closest('[data-i]'); if (b && !b.disabled) { box.onclick = null; pick(+b.dataset.i); } };
    onkeydown = ev => { if (ev.key >= '1' && ev.key <= String(list.length) && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { box.querySelector(`[data-i="${ev.key - 1}"]`)?.click(); } };
  });
}
const gradeMs = (ok, ms, fast = 4000) => ok ? (ms < fast ? 4 : 3) : 1;
const fbWord = w => (ok) => { M.sayWord(w, !!w.ex && Math.random() < 0.5); return foot(`<h3>${ok ? pr() : 'Pas tout à fait'}</h3>${wordFb(w)}`, { cls: ok ? 'ok' : 'no' }); };

export const EX = {
  /** Premier contact : on teste avant d'enseigner (la tentative aide la mémoire et mesure le niveau). */
  async pre(box, w) {
    const r = await choose(box, { ask: 'Nouveau mot : tu connais ?', head: `<div class="row"><p class="word grow en" lang="en">${e(w.en)}</p>${hearBtn()}</div>`, opts: [{ t: w.fr, ok: true }, ...distractors(w, IX, 3).map(d => ({ t: d.fr }))], sound: s => M.sayWord(w, false, s),
      after: ok => { if (!ok) return 'learn'; return foot(`<h3>${pr()}</h3>${wordFb(w)}`, { cls: 'ok', extra: '<button class="btn txt" data-v="known">Je le connais par cœur</button>' }); } });
    if (r.v === 'learn') await EX.discover(box, w);
    return { ok: r.ok, grade: r.ok ? 3 : 1, known: r.v === 'known' };
  },
  async discover(box, w) {
    box.innerHTML = `<p class="ask">À retenir</p><div class="row"><p class="word grow en" lang="en">${e(w.en)}</p>${hearBtn()}</div><p class="phrase">${e(w.fr)}</p>${w.ex ? `<div class="call"><p class="phrase" lang="en">${lit(w)}</p><p class="mute">${e(w.exfr)}</p><button class="btn ghost sm" data-ex>Écouter la phrase</button></div>` : ''}<p class="small mute">Dis-le à voix haute deux fois, en imaginant une scène où tu l'utiliserais.</p>`;
    bindHear(box, s => M.sayWord(w, false, s)); M.sayWord(w); const x = $('[data-ex]', box); if (x) x.onclick = () => M.sayWord(w, true); await foot(''); return { ok: true, grade: 3 };
  },
  async enfr(box, w, quiet) {
    const r = await choose(box, { ask: 'Que veut dire ce mot ?', quiet, head: `<div class="row"><p class="word grow en" lang="en">${e(w.en)}</p>${hearBtn()}</div>`, opts: [{ t: w.fr, ok: true }, ...distractors(w, IX, 3).map(d => ({ t: d.fr }))], sound: s => M.sayWord(w, false, s), after: fbWord(w) });
    return { ok: r.ok, grade: gradeMs(r.ok, r.ms, 0) };
  },
  async fren(box, w) {
    const r = await choose(box, { ask: 'Comment dit-on en anglais ?', head: `<p class="word">${e(w.fr)}</p>`, opts: [{ t: w.en, ok: true, lang: 'en' }, ...distractors(w, IX, 3).map(d => ({ t: d.en, lang: 'en' }))], after: fbWord(w) });
    return { ok: r.ok, grade: gradeMs(r.ok, r.ms, 0) };
  },
  async listen(box, w) {
    const r = await choose(box, { ask: 'Écoute et trouve le sens', head: `<div class="row">${hearBtn(true)}</div>`, opts: [{ t: w.fr, ok: true }, ...distractors(w, IX, 3).map(d => ({ t: d.fr }))], sound: s => M.sayWord(w, false, s), after: fbWord(w) });
    return { ok: r.ok, grade: gradeMs(r.ok, r.ms, 0) };
  },
  /** Comprendre une phrase entière à l'oreille (tests de niveau). */
  async dictpick(box, w) {
    const pool = shuffle(IX.all.filter(o => o.exfr && o.id !== w.id && Math.abs(o.lv - w.lv) <= 1 && Math.abs(o.exfr.length - w.exfr.length) < 14)).slice(0, 3);
    const r = await choose(box, { ask: 'Écoute la phrase : que veut-elle dire ?', quiet: true, head: `<div class="row">${hearBtn(true)}</div>`, opts: [{ t: w.exfr, ok: true }, ...pool.map(o => ({ t: o.exfr }))], sound: s => M.sayWord(w, true, s) });
    return { ok: r.ok };
  },
  async type(box, w) { return typed(box, w, { ask: 'Écris en anglais', head: `<p class="word">${e(w.fr)}</p>`, answers: [w.en], hint: w.en.replace(/^to /, '') }); },
  async cloze(box, w, quiet) {
    const a = w.ex.slice(...w.cz); return typed(box, w, { quiet, ask: 'Complète la phrase', head: `<p class="phrase" lang="en">${gap(w)}</p><p class="mute">${e(w.exfr)}</p>`, answers: [a], hint: a, first: true });
  },
  async dictation(box, w) { return typed(box, w, { ask: 'Écris ce que tu entends', head: `<div class="row">${hearBtn(true)}</div>`, answers: [w.ex], hint: w.ex, sound: s => M.sayWord(w, true, s), full: true }); },
  async build(box, w) { const r = await buildSentence(box, w.exfr, w.ex, () => M.sayWord(w, true)); return { ok: r.ok, grade: r.ok ? 3 : 1 }; },
  async say(box, w) { const r = await speakTask(box, { fr: w.exfr, en: w.ex, play: s => M.sayWord(w, true, s) }); return { ok: r.ok, grade: r.ok ? 3 : 2 }; },
};
/** Réponse écrite, tolérante aux fautes de frappe. */
function typed(box, w, { ask, head, answers, hint, sound, quiet, full }) {
  return new Promise(res => {
    let hinted = false, syn = false;
    box.innerHTML = `<p class="ask">${ask}</p>${head}<input id="answer" class="inp" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Ta réponse"><p class="small mute" id="hintline" role="status"></p><div class="row wrp"><button class="btn" data-ok>Vérifier</button>${quiet ? '' : '<button class="btn txt" data-hint>Un indice</button>'}<button class="btn txt" data-pass>Je ne sais pas</button></div>`;
    const inp = $('#answer', box); inp.focus({ preventScroll: true }); if (sound) { bindHear(box, sound); sound(1); }
    const finish = async v => {
      box.onclick = inp.onkeydown = null; inp.disabled = true; $$('.btn', box).forEach(b => b.disabled = true);
      const ok = v !== 'no'; if (quiet) return res({ ok });
      if (!full) M.sayWord(w, true);
      const head = v === 'ok' ? pr() : v === 'near' ? 'Presque : attention à l\'orthographe' : 'La bonne réponse';
      await foot(`<h3>${head}</h3>${v !== 'ok' ? `<p class="phrase" lang="en">${e(answers[0])}</p>` : ''}${full ? `<p class="mute">${e(w.exfr || '')}</p>` : wordFb(w)}`, { cls: v === 'ok' ? 'ok' : v }); res({ ok, grade: v === 'no' ? 1 : v === 'near' || hinted ? 2 : 3 });
    };
    const check = () => {
      const v = checkTyped(inp.value, answers); if (!inp.value.trim()) return inp.focus();
      if (v === 'no' && !quiet && !syn && !full && isSynonym(inp.value, w, IX)) { syn = true; $('#hintline', box).textContent = `« ${inp.value} » est juste aussi. On cherche un autre mot, qui commence par « ${hint[0]} ».`; inp.value = ''; return inp.focus(); }
      finish(v);
    };
    inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); check(); } };
    box.onclick = ev => {
      if (ev.target.closest('[data-ok]')) check(); if (ev.target.closest('[data-pass]')) finish('no');
      if (ev.target.closest('[data-hint]')) { hinted = true; $('#hintline', box).textContent = hint.split(' ').map(x => x[0] + ' _'.repeat(Math.max(0, x.length - 1))).join('   '); inp.focus(); }
    };
  });
}
/** Retrouver la bonne forme d'une phrase corrigée par Claude. */
export async function fixQ(box, x) { const r = await typed(box, { exfr: x.w }, { ask: 'Corrige ce que tu avais dit', head: `<p class="phrase" lang="en">${e(x.a)}</p>${x.w ? `<p class="mute">${e(x.w)}</p>` : ''}`, answers: [x.b], hint: x.b, full: true }); return r; }
/** Remettre les mots dans l'ordre. */
export function buildSentence(box, fr, en, play) {
  return new Promise(res => {
    const good = en.replace(/[.!?]+$/, '').split(' '), toks = shuffle(good.map((t, i) => ({ t, i }))), out = [];
    const draw = () => {
      box.innerHTML = `<p class="ask">Remets la phrase dans l'ordre</p><p class="phrase">${e(fr)}</p><div class="toks slot" lang="en">${out.map((k, n) => `<button class="tok" data-out="${n}">${e(toks[k].t)}</button>`).join('')}</div><div class="toks" lang="en">${toks.map((t, k) => `<button class="tok ${out.includes(k) ? 'used' : ''}" data-in="${k}">${e(t.t)}</button>`).join('')}</div><button class="btn" data-ok ${out.length < toks.length ? 'disabled' : ''}>Vérifier</button>`;
    };
    draw(); box.onclick = async ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.in !== undefined) { out.push(+b.dataset.in); draw(); } else if (b.dataset.out !== undefined) { out.splice(+b.dataset.out, 1); draw(); }
      else if ('ok' in b.dataset) { box.onclick = null; $$('button', box).forEach(x => x.disabled = true); const ok = checkTyped(out.map(k => toks[k].t).join(' '), en) === 'ok'; play?.(); await foot(`<h3>${ok ? pr() : 'Le bon ordre'}</h3><p class="phrase" lang="en">${e(en)}</p>`, { cls: ok ? 'ok' : 'no' }); res({ ok }); }
    };
  });
}
/** Dire une phrase. Reconnaissance vocale si possible, sinon on s'enregistre et on se compare. */
export async function speakTask(box, { fr, en, play, showEn = true, ask = 'Dis cette phrase à voix haute' }) {
  const lang = P.accent === 'gb' ? 'en-GB' : 'en-US'; let best = 0;
  while (true) {
    const rec = M.canRecognise();
    box.innerHTML = `<p class="ask">${ask}</p>${showEn ? `<p class="phrase" lang="en">${e(en)}</p>` : ''}<p class="${showEn ? 'mute' : 'phrase'}">${e(fr)}</p><div class="row" style="justify-content:center;gap:18px;padding-block:14px">${showEn ? hearBtn() : ''}<button class="round big" data-mic aria-label="Parler">${ic('mic')}</button></div><p class="small mute" style="text-align:center" id="live" role="status">${rec ? 'Touche le micro et parle.' : 'Touche le micro pour t\'enregistrer, puis compare-toi au modèle.'}</p>`;
    bindHear(box, play); if (showEn) play(1);
    const act = await new Promise(ok => { $('[data-mic]', box).onclick = () => { clearFoot(); ok('mic'); }; foot('', { label: 'Passer', soft: true }).then(() => ok('skip')); });
    if (act === 'skip') return { ok: false, skip: true };
    const mic = $('[data-mic]', box), live = $('#live', box); mic.classList.add('on', 'pulse');
    if (rec) {
      live.textContent = 'Je t\'écoute…'; mic.onclick = () => M.stopListening(); const r = await M.listenOnce({ lang, onPartial: t => live.textContent = t }); mic.classList.remove('on', 'pulse');
      if (r.error) { if (!M.canRecognise()) continue; const v = await foot(`<h3>Je n'ai rien entendu</h3><p>Rapproche-toi du micro et réessaie.</p>`, { cls: 'near', label: 'Réessayer', extra: '<button class="btn txt" data-v="skip">Passer</button>' }); if (v === 'skip') return { ok: false, skip: true }; continue; }
      const m = r.heard.map(h => matchSpoken(h, en)).sort((a, b) => b.score - a.score)[0]; best = Math.max(best, m.score); const ok = m.score >= 0.8; play(1);
      const v = await foot(`<h3>${ok ? 'Bien prononcé' : 'Presque compris'}</h3><p class="phrase" lang="en">${m.words.map(x => `<span class="saidword ${x.ok ? 'ok' : 'no'}">${e(x.w)}</span>`).join(' ')}</p>${ok ? '' : '<p class="small">Les mots en rouge n\'ont pas été reconnus. Écoute le modèle et insiste dessus.</p>'}`, { cls: ok ? 'ok' : 'near', label: ok ? 'Continuer' : 'Réessayer', extra: ok ? '' : '<button class="btn txt" data-v="next">Continuer</button>' });
      if (ok || v === 'next') return { ok: best >= 0.7, score: best };
    } else {
      const R = await M.recorder(); let url = null;
      if (R) { live.textContent = 'Enregistrement… touche pour arrêter.'; await new Promise(ok => { mic.onclick = ok; setTimeout(ok, 15000); }); url = await R.stop(); }
      mic.classList.remove('on', 'pulse'); live.innerHTML = url ? '<button class="btn ghost sm" data-me>Ma voix</button> <button class="btn ghost sm" data-model>Le modèle</button>' : 'Dis la phrase, puis écoute le modèle.';
      if (url) { $('[data-me]', box).onclick = () => M.playUrl(url); M.playUrl(url); } $('[data-model]', box) && ($('[data-model]', box).onclick = () => play(1)); if (!url) play(1);
      const v = await foot(`<p class="phrase" lang="en">${e(en)}</p><p class="small">On te comprendrait facilement ?</p>`, { label: 'Oui, c\'était bon', extra: '<button class="btn txt" data-v="again">Réessayer</button><button class="btn txt" data-v="no">À retravailler</button>' });
      if (v === 'again') continue; return { ok: v === 'go' };
    }
  }
}
/** Question de grammaire à choix. */
export async function grammarQ(box, it, quiet = false) {
  const show = a => e(it.q).replace('___', `<u>${a}</u>`), good = it.o[0];
  const r = await choose(box, { ask: 'Choisis ce qui convient', quiet, head: `<p class="phrase" lang="en">${show('&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;')}</p>`, opts: it.o.map((t, i) => ({ t, ok: !i, lang: 'en' })), after: ok => foot(`<h3>${ok ? pr() : 'La bonne réponse'}</h3><p class="phrase" lang="en">${good === '(rien)' ? e(it.q).replace('___ ', '').replace(/^./, c => c.toUpperCase()) : show(e(good))}</p>`, { cls: ok ? 'ok' : 'no' }) }); return { ok: r.ok };
}
export function grammarF(box, it) {
  return typed(box, {}, { ask: 'Traduis en anglais', head: `<p class="phrase">${e(it.fr)}</p>`, answers: it.a, hint: it.a[0], sound: null, full: true });
}
export async function comprehension(box, q) {
  const [ask, good, ...bad] = q; const r = await choose(box, { ask: 'As-tu bien compris ?', dunno: false, head: `<p class="phrase" lang="en">${e(ask)}</p>`, opts: [{ t: good, ok: true, lang: 'en' }, ...bad.map(t => ({ t, lang: 'en' }))], after: ok => foot(`<h3>${ok ? pr() : 'Non, pas exactement'}</h3>${ok ? '' : `<p lang="en">${e(good)}</p>`}`, { cls: ok ? 'ok' : 'no' }) }); return r.ok;
}
export async function pairQ(box, [voice, a, b]) {
  const t = Math.random() < 0.5 ? a : b; const r = await choose(box, { ask: 'Lequel entends-tu ?', dunno: false, head: `<div class="row">${hearBtn(true)}</div>`, opts: [{ t: a, ok: t === a, lang: 'en' }, { t: b, ok: t === b, lang: 'en' }], sound: s => M.sayText(voice, t, s), after: ok => foot(`<h3>${ok ? 'Bonne oreille' : `C'était « ${e(t)} »`}</h3><p class="small">Compare les deux :</p><div class="row">${[a, b].map(x => `<button class="btn ghost sm" lang="en" data-say="${e(x)}">${e(x)}</button>`).join('')}</div>`, { cls: ok ? 'ok' : 'no', hear: x => M.sayText(voice, x) }) }); return r.ok;
}
