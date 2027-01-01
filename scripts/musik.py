"""Menggubah dan merender musik ChessOne: src/client/musik/{lobi,tanding}.mp3

Komposisi asli dalam D minor. Perlu: pip install mido, fluidsynth, fluid-soundfont-gm (FluidR3, lisensi MIT), ffmpeg.
"""
import os, random, subprocess, sys, tempfile
import mido

SF = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'client', 'musik')
PIANO, CELLO, STRINGS, BASS, HARP, GONG, TIMP = 0, 1, 2, 3, 4, 5, 6
#            program, volume, pan, gema
MIX = {PIANO: (0, 120, 58, 70), CELLO: (42, 78, 74, 80), STRINGS: (49, 60, 50, 95), BASS: (43, 56, 64, 60), HARP: (46, 74, 38, 85), GONG: (14, 50, 90, 110), TIMP: (47, 72, 64, 90)}
STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def n(name):
    return STEP[name[0]] + name.count('#') - name[1:].count('b') + 12 * (int(name[-1]) + 1)


# akor: (bas, nada iringan tangan kiri, nada biola)
AKOR = {
    'Dm': ('D2', 'D3 A3 D4 F4', 'D3 A3 F4'), 'Dm/C': ('C2', 'C3 A3 D4 F4', 'C3 A3 F4'), 'Dm/F': ('F2', 'F3 A3 D4 F4', 'F3 A3 D4'),
    'Bb': ('Bb1', 'Bb2 F3 Bb3 D4', 'Bb2 F3 D4'), 'Bbmaj': ('Bb1', 'Bb2 F3 A3 D4', 'Bb2 F3 D4'), 'Gm': ('G1', 'G2 D3 Bb3 D4', 'G2 D3 Bb3'), 'Gm/Bb': ('Bb1', 'Bb2 G3 Bb3 D4', 'Bb2 G3 D4'),
    'Asus': ('A1', 'A2 E3 A3 D4', 'A2 E3 D4'), 'A': ('A1', 'A2 E3 A3 C#4', 'A2 E3 C#4'), 'A7': ('A1', 'A2 G3 C#4 E4', 'A2 G3 C#4'),
    'F': ('F2', 'F3 C4 F4 A4', 'F3 C4 A4'), 'C/E': ('E2', 'E3 C4 E4 G4', 'E3 C4 G4'), 'C': ('C2', 'C3 G3 C4 E4', 'C3 G3 E4'),
    'Em7b5': ('E2', 'E3 Bb3 D4 G4', 'E3 Bb3 G4'), 'Eb': ('Eb2', 'Eb3 Bb3 Eb4 G4', 'Eb3 Bb3 G4'),
}


