"""Génère les voix manquantes avec Kokoro (modèle libre, Apache 2.0).
usage : python tools/voices.py <dossier_modele> <dossier_cache> <worker> <nb_workers>
Relançable à volonté : seuls les textes sans fichier sont synthétisés."""
import os, subprocess, sys, time
import numpy as np, onnxruntime as ort
from kokoro_onnx import Kokoro
from dire_fr import phonemes
from voicelib import jobs
model, cache, w, n = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
os.makedirs(cache, exist_ok=True)
o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1
sess = ort.InferenceSession(f"{model}/k.onnx", o, providers=["CPUExecutionProvider"])
k = Kokoro.from_session(sess, f"{model}/voices.bin")
idle = 0
while idle < int(os.environ.get("VOIX_ATTENTE", "40")):
    todo = [j for i, j in enumerate(jobs()) if int(j[0][:4], 16) % n == w and not os.path.exists(f"{cache}/{j[0]}.mp3")]
    if not todo: idle += 1; time.sleep(30); continue
    idle = 0
    for key, voice, text in todo[:60]:
        short = len(text.split()) < 4
        say = text if text[-1] in ".!?" else text + "."
        try:
            if voice[0] == "f": s, sr = k.create(phonemes(k.tokenizer, text), voice=voice, speed=1.0, is_phonemes=True)
            else: s, sr = k.create(say, voice=voice, speed=0.9 if short else 0.95, lang="en-gb" if voice[0] == "b" else "en-us")
        except Exception as e:
            print("ECHEC", key, text, e, flush=True); open(f"{cache}/{key}.mp3", "w").close(); continue
        s = np.concatenate([np.zeros(int(sr*.06)), s, np.zeros(int(sr*.12))])
        s = s / max(1e-4, np.abs(s).max()) * 0.85
        tmp = f"{cache}/{key}.tmp"
        subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(sr),"-ac","1","-i","-","-b:a","32k","-write_xing","0","-id3v2_version","0","-f","mp3",tmp], input=s.astype("float32").tobytes(), check=True)
        os.replace(tmp, f"{cache}/{key}.mp3")
print("fini", flush=True)
