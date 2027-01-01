"""Menggubah dan merender musik ChessOne: src/client/musik/{lobi,tanding}.mp3

Lagu asli bermelodi dalam Bes mayor. Kedua berkas adalah lagu yang sama: `tanding` memakai iringan yang lebih sepi, sehingga
pemutarnya bisa berpindah di posisi yang sama tanpa terasa berganti lagu. Bes mayor juga memuat semua nada bunyi efek (sound.ts).
Perlu: pip install mido numpy; fluidsynth, fluid-soundfont-gm (FluidR3 karya Frank Wen, lisensi MIT), dan ffmpeg.
"""
import os, random, subprocess, tempfile
import mido, numpy as np

SF, SR, BPM, BARS = '/usr/share/sounds/sf2/FluidR3_GM.sf2', 44100, 76, 32
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'client', 'musik')
LEAD = 1.0  # detik sambungan di kedua ujung; pemutar mengulang di dalamnya
LOOP = BARS * 4 * 60 / BPM
STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
n = lambda s: STEP[s[0]] + s.count('#') - s[1:].count('b') + 12 * (int(s[-1]) + 1)

AKOR = {  # bas, petikan gitar, bantalan
    'Bb': ('Bb1', 'Bb3 D4 F4 Bb4', 'Bb2 F3 D4'), 'F/A': ('A1', 'A3 C4 F4 A4', 'A2 F3 C4'), 'Gm': ('G1', 'Bb3 D4 G4 Bb4', 'G2 D3 Bb3'), 'Eb': ('Eb2', 'Bb3 Eb4 G4 Bb4', 'Eb3 G3 Bb3'),
    'Bb/D': ('D2', 'Bb3 D4 F4 Bb4', 'D3 F3 Bb3'), 'Cm7': ('C2', 'Bb3 Eb4 G4 C5', 'C3 G3 Eb4'), 'F': ('F2', 'A3 C4 F4 A4', 'F3 A3 C4'), 'Fs': ('F2', 'Bb3 C4 F4 Bb4', 'F3 Bb3 C4'), 'F7': ('F2', 'A3 Eb4 F4 A4', 'F3 A3 Eb4'),
}
A1 = 'Bb F/A Gm Eb Bb/D Eb Cm7 F'.split(); A2 = 'Bb F/A Gm Eb Bb/D Eb F7 Bb'.split(); B = 'Gm Eb Bb/D F Gm Eb Cm7 Fs'.split()
SONG = A1 + A2 + B + A2
M1 = 'F4:1 Bb4:1 D5:1.5 C5:.5|C5:2 A4:1 F4:1|G4:1 Bb4:1 D5:1.5 Bb4:.5|C5:1 Bb4:1 G4:2|F4:1 Bb4:1 D5:1.5 F5:.5|G5:2 F5:1 Eb5:1|D5:1 Eb5:1 D5:1 C5:1|C5:3 -:1'
M2 = M1.rsplit('|', 2)[0] + '|Eb5:1 D5:1 C5:1 A4:1|Bb4:4'
MB = 'Bb4:1.5 A4:.5 G4:1 D5:1|Eb5:1.5 D5:.5 Bb4:2|D5:1.5 C5:.5 Bb4:1 F5:1|C5:3 A4:1|Bb4:1 D5:1 G5:1.5 F5:.5|Eb5:1 G5:1 F5:1 Eb5:1|D5:1 C5:1 Bb4:1 C5:1|C5:2 A4:2'
LAWAN = 'D4:4|C4:4|Bb3:2 D4:2|Eb4:2 Bb3:2|D4:2 F4:2|Eb4:2 G4:2|Eb4:2 C4:2|D4:4'  # suara kedua, biola lembut
rng = random.Random(11)


def not_(text, bar):
    at = bar * 4.0
    for b in text.split('|'):
        for tok in b.split():
            p, d = tok.split(':'); d = float(d)
            if p != '-': yield at, n(p), d
            at += d


def lapisan(name):
    """Daftar (ketuk, nada, panjang, kuat) untuk tiap lapisan."""
    L = []
    if name in ('melodi', 'melodi_sepi'):
        for i, (bar, m) in enumerate(((0, M1), (8, M2), (16, MB), (24, M2))):
            for at, p, d in not_(m, bar):
                strong = at % 4 == 0
                if name == 'melodi': L.append((at, p, d * 1.02, 62 + 6 * strong + 4 * (i == 2) + (p - 72) * .5))
                # Di pertandingan hanya bagian pertama dan ketiga yang dinyanyikan, lebih pelan.
                elif i in (0, 2): L.append((at, p, d * 1.02, 46 + 4 * strong))
    for i, a in enumerate(SONG):
        bass, gt, pad = AKOR[a]; bar = i * 4; g = gt.split()
        if name == 'gitar':
            for k, x in enumerate([0, 2, 1, 3, 2, 1, 2, 1]): L.append((bar + k / 2, n(g[x]), 1.6, 54 if k == 0 else 44 - 3 * (k % 2)))
        if name == 'gitar_sepi':
            for k, x in enumerate([0, 1, 2, 3]): L.append((bar + k, n(g[x]), 2.2, 46 if k == 0 else 38))
        if name == 'bantalan':
            for p in pad.split(): L.append((bar, n(p), 4.15, 56))
        if name == 'bas' and i >= 0:
            b = n(bass) + (12 if n(bass) < 31 else 0); L.append((bar, b, 2.4, 58)); L.append((bar + 2.5, b + (7 if a in ('Bb', 'Gm', 'Eb', 'F') else 0), 1.4, 46))
        if name == 'bas_sepi': L.append((bar, n(bass) + (12 if n(bass) < 31 else 0), 3.8, 52))
        if name == 'vibra' and i % 4 == 3:
            for k, x in enumerate([1, 2, 3]): L.append((bar + 2 + k * .5, n(g[x]) + 12, 2, 44))
    if name == 'biola':
        for bar in (8, 24):
            for at, p, d in not_(LAWAN, bar): L.append((at, p, d * 1.05, 58))
        for at, p, d in not_('G4:4|G4:4|F4:4|F4:2 C4:2|D4:4|Eb4:4|Eb4:4|F4:4', 16): L.append((at, p, d * 1.05, 56))
    return L


