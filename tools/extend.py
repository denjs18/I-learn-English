"""Construit content/vocab/2*-courants-*.txt : mots fréquents (traductions maison) + phrase bilingue Tatoeba.
La phrase n'est retenue que si sa version française contient l'une des traductions choisies.
usage : python -I tools/extend.py <dossier_data>  (cefrj.csv, oct.csv, tat/fra.txt)"""
import csv, os, re, sys, unicodedata, collections
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = sys.argv[1]
norm = lambda s: unicodedata.normalize("NFD", s.lower().replace("œ", "oe").replace("’", "'")).encode("ascii", "ignore").decode()
order = "A1 A2 B1 B2 C1 C2".split()
lev = {}
for f in ("cefrj.csv", "oct.csv"):
    for r in csv.DictReader(open(f"{D}/{f}", encoding="utf-8")):
        for w in r["headword"].lower().split("/"):
            for k in ((w, r["pos"][:3]), (w, "*")):
                if k not in lev or order.index(r["CEFR"]) < order.index(lev[k]): lev[k] = r["CEFR"]
BAD = re.compile(r"\b(rape|sex|sexy|suicid|nude|naked|breast|kill|murder|die|died|dead|bastard|shit|fuck|ass|damn|bitch|slut|whore|penis|hitler|nazi|jew|muslim|islam|christ|negro|black people|virgin|drunk|cocaine|heroin|hang|corpse|hell|stupid|idiot|fat|ugly|god|allah|trump|obama|israel|palestin|abort|gay|slave|gun|shot|shoot|bomb|terror)", re.I)
IRR = {"begin":"began begun","blow":"blew blown","buy":"bought","eat":"ate eaten","feel":"felt","hear":"heard","see":"saw seen","sell":"sold","sit":"sat","sleep":"slept","spend":"spent","write":"wrote written","pay":"paid","drink":"drank drunk","bend":"bent","forbid":"forbidden","freeze":"froze frozen","shine":"shone","fight":"fought","fly":"flew flown","lead":"led","shake":"shook shaken","forgive":"forgave forgiven","hang":"hung","lay":"laid","mislead":"misled","overcome":"overcame","seize":"seized","stick":"stuck","swear":"swore sworn","undergo":"underwent","bind":"bound","spin":"spun","strive":"strove","withdraw from":"withdrew withdrawn","sew":"sewn","choose":"chose chosen","catch":"caught"}
def forms(w):
    out = {w, w + "s", w + "es", w + "ed", w + "d", w + "ing"}
    if w.endswith("e"): out |= {w[:-1] + "ing"}
    if w.endswith("y"): out |= {w[:-1] + "ies", w[:-1] + "ied"}
    if re.search(r"[aeiou][bdgmnprt]$", w): out |= {w + w[-1] + "ed", w + w[-1] + "ing"}
    return out | set(IRR.get(w, "").split())
index = collections.defaultdict(list); pairs = []
for line in open(f"{D}/tat/fra.txt", encoding="utf-8"):
    en, fr, attr = line.rstrip("\n").split("\t")
    ws = re.findall(r"[a-z'-]+", en.lower())
    if not 3 <= len(ws) <= 11 or BAD.search(en) or "|" in en + fr: continue
    i = len(pairs); pairs.append((en, fr, attr))
    for w in set(ws): index[w].append(i)
def stems(gloss):
    out = []
    for g in re.sub(r"\([^)]*\)", "", gloss).split(","):
        g = norm(g).strip(); g = re.sub(r"^(se |s'|etre |faire |avoir )", "", g)
        if not g: continue
        w = max(g.split(), key=len); w = w.split("'")[-1]
        out.append(w if len(w) <= 4 else w[:-1] if len(w) == 5 else w[:-2] if len(w) <= 7 else w[:-3])
    return out
have = {re.sub(r"^to |\s*\(.*\)", "", l.split("|")[0]).lower() for f in os.listdir(f"{R}/content/vocab") if f[0] in "01" for l in open(f"{R}/content/vocab/{f}", encoding="utf-8")}
ours = {l.split('|')[0]: l.rstrip('\n').split('|')[1:] for l in open(f'{R}/content/ext/exemples.txt', encoding='utf-8')}
used = set(); credits = []; stat = collections.Counter()
DROP = {'slave','ape','blush','bomb','breast','murderer','series of events','slavery','tide pool','hell','die','shoot','dead','sexy','naked','gather up','pour out','blink an eye','gunshot','gnaw'}
T = [("noms", "Noms courants", "nou", ""), ("verbes", "Verbes courants", "ver", "to "), ("adjectifs", "Adjectifs courants", "adj", ""), ("adverbes", "Adverbes courants", "adv", "")]
for n, (key, title, pos, pre) in enumerate(T):
    rows = []; seen = set()
    for item in open(f"{R}/content/ext/{key}.txt", encoding="utf-8").read().replace("\n", ";").split(";"):
        if "=" not in item: continue
        w, g = item.split("=", 1); w = w.strip()
        if w in DROP: continue
        if w in seen or (w in have and key == "noms"): stat["doublon"] += 1; continue
        seen.add(w)
        level = lev.get((w, pos)) or lev.get((w, "*")) or "B1"
        st = stems(g); best = None; head = w.split()[0]
        cand = {i for f in forms(head) for i in index.get(f, [])}
        for i in cand:
            if i in used: continue
            en, fr, attr = pairs[i]
            if w not in en.lower() and " " in w: continue
            words = re.findall(r"[a-z0-9]+", norm(fr)); hit = min((k for k, s in enumerate(st) if any(x.startswith(s) if len(s) > 3 else x in (s, s + "s", s + "e", s + "es", s + "x") for x in words)), default=None)
            if hit is None: continue
            L = len(en.split()); sc = abs(L - 6.5) + hit * 1.5 + (1.5 if re.search(r"\b(Tom|Mary|Boston)\b", en) else 0) + (0.6 if head not in re.findall(r"[a-z'-]+", en.lower()) else 0) + (1 if L < 4 else 0)
            if best is None or (sc, i) < best[:2]: best = (sc, i)
        en = fr = ""
        if pre + w in ours: en, fr = ours[pre + w]; stat["exemple maison"] += 1
        elif best: used.add(best[1]); en, fr, attr = pairs[best[1]]; credits.append((f"{key}.{w}", attr)); stat["exemple"] += 1
        else: stat["sans exemple"] += 1
        rows.append((order.index(level), f"{pre}{w}|{g.strip()}|{level}|{en}|{fr.replace(chr(0x202f),' ').replace(chr(0xa0),' ')}"))
        stat[level] += 1
    rows.sort(key=lambda r: r[0])
    open(f"{R}/content/vocab/2{n}-courants-{key}.txt", "w", encoding="utf-8").write(f"# c-{key}|{title}|mots courants\n" + "\n".join(r[1] for r in rows) + "\n")
open(f"{R}/content/credits-tatoeba.tsv", "w", encoding="utf-8").write("".join(f"{a}\t{b}\n" for a, b in credits))
print(dict(stat))
