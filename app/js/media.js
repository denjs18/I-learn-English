// Voix enregistrées (paquets MP3 par thème), voix du téléphone en secours, micro.
let A = null, IX = null; const packs = new Map(); const el = new Audio(); el.preload = 'auto';
export const canHear = () => 'speechSynthesis' in window || !!A;
export async function initAudio(ix) {
  IX = ix; try { const r = await fetch('data/audio.json'); if (r.ok) A = await r.json(); } catch { }
  if ('speechSynthesis' in window) { try { speechSynthesis.getVoices(); } catch { } }
}
/** À appeler au premier toucher : débloque le son sur iPhone. */
export function unlock() { if (unlock.done) return; unlock.done = true; el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; el.play().catch(() => { }); }
const file = n => 'audio/' + n;
async function pack(n) { if (!packs.has(n)) packs.set(n, fetch(file(n)).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(x => { packs.delete(n); throw x; })); if (packs.size > 14) packs.delete(packs.keys().next().value); return packs.get(n); }
function clipOfWord(w, ex) {
  const t = A?.w[w.th]; if (!t) return null; const i = IX.themeById.get(w.th).list.indexOf(w), c = Math.floor(i / 60), k = (i % 60) * 2 + (ex ? 1 : 0), p = t[c]; if (!p || !p.l[k]) return null;
  let off = 0; for (let j = 0; j < k; j++) off += p.l[j]; return [p.f, off, p.l[k]];
}
const clipOfText = (v, t) => { const s = A?.s[v + '|' + t]; return s ? [A.sf[s[0]], s[1], s[2]] : null; };
let token = 0, urlNow;
async function playClip(c, speed) {
  const my = ++token, buf = await pack(c[0]); if (my !== token) return false;
  if (urlNow) URL.revokeObjectURL(urlNow); urlNow = URL.createObjectURL(new Blob([buf.slice(c[1], c[1] + c[2])], { type: 'audio/mpeg' }));
  el.src = urlNow; el.playbackRate = speed; el.preservesPitch = true;
  return new Promise((ok, no) => { el.onended = () => ok(true); el.onerror = no; el.onpause = () => { if (my !== token) ok(false); }; el.play().catch(no); });
}
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/;
/** La meilleure voix anglaise du téléphone : les voix fantaisie d'Apple sont écartées. */
function bestVoice(want) {
  const s = v => (v.lang.replace('_', '-') === want ? 4 : 0) + (/premium|enhanced|natural|neural/i.test(v.name + v.voiceURI) ? 3 : 0) + (/Samantha|Ava|Zoe|Evan|Nathan|Daniel|Kate|Serena|Google/.test(v.name) ? 1 : 0) - (NOVELTY.test(v.name) ? 9 : 0);
  return speechSynthesis.getVoices().filter(v => v.lang.startsWith('en')).sort((a, b) => s(b) - s(a))[0] || null;
}
/** iPhone n'autorise la voix qu'après un toucher : on l'ouvre au moment de l'envoi. */
export function unlockVoice() { if (unlockVoice.done || !('speechSynthesis' in window)) return; unlockVoice.done = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { } }
export async function sayLong(text, british = false) { stop(); for (const p of text.match(/[^.!?]+[.!?]*["”']?\s*/g) || [text]) if (p.trim() && !await synth(p.trim(), british, 1, true)) return; }
function synth(text, british, speed, chain = false) {
  return new Promise(ok => {
    if (!('speechSynthesis' in window)) return ok(false); const my = ++token; if (!chain) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\(.*?\)/g, '')), want = british ? 'en-GB' : 'en-US';
    u.lang = want; u.voice = bestVoice(want); u.rate = speed * 0.95; u.onend = u.onerror = () => ok(my === token); speechSynthesis.speak(u); setTimeout(() => ok(false), 15000);
  });
}
// ---- Piste du mode écouteurs ----
/** Trame MP3 muette (24 ms, même format que les voix) : les silences font partie de la piste, l'iPhone verrouillé ne la coupe donc pas. */
const HUSH = new Uint8Array(96); HUSH.set([0xff, 0xf3, 0x44, 0xc4]);
const msOf = bytes => bytes / 4;                                      // 32 kbit/s : 4 octets par milliseconde
function clipFr(w) { const t = A?.f?.[w.th]; if (!t) return null; const i = IX.themeById.get(w.th).list.indexOf(w), p = t[Math.floor(i / 60)], k = i % 60; if (!p?.l[k]) return null; let off = 0; for (let j = 0; j < k; j++) off += p.l[j]; return [p.f, off, p.l[k]]; }
const trio = w => [clipOfWord(w, false), clipOfWord(w, true), clipFr(w)];
export const canTrack = w => trio(w).every(Boolean);
const frPacks = () => A?.f ? [...Object.values(A.f).flat().map(p => p.f), A.x.f] : [];
/** Seulement les octets utiles : quelques phrases ne doivent pas coûter des dizaines de Mo en 4G. */
async function bytes([f, off, len]) {
  const cut = b => { if (b.byteLength < off + len) throw 0; return new Uint8Array(b.slice(off, off + len)); }; if (packs.has(f)) return cut(await packs.get(f));
  try { const hit = await caches.match(new URL(file(f), location.href).pathname); if (hit) return cut(await hit.arrayBuffer()); } catch { }
  const r = await fetch(file(f), { headers: { Range: `bytes=${off}-${off + len - 1}` } }); if (!r.ok) throw 0; const b = await r.arrayBuffer(); if (r.status === 206) { if (b.byteLength !== len) throw 0; return new Uint8Array(b); } packs.set(f, Promise.resolve(b)); return cut(b);
}
/** Rassemble les voix d'une séance : { items gardés, ms, cues, blob(segs) }. Une voix absente écarte sa phrase, pas la séance. */
export async function gather(items, on = () => { }) {
  const got = new Array(items.length), todo = items.map((it, i) => [i, trio(it.w)]); let n = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { for (let j; j = todo.shift();) { try { got[j[0]] = await Promise.all(j[1].map(bytes)); } catch { } on(++n / items.length); } }));
  const cueB = {}; if (A?.x) { let off = 0; await Promise.all(Object.entries(A.x.l).map(async ([k, l]) => { const c = [A.x.f, off, l]; off += l; if (l) try { cueB[k] = await bytes(c); } catch { } })); }
  const keep = items.map((it, i) => i).filter(i => got[i]), B = keep.map(i => got[i]);
  return { items: keep.map(i => items[i]), ms: keep.map((i, k) => ({ w: msOf(B[k][0].length), en: msOf(B[k][1].length), fr: msOf(B[k][2].length), fresh: !!items[i].fresh })), cues: Object.fromEntries(Object.entries(cueB).map(([k, b]) => [k, msOf(b.length)])),
    blob: segs => new Blob(segs.flatMap(s => s.k === 'cue' ? [cueB[s.c]] : s.k === 'word' ? [B[s.i][0]] : s.k === 'en' ? [B[s.i][1]] : s.k === 'fr' ? [B[s.i][2]] : Array(Math.round(s.d / 24)).fill(HUSH)), { type: 'audio/mpeg' }) };
}
let track = null; export const isTrack = () => !!track;
/** Joue une piste avec les commandes de l'écran verrouillé. on : { time(ms), state(joue), end(), prev(), next() } */
export function playTrack(blob, on) {
  stop(); const url = URL.createObjectURL(blob), ms = navigator.mediaSession, set = (a, f) => { try { ms?.setActionHandler(a, f); } catch { } }; let over = false;
  const my = track = { at: () => el.currentTime * 1000, seek: t => { el.currentTime = Math.max(0, t / 1000); }, play: () => el.play().then(() => true, () => false), pause: () => el.pause(), paused: () => el.paused,
    label: (title, artist) => { try { ms.metadata = new MediaMetadata({ title, artist, album: 'Aisance', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] }); } catch { } },
    close: () => { if (over) return; over = true; if (track === my) track = null; el.onended = el.onerror = el.onpause = el.onplay = el.ontimeupdate = null; el.pause(); URL.revokeObjectURL(url); for (const a of ['play', 'pause', 'previoustrack', 'nexttrack']) set(a, null); try { ms.metadata = null; } catch { } } };
  el.src = url; el.playbackRate = 1; el.onended = () => on.end(); el.onerror = () => on.end(true); el.onpause = () => on.state(false); el.onplay = () => on.state(true); el.ontimeupdate = () => on.time(my.at());
  set('play', () => my.play()); set('pause', () => my.pause()); set('previoustrack', () => on.prev()); set('nexttrack', () => on.next()); return my;
}
export function stop() { track?.close(); token++; el.pause(); try { speechSynthesis.cancel(); } catch { } }
export async function sayWord(w, ex = false, speed = 1) { stop(); const c = clipOfWord(w, ex); try { if (c) return await playClip(c, speed); } catch (x) { if (x?.name === 'NotAllowedError') return false; } return synth(ex ? w.ex : w.en, false, speed); }
export async function sayText(voice, text, speed = 1) { stop(); const c = clipOfText(voice, text); try { if (c) return await playClip(c, speed); } catch (x) { if (x?.name === 'NotAllowedError') return false; } return synth(text, voice?.[0] === 'b', speed); }
export const allPacks = () => A ? [...Object.values(A.w).flat().map(p => p.f), ...A.sf] : [];
export async function downloadAll(on, fr = false) { const L = fr ? [...new Set([...allPacks(), ...frPacks()])] : allPacks(); let i = 0, bad = 0; for (const f of L) { try { const r = await fetch(file(f)); if (!r.ok) throw 0; await r.arrayBuffer(); } catch { bad++; } on(++i / L.length); } return bad; }

