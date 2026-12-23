"""Règles partagées : quel texte est dit par quelle voix, et sous quel nom de fichier."""
import glob, hashlib, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORD_POOL = ["af_heart", "bf_emma", "am_michael", "bm_george"]
SENT_POOL = ["bf_emma", "af_heart", "bm_george", "am_michael", "af_bella", "bm_fable", "am_fenrir", "bf_isabella"]

FR = "ff_siwis"
# Consignes du mode écouteurs.
CUES = {"intro": "Écoute la phrase en français, puis dis-la en anglais dans le silence. La bonne version arrive juste après.",
        "new": "Une phrase nouvelle. Écoute et répète.", "again": "On reprend les mêmes phrases, un peu plus vite.", "end": "C'est terminé. Bien joué."}

def digest(s): return hashlib.sha1(s.encode("utf-8")).hexdigest()
def pick(text, pool): return pool[int(digest(text)[:6], 16) % len(pool)]
def key(voice, text): return digest(voice + "|" + text)[:12]

def vocab_lines():
    for f in sorted(glob.glob(os.path.join(ROOT, "content/vocab/*.txt"))):
        theme = None
        for raw in open(f, encoding="utf-8"):
            line = raw.strip()
            if not line: continue
            if line.startswith("# "): theme = line[2:].split("|")[0]; continue
            p = line.split("|")
            yield theme, p

def jobs():
    """(clé, voix, texte) pour tout le contenu parlé, sans doublon, dans l'ordre d'utilité."""
    seen = set()
    def add(voice, text):
        k = key(voice, text)
        if k not in seen:
            seen.add(k); return [(k, voice, text)]
        return []
    out = []
    for _, p in vocab_lines(): out += add(pick(p[0], WORD_POOL), p[0])
    extra = os.path.join(ROOT, "content/spoken.tsv")
    if os.path.exists(extra):
        for line in open(extra, encoding="utf-8"):
            v, t = line.rstrip("\n").split("\t"); out += add(v, t)
    for _, p in vocab_lines():
        if len(p) > 3 and p[3]: out += add(pick(p[3], SENT_POOL), p[3])
    # Mode écouteurs : les phrases traduites, dites en français.
    for t in CUES.values(): out += add(FR, t)
    for _, p in vocab_lines():
        if len(p) > 4 and p[3] and p[4]: out += add(FR, p[4])
    return out