class Lagu:
    def __init__(self, bpm, seed):
        self.bpm, self.ev, self.r = bpm, [], random.Random(seed)

    def note(self, ch, pitch, at, length, vel, human=0.018):
        p = n(pitch) if isinstance(pitch, str) else pitch
        vel *= 1.25 if ch == PIANO else 1
        at = max(0, at + self.r.gauss(0, human) * (ch in (PIANO, HARP)))
        v = max(8, min(120, round(vel + self.r.gauss(0, 2.5))))
        self.ev += [(at, 1, mido.Message('note_on', channel=ch, note=p, velocity=v)), (at + length, 0, mido.Message('note_off', channel=ch, note=p))]

    def cc(self, ch, num, val, at):
        self.ev.append((at, -1, mido.Message('control_change', channel=ch, control=num, value=round(val))))

    def swell(self, ch, at, length, lo, hi):
        for i in range(17):
            x = i / 16
            self.cc(ch, 11, lo + (hi - lo) * (1 - abs(2 * x - 1)) ** .8, at + length * x)

    def melody(self, ch, text, at, vel, tie=1.02):
        for bar in text.split('|'):
            for tok in bar.split():
                p, d = tok.split(':')
                if p != '-':
                    self.note(ch, p, at, float(d) * tie, vel)
                at += float(d)

    def render(self, name, tail, kbps):
        mid = mido.MidiFile(ticks_per_beat=480); t = mido.MidiTrack(); mid.tracks.append(t)
        t.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(self.bpm)))
        for ch, (prog, vol, pan, rev) in MIX.items():
            t.append(mido.Message('program_change', channel=ch, program=prog))
            for c, v in ((7, vol), (10, pan), (91, rev), (93, 8), (11, 110)):
                t.append(mido.Message('control_change', channel=ch, control=c, value=v))
        last = 0
        only = os.environ.get('UKUR')
        for at, _, m in sorted(self.ev, key=lambda e: (e[0], e[1])):
            if only and m.type == 'note_on' and str(m.channel) != only: continue
            tick = round(at * 480); t.append(m.copy(time=tick - last)); last = tick
        secs = last / 480 * 60 / self.bpm + tail
        with tempfile.TemporaryDirectory() as d:
            mid.save(d + '/a.mid')
            subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.55', '-r', '44100', '-o', 'synth.reverb.room-size=0.82', '-o', 'synth.reverb.damp=0.35', '-o', 'synth.reverb.width=0.9', '-o', 'synth.reverb.level=0.75',
                            '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL)
            tata = f'apad,atrim=0:{secs},highpass=f=38,equalizer=f=3200:t=q:w=1:g=-2,lowpass=f=13000'
            # Penguatan tetap, bukan penyama otomatis, supaya bagian pelan tetap pelan.
            ukur = subprocess.run(['ffmpeg', '-i', d + '/a.wav', '-af', tata + ',ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
            keras = float(ukur.rsplit('I:', 1)[1].split()[0])
            if os.environ.get('UKUR'): return print(name, only, keras)
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', d + '/a.wav', '-af', f'{tata},volume={-20 - keras}dB,alimiter=limit=0.8:level=0,afade=t=out:st={secs - 4}:d=4',
                            '-ar', '44100', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], check=True)


def lobi():
    s = Lagu(66, 7)
    A = 'Dm Dm/C Bb Asus Gm Dm/F Bbmaj A7'.split()
    B = 'F C/E Dm Bb Gm Dm/F Em7b5 A7'.split()
    C = 'Dm Dm/C Bb A Gm/Bb Asus Dm Dm'.split()
    cello = 'A3:2 D4:2|F4:3 E4:1|D4:3 F4:1|E4:2 D4:2|Bb3:2 D4:2|A3:3 D4:1|D4:2 C4:1 Bb3:1|A3:4'
    tinggi = 'A4:3 G4:1|G4:2 E4:2|F4:3 E4:1|D4:4|Bb3:1 D4:1 G4:2|F4:2 D4:2|E4:1 G4:1 Bb4:2|A4:2 G4:2'
    piano = '-:2 A4:2|D5:3 C5:1|Bb4:3 D5:1|D5:2 A4:2|G4:1 Bb4:1 D5:2|A4:4|F4:1 A4:1 D5:2|C#5:2 E5:2'
    akhir = 'F5:3 E5:1|D5:2 A4:2|D5:1 C5:1 Bb4:2|A4:2 C#5:2|D5:2 G4:2|E4:2 D4:2|D5:4|-:4'
    for i, a in enumerate(A + A + B + C):
        bar, sec = i * 4, i // 8
        bass, lh, vn = AKOR[a]
        end = i == 31
        s.cc(PIANO, 64, 0, bar + .01); s.cc(PIANO, 64, 100, bar + .12)
        l = lh.split()
        pola = [0, 1, 2, 3, 2, 1, 2, 1] if sec in (1, 2) else [0, 1, 2, 3, 2, 1]
        if end:
            for k, p in enumerate(['D2', 'A2', 'D3', 'A3', 'D4']): s.note(PIANO, p, bar + k * .12, 4, 34)
        else:
            for k, x in enumerate(pola): s.note(PIANO, l[x], bar + k * .5, .9, (46 if k == 0 else 34) - 3 * (sec == 3))
        if sec:
            for p in vn.split(): s.note(STRINGS, p, bar, 4.05, 46 + 6 * (sec == 2))
            s.note(BASS, bass if n(bass) >= 28 else n(bass) + 12, bar, 3.9, 50)
        elif i >= 4:
            for p in vn.split()[:2]: s.note(STRINGS, p, bar, 4.05, 34)
        if sec == 2:
            for k, x in enumerate([1, 2, 3]): s.note(HARP, n(l[x]) + 12, bar + 2 + k / 2, 1.5, 40)
        if i in (8, 16, 24): s.note(TIMP, 'D2' if i != 16 else 'F2', bar, 3, 38)
        if i in (0, 16, 30): s.note(GONG, 'D3', bar, 5, 30)
    s.melody(PIANO, piano, 0, 52)
    s.melody(CELLO, cello, 32, 62); s.melody(CELLO, tinggi, 64, 70); s.melody(PIANO, akhir, 96, 54)
    s.melody(CELLO, 'D4:4|A3:4|Bb3:4|A3:4|G3:4|A3:4|D3:8', 96, 46)
    for b in range(32, 128, 8): s.swell(CELLO, b, 8, 74, 112)
    for b in range(16, 128, 16): s.swell(STRINGS, b, 16, 66, 108)
    s.render('lobi', 6, 96)