// ---- Micro ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let srOff = false;
export const canRecognise = () => !!SR && !srOff; let live;
/** Rend {heard:[…]} ou {error}. Après un refus ou un échec répété, on bascule sur l'auto-évaluation. */
export function listenOnce({ lang = 'en-US', max = 9000, onPartial } = {}) {
  stop(); live?.abort(); return new Promise(ok => {
    if (!canRecognise()) return ok({ error: 'absent' }); const r = live = new SR(); let best = [], done = false;
    r.lang = lang; r.interimResults = true; r.maxAlternatives = 4; r.continuous = false; const end = x => { if (!done) { done = true; clearTimeout(t); ok(x); } };
    r.onresult = v => { const last = v.results[v.results.length - 1]; best = [...last].map((_, k) => [...v.results].map(q => (q[k] || q[0]).transcript).join(' ')); onPartial?.(best[0]); if (last.isFinal) end({ heard: best }); };
    r.onerror = v => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(v.error)) srOff = true; end(best.length ? { heard: best } : { error: v.error }); };
    r.onend = () => { if (!best.length) { listenOnce.miss = (listenOnce.miss || 0) + 1; if (listenOnce.miss >= 3) srOff = true; } else listenOnce.miss = 0; end(best.length ? { heard: best } : { error: 'no-speech' }); };
    const t = setTimeout(() => { try { r.stop(); } catch { } setTimeout(() => end(best.length ? { heard: best } : { error: 'timeout' }), 900); }, max);
    try { r.start(); } catch { end({ error: 'start' }); }
  });
}
/** Dictée longue : on parle aussi longtemps qu'on veut, jusqu'à .stop(). */
export function dictate({ lang = 'en-US', onPartial } = {}) {
  stop(); live?.abort(); const r = live = new SR(); let text = '', over = false, res; const done = new Promise(ok => res = ok), end = x => { if (!over) { over = true; res(text ? { text } : x); } };
  r.lang = lang; r.interimResults = true; r.continuous = true; r.onresult = v => { text = [...v.results].map(q => q[0].transcript.trim()).join(' ').trim(); onPartial?.(text); };
  r.onerror = v => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(v.error)) srOff = true; end({ error: v.error }); }; r.onend = () => end({ error: 'no-speech' });
  try { r.start(); } catch { end({ error: 'start' }); } return { done, stop: () => { try { r.stop(); } catch { } setTimeout(() => end({ error: 'aborted' }), 1500); } };
}
export const stopListening = () => { try { live?.stop(); } catch { } };
/** S'enregistrer puis se réécouter (quand la reconnaissance vocale n'est pas disponible). */
export async function recorder() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return null;
  try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }), m = new MediaRecorder(s), ch = []; m.ondataavailable = v => ch.push(v.data); m.start();
    return { stop: () => new Promise(ok => { m.onstop = () => { s.getTracks().forEach(t => t.stop()); ok(URL.createObjectURL(new Blob(ch, { type: m.mimeType }))); }; m.stop(); }) }; } catch { return null; }
}
export function playUrl(u) { stop(); el.src = u; el.playbackRate = 1; el.play().catch(() => { }); }
