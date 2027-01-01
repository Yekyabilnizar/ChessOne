"""Membuat rekaman ucapan maskot dari src/client/lines.ts ke src/client/suara/{jaka,rara}.<kalimat>.mp3

Memakai Kokoro (lisensi Apache 2.0) lewat sherpa-onnx. Model: kokoro-multi-lang-v1_0 dari rilis tts-models k2-fsa/sherpa-onnx.
Cara pakai: python scripts/suara.py FOLDER_MODEL [POLA kalimat yang dibuat ulang]
"""
import os, re, subprocess, sys
import numpy as np, sherpa_onnx as s

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'client'); out = root + '/suara'; d = sys.argv[1].rstrip('/') + '/'
src = open(root + '/lines.ts').read(); body = src[src.index('VOICED'):src.index('\n}\n')]
lines = re.findall(r"^  '(.+?)': \"(.+?)\",$", body, re.M)
slug = lambda k: re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', k.lower()))[:48]
SUARA = {'jaka': (26, .94), 'rara': (21, .96)}  # bm_george, bf_emma
tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(num_threads=4, kokoro=s.OfflineTtsKokoroModelConfig(
    model=d + 'model.onnx', voices=d + 'voices.bin', tokens=d + 'tokens.txt', data_dir=d + 'espeak-ng-data', lexicon=d + 'lexicon-gb-en.txt'))))
os.makedirs(out, exist_ok=True); keep = set()
for who, (sid, speed) in SUARA.items():
    for key, text in lines:
        if len(sys.argv) > 2 and not re.search(sys.argv[2], text): keep.add(f'{who}.{slug(key)}.mp3'); continue
        g = tts.generate(text, sid=sid, speed=speed); pcm = np.array(g.samples, dtype='<f4'); f = f'{who}.{slug(key)}.mp3'; keep.add(f)
        # Diam di kedua ujung dibuang, lalu kerasnya disamakan.
        loud = np.flatnonzero(np.abs(pcm) > .003); pcm = pcm[max(0, loud[0] - 1200):loud[-1] + 2600]
        raw = ['-f', 'f32le', '-ar', str(g.sample_rate), '-ac', '1', '-i', '-']
        active = pcm[np.abs(pcm) > .01]; gain = .11 / np.sqrt((active ** 2).mean())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *raw, '-af', f'volume={gain},highpass=f=70,alimiter=limit=0.85:level=0', '-b:a', '48k', f'{out}/{f}'], input=pcm.tobytes(), check=True)
for f in os.listdir(out):
    if f not in keep: os.remove(f'{out}/{f}')
print(len(lines), 'kalimat,', len(keep), 'berkas')
