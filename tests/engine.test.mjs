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