def tanding():
    s = Lagu(56, 21)
    seq = ('Dm Dm Bb Bb Gm Gm Asus A ' 'Dm Dm/F C C/E Gm/Bb Dm/F Em7b5 A7 ' 'Bb F Gm Dm/F Eb Bb Asus A7 ' 'Dm Dm/C Bbmaj Gm Asus A Dm Dm').split()
    motif = {1: 'A4:1 D5:3', 3: 'F4:1 D5:3', 5: 'Bb4:2 G4:2', 7: 'E4:4', 9: 'A4:1 F5:3', 10: 'E5:2 G4:2', 12: 'D5:3 Bb4:1', 13: 'A4:4', 15: 'C#5:2 E5:2',
             16: 'F5:3 D5:1', 17: 'C5:4', 18: 'Bb4:2 D5:2', 20: 'Bb4:1 Eb5:3', 21: 'D5:4', 23: 'C#5:4', 25: 'A4:1 D5:3', 27: 'Bb4:2 D5:2', 28: 'D5:2 A4:2', 30: 'D4:4'}
    for i, a in enumerate(seq):
        bar = i * 4; bass, lh, vn = AKOR[a]; l = lh.split()
        for p in vn.split(): s.note(STRINGS, p, bar, 4.1, 42)
        b = n(bass) if n(bass) >= 28 else n(bass) + 12
        s.note(BASS, b, bar, 3.9, 46)
        s.cc(PIANO, 64, 0, bar + .01); s.cc(PIANO, 64, 100, bar + .12)
        # Denyut pelan seperti detak jam catur.
        if i < 31:
            for k in range(4): s.note(PIANO, l[[0, 1, 2, 1][k]], bar + k, 1.2, 38 if k == 0 else 27)
        if i in motif: s.melody(PIANO, motif[i], bar, 46)
        if i % 8 == 0: s.note(TIMP, 'D2' if a == 'Dm' else 'Bb1', bar, 4, 34); s.note(GONG, 'D3' if a == 'Dm' else 'Bb2', bar, 6, 26)
    s.melody(CELLO, 'D4:6 C4:2|Bb3:4 C4:4|G3:4 Bb3:4|A3:8', 64, 48)
    for b in range(64, 96, 8): s.swell(CELLO, b, 8, 66, 100)
    for b in range(0, 128, 16): s.swell(STRINGS, b, 16, 62, 104)
    s.render('tanding', 6, 80)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in (lobi, tanding):
        if len(sys.argv) < 2 or sys.argv[1] == f.__name__: f()
