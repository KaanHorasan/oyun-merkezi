#!/usr/bin/env python3
"""
Tetris ek ses efektleri üreticisi: hızlı düşürme vuruşu, 3 kademeli kombo sesi, arka arkaya Tetris sesi ve güçlendirme sesleri
(güç kazanma, bomba, lazer, yavaşlatma, joker).
Her şey kodla sentezlenir (hazır kayıt kullanılmaz), assets/sounds/ altına 22050 Hz, mono, 16 bit WAV olarak yazılır.

Kullanım:  python3 tools/make-sfx.py   (numpy gerekir)
"""
import wave
import numpy as np

SR = 22050
OUT_DIR = 'assets/sounds/'
NAMES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def freq(name):
    """'E5' gibi bir notanın frekansı (A4 = 440 Hz)."""
    pitch, octave = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((12 * (octave + 1) + NAMES[pitch] - 69) / 12)


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def env(n, attack=0.004, decay=6.0):
    """Hızlı yükselip üstel sönen zarf."""
    t = np.arange(n) / SR
    a = np.minimum(1.0, t / attack)
    return a * np.exp(-decay * t)


def tone(f, dur, decay=7.0, harmonics=(1.0, 0.35, 0.12)):
    """Parlak ama yumuşak bir nota (temel + birkaç harmonik)."""
    t = t_axis(dur)
    sig = sum(w * np.sin(2 * np.pi * f * (i + 1) * t) for i, w in enumerate(harmonics))
    return sig * env(len(t), decay=decay)


def place(buf, sig, start):
    """sig'i buf içine start (sn) konumundan itibaren toplar."""
    i = int(SR * start)
    end = min(len(buf), i + len(sig))
    buf[i:end] += sig[: end - i]


def lowpass_noise(n, cutoff_hz, seed):
    rng = np.random.default_rng(seed)
    x = rng.standard_normal(n)
    # Tek kutuplu alçak geçiren süzgeç
    a = np.exp(-2 * np.pi * cutoff_hz / SR)
    y = np.zeros(n)
    prev = 0.0
    for i in range(n):
        prev = (1 - a) * x[i] + a * prev
        y[i] = prev
    return y / (np.max(np.abs(y)) + 1e-9)


def write(name, sig, peak=0.85):
    sig = sig / (np.max(np.abs(sig)) + 1e-9) * peak
    # Başı ve sonu yumuşat (tık sesi olmasın)
    fade = int(SR * 0.004)
    sig[:fade] *= np.linspace(0, 1, fade)
    sig[-fade:] *= np.linspace(1, 0, fade)
    pcm = (sig * 32767).astype(np.int16)
    path = OUT_DIR + name
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f'{path}: {len(pcm) / SR:.2f} sn')


def make_harddrop():
    """Ağır bir "tok" vuruş: aşağı kayan bas + kısa gürültü patlaması."""
    dur = 0.2
    t = t_axis(dur)
    f = 55 + 120 * np.exp(-28 * t)                   # 175 Hz'den 55 Hz'e hızlı iniş
    phase = 2 * np.pi * np.cumsum(f) / SR
    thump = np.sin(phase) * env(len(t), attack=0.002, decay=16)
    click = lowpass_noise(len(t), 2500, 1) * env(len(t), attack=0.001, decay=70) * 0.6
    return thump + click


def make_combo(notes, step, tail=0.18):
    """Yükselen notalar dizisi; her kombo kademesi bir nota daha ekler."""
    dur = step * (len(notes) - 1) + tail + 0.1
    buf = np.zeros(int(SR * dur))
    for i, n in enumerate(notes):
        place(buf, tone(freq(n), tail + 0.1, decay=9.0), i * step)
    return buf


