"""Menggubah dan membunyikan musik ChessOne: src/client/musik/{lobi,tanding}.mp3

Komposisi asli bergaya gamelan laras pelog. Semua alat (gong, kenong, slenthem, gender, suling) dihitung dari nol di sini,
tanpa rekaman siapa pun. Kedua berkas adalah satu gending yang sama: `tanding` hanya menyisakan lapisan yang tenang, sehingga
pemutarnya bisa berpindah di posisi yang sama tanpa terasa berganti lagu. Perlu: numpy dan ffmpeg.
"""
import os, subprocess, sys
import numpy as np

SR, BEAT = 44100, 60 / 52
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'client', 'musik')
LEAD = 1.0  # detik sambungan di kedua ujung; pemutar mengulang di dalamnya sehingga jeda bawaan mp3 tidak terdengar
CENTS = {'1': 0, '2': 120, '3': 265, '5': 675, '6': 790}  # laras pelog, nada 1 = D
# Balungan: satu baris satu gongan (16 ketuk). Koma = oktaf bawah.
GENDING = [
    '3 2 3 1  3 2 1 6,  5, 6, 1 2  3 2 1 6,',
    '2 1 2 6,  2 1 6, 5,  5, 6, 1 3  2 1 6, 5,',
    '5 6 5 3  5 6 5 3  2 3 5 6  5 3 2 1',
    '6 5 3 2  5 3 2 1  3 2 1 6,  2 1 6, 5,',
    '3 2 3 1  3 2 1 6,  5, 6, 1 2  3 5 3 2',
    '5 3 2 1  3 2 1 6,  5, 6, 1 2  3 2 1 6,',
]
NOTES = [x for g in GENDING for x in g.split()]
N = round(len(NOTES) * BEAT * SR)
rng = np.random.default_rng(5)


def hz(deg, octave):  # octave 4 = mulai dari D4
    return 293.66 * 2 ** ((CENTS[deg[0]] + 1200 * (octave - 4 - deg.count(',') + deg.count("'"))) / 1200)


class Bus:
    """Penyangga melingkar: gema di akhir gending masuk lagi ke awal, jadi putarannya tidak pernah putus."""
    def __init__(self): self.a = np.zeros((2, N))

    def add(self, at, sig, pan=0.0, vol=1.0):
        i = (int(at * SR) + np.arange(len(sig))) % N; t = (pan + 1) * np.pi / 4
        self.a[0][i] += sig * vol * np.cos(t); self.a[1][i] += sig * vol * np.sin(t)


def strike(f, secs, parts, ombak=0.0, attack=0.004, noise=0.0):
    t = np.arange(int(secs * SR)) / SR; out = np.zeros_like(t)
    for ratio, amp, dec in parts:
        w = 2 * np.pi * f * ratio * t; ph = rng.uniform(0, 6.28)
        out += amp * np.exp(-t / dec) * (np.sin(w + ph) + (.4 * np.sin(w + 2 * np.pi * ombak * t) if ombak else 0))
    if noise:  # empuk kain pada tabuh
        k = np.convolve(rng.normal(size=len(t)), np.ones(24) / 24, 'same'); out += noise * k * np.exp(-t / .012)
    return out * np.minimum(1, t / attack) * np.minimum(1, (secs - t) / .08)


gender = lambda f: strike(f, 3.2, [(1, 1, 1.05), (2.01, .10, .5), (2.76, .26, .38), (5.4, .10, .14), (8.9, .03, .05)], .9, .004, .22)
slenthem = lambda f: strike(f, 5.0, [(1, 1, 1.9), (2.0, .20, 1.0), (2.76, .17, .6), (5.4, .05, .18)], .7, .008, .14)
kenong = lambda f: strike(f, 4.5, [(1, 1, 1.5), (1.51, .18, .6), (2.0, .24, .9), (3.02, .07, .35)], 1.1, .007, .08)
kempul = lambda f: strike(f, 6.0, [(1, 1, 2.0), (1.49, .28, 1.1), (2.0, .34, 1.3), (2.74, .10, .6)], 1.3, .018, .05)
gong = lambda f: strike(f, 15, [(1, 1, 5.2), (1.48, .42, 3.2), (2.0, .62, 3.8), (2.67, .26, 2.0), (3.35, .13, 1.2), (4.2, .06, .7)], 1.6, .045, .04)
kethuk = lambda f: strike(f, .5, [(1, 1, .09), (1.5, .5, .05), (2.3, .22, .03)], 0, .003, .25)


