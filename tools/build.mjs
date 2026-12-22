// Transforme content/*.txt en app/data/content.json, et liste les textes à dire dans content/spoken.tsv.
// usage : node tools/build.mjs   — échoue si le contenu est incohérent.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(R, 'content', f), 'utf8');
const errors = [], LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const err = (...a) => errors.push(a.join(' '));
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const irregular = read('irreguliers.txt').trim().split('\n').map(l => l.split('|'));
const irr = {}; for (const [b, p, pp] of irregular) irr[b] = [...p.split('/'), ...pp.split('/')].map(x => x.replace(/\(.*?\)/g, '').trim());
Object.assign(irr, { sew: ['sewn'], undergo: ['underwent'], overcome: ['overcame'], bind: ['bound'], bet: ['bet'], spin: ['spun'], strive: ['strove'], mislead: ['misled'], overhear: ['overheard'], oversleep: ['overslept'], shrink: ['shrank'], misunderstand: ['misunderstood'], overtake: ['overtook'], be: ['am', 'is', 'are', "i'm", "you're", "he's", "she's", "it's", "we're", "they're", 'was', 'were', 'been', 'being'] });
const forms = w => {
  const f = new Set([w, w + 's', w + 'es', w + 'ed', w + 'd', w + 'ing', w + "'s", ...(irr[w] || [])]);
  if (w.endsWith('e')) f.add(w.slice(0, -1) + 'ing');
  if (w.endsWith('ie')) f.add(w.slice(0, -2) + 'ying');
  if (w.endsWith('y')) { f.add(w.slice(0, -1) + 'ies'); f.add(w.slice(0, -1) + 'ied'); }
  if (w.endsWith('f')) f.add(w.slice(0, -1) + 'ves'); if (w.endsWith('fe')) f.add(w.slice(0, -2) + 'ves');
  if (/[aeiou][bdglmnprt]$/.test(w)) { f.add(w + w.at(-1) + 'ed'); f.add(w + w.at(-1) + 'ing'); }
  return f;
};
// position du mot dans l'exemple -> texte à trou
function cloze(en, ex) {
  if (!ex) return null;
  let core = en.replace(/\s*\(.*?\)/g, '').replace(/[?!.]+$/, '').toLowerCase().replace(/^to /, '');
  core = core.replace(/\b(someone|something)('s)?\b/g, '').replace(/^be /, m => m).trim();
  const toks = [...ex.matchAll(/[A-Za-zÀ-ÿ0-9'’-]+/g)].map(m => ({ w: m[0].toLowerCase().replace('’', "'"), i: m.index, e: m.index + m[0].length }));
  const ws = core.split(/\s+/).map(w => w.replace(/[,]/g, ''));
  for (let s = 0; s + ws.length <= toks.length; s++)
    if (ws.every((w, k) => toks[s + k].w === w || forms(w).has(toks[s + k].w))) return [toks[s].i, toks[s + ws.length - 1].e];
  const main = ws[0] === 'be' && ws[1] ? ws.slice(1) : null; // to be fed up -> « fed up »
  if (main) for (let s = 0; s + main.length <= toks.length; s++)
    if (main.every((w, k) => toks[s + k].w === w || forms(w).has(toks[s + k].w))) return [toks[s].i, toks[s + main.length - 1].e];
  return null;
}
const themes = [], ids = new Set(); let noCloze = 0, noEx = 0, n = 0;
for (const f of fs.readdirSync(path.join(R, 'content/vocab')).sort()) {
  let t;
  for (const [k, line] of read('vocab/' + f).split('\n').entries()) {
    if (!line.trim()) continue;
    if (line.startsWith('# ')) { const [id, title, domain] = line.slice(2).split('|'); t = { id, title, domain, words: [] }; themes.push(t); continue; }
    const p = line.split('|'); if (p.length !== 5) { err(f, k + 1, 'colonnes:', line); continue; }
    const [en, fr, lv, ex, exfr] = p; if (!LV.includes(lv)) err(f, k + 1, 'niveau', lv);
    let id = t.id + ':' + slug(en); if (ids.has(id)) { err(f, k + 1, 'doublon', id); continue; } ids.add(id);
    const c = cloze(en, ex); if (ex && !c) noCloze++; if (!ex) noEx++; n++;
    t.words.push([slug(en), en, fr, LV.indexOf(lv), ex, exfr, ...(c || [])]);
  }
}
const spoken = [], say = (v, t) => { spoken.push(v + '\t' + t); return [v, t]; };
const V = ['bf_emma', 'af_heart', 'bm_george', 'am_michael'];
const grammar = [];
for (const line of read('grammar.txt').split('\n')) {
  if (!line.trim()) continue; const c = line[0], rest = line.slice(2);
  if (c === '@') { const [id, lv, title] = rest.split('|'); grammar.push({ id, lv: LV.indexOf(lv), title, notes: [], items: [] }); continue; }
  const g = grammar.at(-1);
  if (c === '>') g.notes.push(rest);
  else if (c === 'q') { const [q, ...o] = rest.split('|'); if (o.length !== 4 || new Set(o).size !== 4) err('grammaire', g.id, q); g.items.push({ k: 'q', q, o }); }
  else if (c === 'o') { const [fr, en] = rest.split('|'); g.items.push({ k: 'o', fr, en, v: say(V[g.items.length % 4], en)[0] }); }
  else if (c === 'f') { const [fr, en] = rest.split('|'); const a = en.split(';'); g.items.push({ k: 'f', fr, a, v: say(V[g.items.length % 4], a[0])[0] }); }
}
const dialogues = [];
for (const line of read('dialogues.txt').split('\n')) {
  if (!line.trim()) continue;
  if (line[0] === '@') { const [id, lv, title, theme, v] = line.slice(2).split('|'); const [a, b] = v.split(','); dialogues.push({ id, lv: LV.indexOf(lv), title, theme, voices: { A: a, B: b }, lines: [], q: [] }); if (!themes.some(t => t.id === theme)) err('dialogue', id, 'thème', theme); }
  else if (line[0] === '?') dialogues.at(-1).q.push(line.slice(2).split('|'));
  else { const d = dialogues.at(-1), who = line[0], [en, fr] = line.slice(3).split('|'); if (!fr) err('dialogue', d.id, line); d.lines.push([who, en, fr]); say(d.voices[who], en); }
}
const texts = [];
for (const line of read('textes.txt').split('\n')) {
  if (!line.trim()) continue;
  if (line[0] === '@') { const [id, lv, title, theme, voice] = line.slice(2).split('|'); texts.push({ id, lv: LV.indexOf(lv), title, theme, voice, s: [], q: [] }); if (!themes.some(t => t.id === theme)) err('texte', id, 'thème', theme); }
  else if (line[0] === '?') texts.at(-1).q.push(line.slice(2).split('|'));
  else { const t = texts.at(-1); t.s = line.match(/[^.!?]+[.!?]+["”]?\s*/g).map(x => x.trim()); if (t.s.join(' ') !== line.trim()) err('texte', t.id, 'découpage'); t.s.forEach(x => say(t.voice, x)); }
}
const sounds = [];
for (const line of read('sons.txt').split('\n')) {
  if (!line.trim()) continue;
  if (line[0] === '@') { const [id, lv, title] = line.slice(2).split('|'); sounds.push({ id, lv: LV.indexOf(lv), title, notes: [], pairs: [], s: [] }); }
  else if (line[0] === '>') sounds.at(-1).notes.push(line.slice(2));
  else if (line[0] === '*') { const s = sounds.at(-1); const v = V[s.s.length % 4]; s.s.push([v, line.slice(2)]); say(v, line.slice(2)); }
  else line.split(';').forEach((p, i) => { const v = i % 2 ? 'bm_george' : 'bf_emma', [a, b] = p.split('|'); sounds.at(-1).pairs.push([v, a, b]); say(v, a); say(v, b); });
}
const topics = [];
for (const line of read('sujets.txt').split('\n')) {
  if (!line.trim()) continue;
  if (line[0] === '@') { const [id, lv, title, theme] = line.slice(2).split('|'); topics.push({ id, lv: LV.indexOf(lv), title, theme, q: [], p: [] }); if (!themes.some(t => t.id === theme)) err('sujet', id, theme); }
  else if (line[0] === '?') { topics.at(-1).q.push(line.slice(2)); say('bf_emma', line.slice(2)); }
  else topics.at(-1).p.push(line.slice(2).split('|'));
}
for (const v of irregular) { const f = x => x.split('/')[0].replace(/\(.*?\)/g, '').trim(); say('bf_emma', v[0] === 'read' ? 'read, red, red' : [f(v[0]), f(v[1]), f(v[2])].join(', ')); }
for (const [k, L] of [['dialogue', dialogues], ['texte', texts]]) for (const d of L) for (const q of d.q) if (q.length !== 4) err(k, d.id, 'question', q);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
fs.mkdirSync(path.join(R, 'app/data'), { recursive: true });
fs.writeFileSync(path.join(R, 'content/spoken.tsv'), [...new Set(spoken)].join('\n') + '\n');
fs.writeFileSync(path.join(R, 'app/data/content.json'), JSON.stringify({ themes, grammar, dialogues, texts, sounds, topics, irregular: irregular.map(v => [...v.slice(0, 4), LV.indexOf(v[4])]) }));
const per = LV.map((l, i) => l + ':' + themes.reduce((s, t) => s + t.words.filter(w => w[3] === i).length, 0)).join(' ');
console.log(`${n} mots, ${themes.length} thèmes, ${per}\nsans exemple ${noEx}, sans trou ${noCloze}, phrases parlées ${new Set(spoken).size}, ${(fs.statSync(path.join(R, 'app/data/content.json')).size / 1024) | 0} Ko`);
if (process.argv[2] === '-v') for (const t of themes) for (const w of t.words) if (w[4] && w.length < 8) console.log(w[1], '|', w[4]);