PROG = {'melodi': 0, 'melodi_sepi': 0, 'gitar': 24, 'gitar_sepi': 24, 'bantalan': 89, 'bas': 32, 'bas_sepi': 32, 'vibra': 11, 'biola': 49}
PAN = {'gitar': 44, 'gitar_sepi': 44, 'vibra': 86, 'biola': 78}


def render(name):
    """Lagunya dimainkan dua kali dan diambil putaran keduanya, jadi gema akhir sudah menyambung ke awal."""
    ev = []; piano = name.startswith('melodi')
    for rep in range(3):
        for at, p, d, v in lapisan(name):
            t = rep * BARS * 4 + at + (abs(rng.gauss(0, .012)) if name != 'bantalan' else 0); ev += [(t, 1, 'note_on', p, max(1, min(120, round(v + rng.gauss(0, 2))))), (t + d, 0, 'note_off', p, 0)]
        if piano:
            for bar in range(BARS): ev += [(rep * BARS * 4 + bar * 4 + .02, -1, 'cc', 64, 0), (rep * BARS * 4 + bar * 4 + .15, -1, 'cc', 64, 90)]
    mid = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); mid.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM)))
    tr.append(mido.Message('program_change', program=PROG[name]))
    for c, v in ((7, 100), (10, PAN.get(name, 64)), (91, 0), (93, 0)): tr.append(mido.Message('control_change', control=c, value=v))
    last = 0
    for t, _, kind, a, b in sorted(ev):
        tick = round(t * 960); dt = tick - last; last = tick
        tr.append(mido.Message('control_change', control=a, value=b, time=dt) if kind == 'cc' else mido.Message(kind, note=a, velocity=b, time=dt))
    with tempfile.TemporaryDirectory() as d:
        mid.save(d + '/a.mid')
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.8', '-R', '0', '-C', '0', '-r', str(SR), '-O', 'float', '-T', 'wav', '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL)
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', d + '/a.wav', '-f', 'f32le', '-ac', '2', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').reshape(-1, 2).T.astype(float); N = round(LOOP * SR)
    return x[:, N:2 * N]


def gema(x, secs=2.6):
    N = x.shape[1]; t = np.arange(int(secs * SR)) / SR; out = []
    for ch in range(2):
        r = np.random.default_rng(70 + ch); ir = np.zeros(N)
        for lo, hi, dec in ((140, 600, .6), (600, 2500, .5), (2500, 8000, .28)):
            F = np.fft.rfft(r.normal(size=len(t))); fr = np.fft.rfftfreq(len(t), 1 / SR); F[(fr < lo) | (fr >= hi)] = 0
            ir[:len(t)] += np.fft.irfft(F, len(t)) * np.exp(-t / dec) * np.clip((t - .015) / .025, 0, 1)
        ir /= np.sqrt((ir ** 2).sum()); out.append(np.fft.irfft(np.fft.rfft(x[ch] * .75 + x[1 - ch] * .25) * np.fft.rfft(ir), N))
    return np.array(out)


#          keras saat berbunyi (dB) dan kadar gema; melodi selalu paling depan
LOBI = {'melodi': (0, .32), 'gitar': (-9, .25), 'bantalan': (-12, .3), 'bas': (-8, .08), 'vibra': (-13, .5), 'biola': (-11, .4)}
TANDING = {'melodi_sepi': (-2, .5), 'gitar_sepi': (-4, .35), 'bantalan': (-7, .3), 'bas_sepi': (-11, .1)}


def keras(x):
    """RMS bagian yang berbunyi saja, supaya lapisan yang jarang main tidak jadi terlalu keras."""
    w = SR // 2; m = (x[:, :x.shape[1] // w * w] ** 2).mean(0).reshape(-1, w).mean(1); return np.sqrt(m[m > m.max() * .01].mean())


def tulis(name, resep, stem, lufs, kbps):
    dry = sum(stem[k] / keras(stem[k]) * 10 ** (db / 20) for k, (db, _) in resep.items()); wet = sum(stem[k] / keras(stem[k]) * 10 ** (db / 20) * s for k, (db, s) in resep.items())
    mix = dry + gema(wet); N = mix.shape[1]; fr = np.fft.rfftfreq(N, 1 / SR)
    mix = np.fft.irfft(np.fft.rfft(mix) / np.sqrt(1 + (45 / np.maximum(fr, 1)) ** 6) / np.sqrt(1 + (fr / 10000) ** 4), N); mix *= .09 / np.sqrt((mix ** 2).mean())
    e = int(LEAD * SR); pcm = np.concatenate([mix[:, -e:], mix, mix[:, :e]], axis=1).T.astype('<f4').tobytes(); raw = ['-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-']
    now = float(subprocess.run(['ffmpeg', *raw, '-af', 'ebur128', '-f', 'null', '-'], input=pcm, capture_output=True).stderr.decode().rsplit('I:', 1)[1].split()[0])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *raw, '-af', f'volume={lufs - now}dB,alimiter=limit=0.85:level=0', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], input=pcm, check=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    stem = {k: render(k) for k in {*LOBI, *TANDING}}
    tulis('lobi', LOBI, stem, -20, 96); tulis('tanding', TANDING, stem, -20, 80); print('putaran', LOOP)