def kendang(f, secs=.55):
    t = np.arange(int(secs * SR)) / SR
    return np.sin(2 * np.pi * (f * t + f * .35 * .03 * (1 - np.exp(-t / .03)))) * np.exp(-t / .13) * np.minimum(1, t / .004)


def suling(f, secs, slide):
    t = np.arange(int((secs + .5) * SR)) / SR
    vib = 9 * np.clip((t - .45) / .8, 0, 1) * np.sin(2 * np.pi * 4.9 * t + rng.uniform(0, 6))
    w = 2 * np.pi * np.cumsum(f * 2 ** ((vib + slide * np.exp(-t / .055)) / 1200)) / SR
    env = np.clip(t / .16, 0, 1) ** 1.3 * np.clip((secs + .5 - t) / .5, 0, 1) ** 1.5 * (.86 + .14 * np.sin(np.pi * np.clip(t / secs, 0, 1)))
    br = rng.normal(size=len(t)); F = np.fft.rfft(br); fr = np.fft.rfftfreq(len(t), 1 / SR); br = np.fft.irfft(F * np.exp(-((fr - f * 2) / (f * .9)) ** 2), len(t)); br /= br.std() + 1e-9
    return (np.sin(w) + .16 * np.sin(2 * w) + .045 * np.sin(3 * w) + .035 * br) * env


def drone(deg, octave, vol, breath, pan):
    """Dengung rendah yang bernapas, perekat semua lapisan. Frekuensinya dibulatkan agar pas satu putaran."""
    t = np.arange(N) / SR; d = N / SR; out = np.zeros(N)
    for k, a in ((1, 1), (2, .42), (3, .16), (4, .07)):
        for det in (-.28, .31): out += a * np.sin(2 * np.pi * round((hz(deg, octave) * k + det * k) * d) / d * t + rng.uniform(0, 6))
    return out * vol * (.72 + .28 * np.sin(2 * np.pi * breath / d * t + pan * 2))


SULING = [  # (gongan, ketuk, nada, panjang)
    (1, 8, '5', 1.5), (1, 9.5, '6', 1), (1, 10.5, "1'", 3), (1, 14, '6', .8), (1, 14.8, '5', 3),
    (2, 2, '6', 1), (2, 3, '5', 3), (2, 7, '3', .8), (2, 7.8, '5', 1.2), (2, 9, '6', 2.5), (2, 12, "1'", 1), (2, 13, '6', .7), (2, 13.7, '5', 3),
    (3, 1, "2'", 1), (3, 2, "1'", 1), (3, 3, '6', 3), (3, 7, '5', .7), (3, 7.7, '3', 3.5), (3, 12, '2', 1), (3, 13, '1', .8), (3, 13.8, '3', .6), (3, 14.4, '2', 3),
    (5, 1, '6', .8), (5, 1.8, '5', 3.2), (5, 6, '3', 1), (5, 7, '2', .8), (5, 7.8, '1', 4),
]
URUT = ['1', '2', '3', '5', '6']


def geser(n, d):
    i = URUT.index(n[0]) + d; o = n.count("'") - n.count(',') + i // 5
    return URUT[i % 5] + ("'" * o if o > 0 else ',' * -o)