def make_b2b():
    """Arka arkaya Tetris: parlayan bir majör akor ve hafif yankı."""
    dur = 0.75
    buf = np.zeros(int(SR * dur))
    for k, n in enumerate(['C6', 'E6', 'G6', 'C7']):
        sig = tone(freq(n), dur, decay=4.5, harmonics=(1.0, 0.2))
        sig *= 0.7 + 0.3 * np.sin(2 * np.pi * 9 * t_axis(dur) + k)   # hafif titreme (ışıltı)
        place(buf, sig, k * 0.045)
    echo = np.zeros_like(buf)
    place(echo, buf * 0.35, 0.12)
    return buf + echo


def sweep(f0, f1, dur, decay, harmonics=(1.0, 0.3), curve=6.0):
    """f0'dan f1'e kayan ses (üstel geçiş); harmonikler sese parlaklık katar."""
    t = t_axis(dur)
    f = f1 + (f0 - f1) * np.exp(-curve * t / dur)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = sum(w * np.sin((i + 1) * phase) for i, w in enumerate(harmonics))
    return sig * env(len(t), attack=0.003, decay=decay)


def make_powerup():
    """Güç kazanma: yukarı doğru parlayan kısa arpej."""
    dur = 0.55
    buf = np.zeros(int(SR * dur))
    for i, n in enumerate(['G5', 'B5', 'D6', 'G6']):
        place(buf, tone(freq(n), 0.4, decay=8.0, harmonics=(1.0, 0.45, 0.2)), i * 0.055)
    place(buf, tone(freq('G7'), 0.3, decay=12.0, harmonics=(1.0,)) * 0.35, 0.2)
    return buf


def make_bomb():
    """Bomba: derin gümbürtü + gürültü patlaması."""
    dur = 0.8
    t = t_axis(dur)
    boom = np.sin(2 * np.pi * np.cumsum(35 + 110 * np.exp(-9 * t)) / SR) * env(len(t), attack=0.002, decay=5.5)
    blast = lowpass_noise(len(t), 1400, 7) * env(len(t), attack=0.001, decay=9.0) * 0.9
    crack = lowpass_noise(len(t), 6000, 8) * env(len(t), attack=0.001, decay=60) * 0.5
    return boom + blast + crack


def make_laser():
    """Lazer: hızlı, parlak, aşağı kayan "ziiip"."""
    return sweep(2600, 260, 0.38, decay=7.0, harmonics=(1.0, 0.5, 0.25), curve=5.0)


def make_slow():
    """Yavaşlatma: aşağı kayan, hafif titreyen "vuuum" ve yankı."""
    dur = 0.8
    sig = sweep(760, 150, 0.6, decay=3.5, harmonics=(1.0, 0.2), curve=3.0)
    sig = sig * (0.8 + 0.2 * np.sin(2 * np.pi * 14 * t_axis(0.6)))
    buf = np.zeros(int(SR * dur))
    place(buf, sig, 0.0)
    place(buf, sig * 0.3, 0.16)
    return buf


def make_joker():
    """Joker: rastgele serpilen ışıltılı çan sesleri."""
    dur = 0.7
    buf = np.zeros(int(SR * dur))
    for n, at in [('E6', 0.0), ('A6', 0.06), ('C7', 0.11), ('G6', 0.17), ('E7', 0.22), ('B6', 0.3)]:
        place(buf, tone(freq(n), 0.35, decay=10.0, harmonics=(1.0, 0.6, 0.3)), at)
    return buf


if __name__ == '__main__':
    write('harddrop.wav', make_harddrop())
    write('combo1.wav', make_combo(['E5', 'G5'], 0.07))
    write('combo2.wav', make_combo(['E5', 'G5', 'B5'], 0.065))
    write('combo3.wav', make_combo(['E5', 'G5', 'B5', 'E6'], 0.06))
    write('b2b.wav', make_b2b())
    write('powerup.wav', make_powerup())
    write('bomb.wav', make_bomb())
    write('laser.wav', make_laser())
    write('slow.wav', make_slow())
    write('joker.wav', make_joker())
