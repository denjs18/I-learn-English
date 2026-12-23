"""Assemble les voix : un MP3 par paquet de 60 mots (mot, exemple, mot, exemple…) + app/data/audio.json.
usage : python tools/pack.py <dossier_cache> ; les voix absentes ont une longueur nulle (l'app utilise alors la voix du téléphone)."""
import glob, hashlib, json, os, sys
from voicelib import CUES, FR, ROOT, SENT_POOL, WORD_POOL, key, pick, vocab_lines
cache = sys.argv[1]; out = os.path.join(ROOT, "app/audio"); os.makedirs(out, exist_ok=True)
for f in glob.glob(out + "/*.mp3"): os.remove(f)
miss = total = 0
def clip(voice, text):
    global miss, total
    if not text: return b""
    total += 1; p = f"{cache}/{key(voice, text)}.mp3"
    b = open(p, "rb").read() if os.path.exists(p) else b""
    if not b: miss += 1
    return b
def write(name, clips):
    data = b"".join(clips); n = f"{name}.{hashlib.sha1(data).hexdigest()[:8]}.mp3"
    open(f"{out}/{n}", "wb").write(data); return n
themes = {}
for th, p in vocab_lines(): themes.setdefault(th, []).append(p)
W = {}
for th, L in themes.items():
    W[th] = []
    for i in range(0, len(L), 60):
        c = [x for p in L[i:i+60] for x in (clip(pick(p[0], WORD_POOL), p[0]), clip(pick(p[3], SENT_POOL), p[3]))]
        W[th].append({"f": write(f"w-{th}-{i//60}", c), "l": [len(x) for x in c]})
# Mode écouteurs : traductions dites en français, dans des paquets à part (rien ne change pour qui ne s'en sert pas).
F = {}
for th, L in themes.items():
    F[th] = []
    for i in range(0, len(L), 60):
        c = [clip(FR, p[4] if p[3] and p[4] else "") for p in L[i:i+60]]
        F[th].append({"f": write(f"f-{th}-{i//60}", c), "l": [len(x) for x in c]})
c = [clip(FR, t) for t in CUES.values()]
X = {"f": write("f-consignes", c), "l": dict(zip(CUES, map(len, c)))}
S, SF = {}, []; sp = [l.rstrip("\n").split("\t") for l in open(os.path.join(ROOT, "content/spoken.tsv"), encoding="utf-8")]
for i in range(0, len(sp), 60):
    off, c = 0, [clip(v, t) for v, t in sp[i:i+60]]
    for (v, t), b in zip(sp[i:i+60], c):
        if b: S[f"{v}|{t}"] = [len(SF), off, len(b)]
        off += len(b)
    SF.append(write(f"s-{i//60}", c))
json.dump({"w": W, "s": S, "sf": SF, "f": F, "x": X}, open(os.path.join(ROOT, "app/data/audio.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
size = sum(os.path.getsize(f) for f in glob.glob(out + "/*.mp3")) / 1e6
print(f"{total - miss}/{total} voix, {len(glob.glob(out + '/*.mp3'))} paquets, {size:.1f} Mo")
