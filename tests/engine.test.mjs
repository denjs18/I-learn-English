import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../app/js/engine.js';
const load = () => E.indexContent(JSON.parse(fs.readFileSync(new URL('../app/data/content.json', import.meta.url))));
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const T0 = Date.UTC(2026, 0, 5, 8);

test('la mémoire suit l\'implémentation de référence ts-fsrs', async t => {
  let lib; try { lib = await import(process.env.TSFSRS || 'ts-fsrs'); } catch { return t.skip('ts-fsrs absent'); }
  const f = lib.fsrs(lib.generatorParameters({ enable_fuzz: false, enable_short_term: false, request_retention: 0.9 }));
  for (const seq of [[3, 3, 3, 3], [1, 3, 2, 4], [4, 4, 1, 3, 3], [2, 1, 1, 3]]) {
    let ref = lib.createEmptyCard(new Date(T0)), c = null, now = T0;
    for (const g of seq) {
      ref = f.next(ref, new Date(now), g).card; c = E.review(c, g, now);
      assert.ok(Math.abs(ref.stability - c.s) / ref.stability < 0.02, `S ${ref.stability} vs ${c.s} (${seq})`);
      assert.ok(Math.abs(ref.difficulty - c.d) < 0.05, `D ${ref.difficulty} vs ${c.d}`);
      now += Math.max(1, Math.round(ref.stability)) * E.DAY;
    }
  }
});
test('le placement retrouve le vrai niveau', () => {
  const ix = load();
  for (const truth of [0.5, 1.5, 2.5, 3.5, 4.5]) {
    let err = 0; const N = 40;
    for (let k = 0; k < N; k++) {
      const rnd = seeded(k * 97 + 13), A = new E.Adaptive(ix, { plan: E.PLACEMENT, mean: 2, sd: 1.4, rnd });
      while (!A.done) { const it = A.next(); A.answer(it, rnd() < E.pCorrect(truth, it.lv + 0.5, it.skill === 'speak' ? 0.03 : 0.25)); }
      err += Math.abs(A.result().vocab.m - truth);
    }
    assert.ok(err / N < 0.55, `niveau ${truth}: erreur moyenne ${(err / N).toFixed(2)}`);
  }
});
test('60 jours simulés : charge stable, niveau corrigé par les bilans', () => {
  for (const [truth, start] of [[2.4, 1], [2.4, 3.8]]) {
    const ix = load(), rnd = seeded(42), P = E.newProfile('x'); P.placed = true; for (const k in P.lv) P.lv[k] = start; P.lastCheck = T0;
    let maxDue = 0, checks = 0;
    for (let d = 0; d < 60; d++) {
      const now = T0 + d * E.DAY, S = E.planSession(P, ix, now, { rnd }); maxDue = Math.max(maxDue, S.due);
      for (const { w, c } of S.reviews) { const r = E.strength(c, now); E.recordWord(P, w, rnd() < r * 0.98 ? 3 : 1, E.pickExercise(P, w, c, { rnd }), now, { isReview: true }); if (P.cards[w.id].u <= now) E.recordWord(P, w, 3, 'enfr', now); }
      for (const w of S.words) { const ok = rnd() < E.pCorrect(truth, w.lv + 0.5); E.recordWord(P, w, ok ? 3 : 1, 'enfr', now, { first: true }); if (!ok) E.recordWord(P, w, 3, 'enfr', now); }
      P.sessions++; P.sinceCheck++; E.adaptPace(P);
      if (E.checkDue(P, now)) { checks++; const A = new E.Adaptive(ix, { plan: E.CHECK, mean: P.lv, sd: 0.8, rnd, exclude: w => P.cards[w.id] }); while (!A.done) { const it = A.next(); A.answer(it, rnd() < E.pCorrect(truth, it.lv + 0.5, it.skill === 'speak' ? 0.03 : 0.2)); } E.applyCheck(P, A.result(), 0.9, now); }
    }
    assert.ok(checks >= 5, 'bilans ' + checks); assert.ok(maxDue < 150, 'révisions dues ' + maxDue);
    assert.ok(Math.abs(P.lv.vocab - truth) < 0.7, `parti de ${start}, vrai ${truth}, estimé ${P.lv.vocab.toFixed(2)}`);
    assert.ok(Object.keys(P.cards).length > 250, 'mots ' + Object.keys(P.cards).length);
  }
});
test('correction tolérante mais juste', () => {
  const ix = load();
  assert.equal(E.checkTyped('schedul', 'schedule'), 'near'); assert.equal(E.checkTyped('to greet', 'to greet'), 'ok'); assert.equal(E.checkTyped('greet', 'to greet'), 'ok');
  assert.equal(E.checkTyped("I'm afraid I cannot come", ["I'm afraid I can't come"]), 'ok'); assert.equal(E.checkTyped('cat', 'cut'), 'no'); assert.equal(E.checkTyped('', 'cut'), 'no');
  assert.equal(E.checkTyped('i have lost my wallet', ["I've lost my wallet"]), 'ok');
  assert.ok(E.isSynonym('couch', { id: 'q', fr: 'canapé' }, ix));
  const m = E.matchSpoken('the meeting as been postponed', 'The meeting has been postponed.'); assert.ok(m.score >= 0.8);
});
test('distracteurs distincts et jamais synonymes, sur tout le corpus', () => {
  const ix = load(), rnd = seeded(5);
  for (const w of ix.all) { const d = E.distractors(w, ix, 3, rnd); assert.equal(d.length, 3, w.id); assert.equal(new Set([w.fr, ...d.map(x => x.fr)]).size, 4, w.id); }
});
test('le code de Claude est borné et vérifié', () => {
  const ix = load(), P = E.newProfile('x'); P.lv.vocab = 2;
  const r = E.applyClaude(P, ix, 'Voici : ```\nAISANCE{"adj":{"vocab":9,"grammar":"x"},"g":["g12","zzz"],"t":["reunions","nope"],"words":[["to nail it","assurer {bien}","You nailed it!","Tu as assuré !"],["x"]],"note":"Bravo"}\n``` fin', T0);
  assert.equal(P.lv.vocab, 2.5); assert.deepEqual(r.g, ['g12']); assert.deepEqual(r.t, ['reunions']); assert.equal(r.words, 1); assert.ok(ix.byId.has('perso:to-nail-it'));
  assert.throws(() => E.applyClaude(P, ix, 'rien', T0)); assert.throws(() => E.applyClaude(P, ix, 'AISANCE{"adj":', T0));
});
test('les réponses de conversation sont lues, même abîmées ou en cours d\'écriture', () => {
  const r = E.parseTalk('SAY: Oh nice! What did you cook?\nTR: Oh super ! Qu\'as-tu cuisiné ?\nFIX: I have cook yesterday => I cooked yesterday || prétérit avec yesterday\nFIX: "I am agree" → "I agree" || agree est un verbe\nFIX: same => same || rien\nBETTER: I made dinner yesterday.\nWORD: a stew | un ragoût | We had a stew. | On a mangé un ragoût.\nWORD: vide');
  assert.equal(r.say, 'Oh nice! What did you cook?'); assert.equal(r.fixes.length, 2); assert.deepEqual(r.fixes[1], { a: 'I am agree', b: 'I agree', w: 'agree est un verbe' }); assert.equal(r.words.length, 1); assert.equal(r.better, 'I made dinner yesterday.');
  assert.equal(E.parseTalk('SA').say, ''); assert.equal(E.parseTalk('SAY: Hel').say, 'Hel'); assert.equal(E.parseTalk('Just plain text').say, 'Just plain text'); assert.equal(E.parseTalk('**SAY:** Hi').say, 'Hi'); assert.equal(E.parseTalk('HELP: Well, I… | Eh bien, je…').help[0][1], 'Eh bien, je…');
});
test('les phrases corrigées reviennent, s\'espacent et finissent acquises', () => {
  const P = E.newProfile('T'); let now = T0; E.addFix(P, { a: 'I am agree', b: 'I agree', w: '' }, now); E.addFix(P, { a: 'I\'m agree', b: 'I agree.', w: '' }, now);
  assert.equal(P.fixes.length, 1); assert.equal(E.dueFixes(P, now).length, 0); let seen = 0; for (let d = 0; d < 60; d++) { now += E.DAY; for (const x of E.dueFixes(P, now)) { seen++; E.gradeFix(x, true, now); } }
  assert.equal(seen, 4); E.gradeFix(P.fixes[0], false, now); assert.equal(E.dueFixes(P, now + 2 * E.DAY).length, 1);
});
test('le niveau et les corrections passent d\'une version de l\'app à l\'autre', () => {
  const ix = load(), P = E.newProfile('A'); P.lv = { vocab: 2.54, grammar: 6, listen: 0.3, speak: 1.8 }; assert.deepEqual(E.levelsFromHash(E.talkHash(P)), { vocab: 2.5, grammar: 6, listen: 0.3, speak: 1.8 });
  for (const h of ['', '#parler', '#parler-1-2-3', '#parler-x-1-1-1']) assert.equal(E.levelsFromHash(h), null);
  const code = E.talkCode({ words: [['a gizmo', 'un bidule', 'Nice gizmo.', 'Joli bidule.']], fixes: [{ a: 'I am agree', b: 'I agree', w: 'verbe {agree}' }] }), B = E.newProfile('B'), r = E.applyClaude(B, ix, 'Voici ' + code, T0);
  assert.equal(r.words, 1); assert.equal(r.fixes, 1); assert.equal(B.fixes[0].w, 'verbe {agree}'); assert.deepEqual(r.adj, {});
});
test('la séance à écouter mélange révisions et nouveautés, et tient dans la durée', () => {
  const ix = load(), P = E.newProfile('T'), rnd = seeded(7); for (const k in P.lv) P.lv[k] = 2; const W = E.newWords(P, ix, 40, T0, { rnd }); W.forEach((w, i) => { E.recordWord(P, w, 3, 'enfr', T0 - 9 * E.DAY); if (i % 2) P.cards[w.id].u = T0 + 5 * E.DAY; });
  const it = E.planAudio(P, ix, T0, 10, w => w.th !== 'perso', rnd); assert.ok(it.length >= 20 && it.length <= 28, String(it.length)); assert.ok(it.some(x => x.fresh) && it.filter(x => x.due).length >= 12); assert.equal(new Set(it.map(x => x.w.id)).size, it.length); assert.ok(it.every(x => x.w.ex && x.w.exfr));
  const ms = it.map(x => ({ w: 1300, en: 2400, fr: 2900, fresh: !!x.fresh })), cues = { intro: 6000, new: 2500, again: 2500, end: 1800 };
  for (const [m, g] of [[5, 0.9], [10, 1.3], [20, 2]]) {
    const s = E.audioScript(ms, cues, m, g); assert.ok(s.ms <= m * 6e4 + 9e4 && s.ms >= Math.min(m, 9) * 6e4 * 0.8, `${m} min -> ${(s.ms / 6e4).toFixed(1)}`);
    let t = 0; for (const x of s.segs) { assert.equal(x.t, t); t += x.d; if (/gap|say|rep/.test(x.k)) assert.equal(x.d % 24, 0); } assert.equal(t, s.ms); assert.equal(s.segs.at(-2).c, 'end');
    s.segs.forEach((x, j) => { if (x.k === 'say') { assert.equal(x.v, 0); assert.equal(s.segs[j + 1].k, 'en'); assert.ok(x.d > 2400); } }); for (let i = 0; i < s.used; i++) assert.ok(s.segs.some(x => x.i === i && x.k === 'say'), 'chaque phrase est demandée au moins une fois');
  }
  const none = E.planAudio(E.newProfile('N'), ix, T0, 10, w => w.th !== 'perso', rnd); assert.ok(none.length >= 4 && none.every(x => x.fresh));
});
test('la fin d\'écoute règle les révisions sans rien inventer', () => {
  const ix = load(), P = E.newProfile('T'), [a, b, c, d] = ix.all.filter(w => w.ex); for (const w of [a, b, c]) E.recordWord(P, w, 3, 'enfr', T0 - 9 * E.DAY); P.cards[c.id].u = T0 + 9 * E.DAY; const u = P.cards[c.id].u;
  const n = E.closeAudio(P, [{ w: a, due: true }, { w: b, due: true }, { w: c }, { w: d, fresh: true }], new Set([b.id]), T0); assert.equal(n, 3); assert.ok(P.cards[a.id].u > T0 + E.DAY); assert.ok(P.cards[b.id].u < P.cards[a.id].u); assert.equal(P.cards[c.id].u, u); assert.ok(P.cards[d.id]); assert.equal(P.listens, 1);
});
test('une préparation réutilise les mots connus de l\'app et passe d\'une version à l\'autre', () => {
  const ix = load(), P = E.newProfile('A'), size = ix.all.length, d = E.parsePrep('Voici :\nTITLE: Dîner entre amis\nSCENE: You are Sam.\n**WORD:** to greet | saluer | Greet them. | Salue-les.\nWORD: a potluck | un repas partagé | It is a potluck. | C\'est un repas partagé.\nWORD: vide\nLINE: Can I bring anything? | Je peux apporter quelque chose ?\nASK: How do you know Sam? | Comment connais-tu Sam ?\nASK: How do');
  assert.deepEqual([d.words.length, d.lines.length, d.asks.length], [2, 1, 1]); const x = E.addPrep(P, ix, d, T0); assert.equal(x.ids.length, 3); assert.equal(P.custom.length, 2); assert.ok(!ix.byId.get(x.ids[0]).id.startsWith('perso')); assert.equal(E.prepTodo(P, ix, x).length, 3); assert.equal(ix.all.length, size + 2);
  E.recordWord(P, ix.byId.get(x.ids[1]), 3, 'enfr', T0); assert.equal(E.prepTodo(P, ix, x).length, 2); const code = E.prepCode(ix, x), ix2 = load(), B = E.newProfile('B'), r = E.applyClaude(B, ix2, 'Code : ' + code, T0); assert.equal(r.prep.title, 'Dîner entre amis'); assert.equal(r.prep.ids.length, 3); assert.equal(r.prep.asks.length, 1); assert.equal(B.history.length, 0);
  assert.equal(E.addPrep(P, ix, { words: 'x', lines: [null, ['a']] }, T0), null); assert.throws(() => E.applyClaude(B, ix2, 'rien', T0));
});