def lapisan():
    L = {k: Bus() for k in ('gong', 'kenong', 'slenthem', 'slenthem_sepi', 'gender', 'gender_sepi', 'suling', 'kendang', 'kethuk', 'drone')}
    for i, n in enumerate(NOTES):
        g, b = divmod(i, 16); at = i * BEAT; lag = lambda s=.008: abs(rng.normal(0, s))
        L['slenthem'].add(at + lag(), slenthem(hz(n, 3)), -.15, 1 if b % 2 else .8)
        if b % 2: L['slenthem_sepi'].add(at + lag(), slenthem(hz(n, 3)), -.15, 1 if b % 4 == 3 else .72)
        if b == 15: L['gong'].add(at, gong(73.42), 0, 1)
        if b in (7, 15): L['kenong'].add(at + lag(), kenong(hz(n.replace(',', ''), 4)), .45, .8)
        if b == 11: L['gong'].add(at + lag(), kempul(hz(n.replace(',', ''), 3) / 1), .3, .38)
        if b % 4 == 1: L['kethuk'].add(at + lag(), kethuk(hz('2', 4)), .35, .8)
        L['kethuk'].add(at + lag(), kethuk(hz('6', 3)), .2, .5 if b % 2 == 0 else .32)
        # Gender: jalinan pelan yang menuju nada balungan berikutnya.
        if b % 2 == 0:
            a, z = n, NOTES[i + 1]; c = geser(z, 1 if (i // 2) % 3 else 2)
            for k, x in enumerate([a, c, a, z, c, z, a, z] if (g + b // 4) % 2 == 0 else [c, a, z, a, c, z, c, z]):
                if g == 0 and b < 8 and k % 2: continue
                L['gender'].add(at + k * BEAT / 4 + lag(.006), gender(hz(x, 4)), -.4 if k % 2 else .1, (.72 if k % 4 == 0 else .46) * rng.uniform(.88, 1.08))
            L['gender'].add(at + BEAT, gender(hz(z, 4) / 2), -.3, .55)
        if b in (3, 11): 
            for k, x in enumerate([geser(n, 2), geser(n, 1), n]): L['gender_sepi'].add(at + k * BEAT / 2 + lag(), gender(hz(x, 4)), [-.35, .25, 0][k], .5 + .1 * k)
        if b in (6, 12, 14): L['kendang'].add(at + lag(), kendang(92), 0, .7)
        if b in (10, 13, 14): L['kendang'].add(at + BEAT / 2 + lag(), kendang(138, .3), .1, .38)
    last = None
    for g, b, n, d in SULING:
        f = hz(n, 5); L['suling'].add((g * 16 + b) * BEAT, suling(f, d * BEAT, 0 if last is None else np.clip(1200 * np.log2(last / f), -160, 160)), .25, 1); last = f
    for a in (('1', 2, 1, 5, -.2), ('5', 2, .55, 7, .3), ('1', 3, .35, 4, .5)): L['drone'].add(0, drone(a[0], a[1], a[2], a[3], a[4]), a[4])
    return {k: v.a for k, v in L.items()}


def gema(x, secs=3.4):
    """Gema pendapa kayu: derau yang meluruh, nada tinggi hilang lebih dulu."""
    t = np.arange(int(secs * SR)) / SR; out = []
    for ch in range(2):
        r = np.random.default_rng(40 + ch); ir = np.zeros(N)
        for lo, hi, dec in ((90, 500, .85), (500, 2000, .65), (2000, 6500, .32)):
            F = np.fft.rfft(r.normal(size=len(t))); fr = np.fft.rfftfreq(len(t), 1 / SR); F[(fr < lo) | (fr >= hi)] = 0
            ir[:len(t)] += np.fft.irfft(F, len(t)) * np.exp(-t / dec) * np.clip((t - .018) / .03, 0, 1)
        ir /= np.sqrt((ir ** 2).sum()); out.append(np.fft.irfft(np.fft.rfft(x[ch] * .8 + x[1 - ch] * .2) * np.fft.rfft(ir), N))
    return np.array(out)


rms = lambda x: np.sqrt((x ** 2).mean())
#          keras tiap lapisan (dB, relatif), lalu kadar gemanya
LOBI = {'gong': (-8, .35), 'kenong': (-13, .5), 'slenthem': (-4, .3), 'gender': (-5, .4), 'suling': (-11, .8), 'kendang': (-15, .25), 'drone': (-13, .2)}
TANDING = {'gong': (-7, .4), 'kenong': (-14, .6), 'slenthem_sepi': (-3, .45), 'gender_sepi': (-9, .7), 'kethuk': (-15, .35), 'drone': (-9, .2)}


def tulis(name, L, resep, lufs, kbps):
    dry, wet = np.zeros((2, N)), np.zeros((2, N))
    for k, (db, send) in resep.items():
        x = L[k] / rms(L[k]) * 10 ** (db / 20); dry += x; wet += x * send
    mix = dry + gema(wet)
    F = np.fft.rfft(mix); fr = np.fft.rfftfreq(N, 1 / SR); mix = np.fft.irfft(F / np.sqrt(1 + (42 / np.maximum(fr, 1)) ** 6) / np.sqrt(1 + (fr / 9000) ** 4), N)
    mix = np.tanh(mix / rms(mix) * .1 * 1.2) / 1.2
    e = int(LEAD * SR); pcm = np.concatenate([mix[:, -e:], mix, mix[:, :e]], axis=1).T.astype('<f4').tobytes()
    raw = ['-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-']
    keras = float(subprocess.run(['ffmpeg', *raw, '-af', 'ebur128', '-f', 'null', '-'], input=pcm, capture_output=True).stderr.decode().rsplit('I:', 1)[1].split()[0])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *raw, '-af', f'volume={lufs - keras}dB', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], input=pcm, check=True)
    print(name, 'putaran', round(N / SR, 4), 'detik')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    L = lapisan()
    tulis('lobi', L, LOBI, -20, 96); tulis('tanding', L, TANDING, -20, 80)
