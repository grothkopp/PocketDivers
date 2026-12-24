"""Builds every sound effect from synthesis plus single notes of the sound bank and packs them into one sprite.
Usage: python3 -I sfx.py <ingredients dir> <out dir>  ->  sfx.wav + sfx.json {name: [[start, length], ...]}"""
import sys, json, os
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample
ing, out = sys.argv[1], sys.argv[2]; SR = 44100; rng = np.random.default_rng(11); TAU = 2 * np.pi
T = lambda d: np.arange(int(d * SR)) / SR
def I(n, rate=1.0, d=None, at=0.0):
    x = sf.read(f'{ing}/{n}.wav')[0].astype(float); x = x[int(at * SR):]
    if rate != 1.0: x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    if d: x = x[:int(d * SR)].copy(); k = min(len(x), int(0.04 * SR)); x[-k:] *= np.linspace(1, 0, k)
    return x
def F(x, lo=None, hi=None, n=2):
    if lo: x = sosfilt(butter(n, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(n, min(hi, 20000), 'low', fs=SR, output='sos'), x)
    return x
def noise(d, lo=None, hi=None, dec=None, att=0.0):
    x = F(rng.standard_normal(int(d * SR)), lo, hi); x /= np.abs(x).max() + 1e-9; return env(x, dec, att)
def env(x, dec=None, att=0.0):
    t = np.arange(len(x)) / SR
    if dec: x = x * np.exp(-t / dec)
    if att: x = x * np.clip(t / att, 0, 1)
    k = min(len(x), int(0.008 * SR)); x = x.copy(); x[-k:] *= np.linspace(1, 0, k); return x
def tone(f0, f1, d, dec=None, att=0.002, shape='sin', curve=None, vib=0, vr=6):
    t = T(d); k = np.exp(-t / curve) if curve else 1 - t / d; f = f1 + (f0 - f1) * k; f = f * (1 + vib * np.sin(TAU * vr * t)); p = np.cumsum(f) / SR
    x = {'sin': lambda: np.sin(TAU * p), 'sq': lambda: np.tanh(4 * np.sin(TAU * p)), 'saw': lambda: 2 * (p % 1) - 1, 'tri': lambda: 2 * np.abs(2 * (p % 1) - 1) - 1}[shape](); return env(x, dec, att)
def fm(f, r, i, d, dec, idec=None, att=0.001): t = T(d); return env(np.sin(TAU * f * t + i * np.exp(-t / (idec or dec)) * np.sin(TAU * f * r * t)), dec, att)
def mix(*L):
    n = max(int(at * SR) + len(x) for x, g, at in L); y = np.zeros(n)
    for x, g, at in L: i = int(at * SR); y[i:i + len(x)] += x * g
    return y
def m(*L): return mix(*[(q + (0,))[:3] if len(q) == 2 else q for q in L])
def dist(x, k): return np.tanh(x * k) / np.tanh(k)
def room(x, d=0.35, g=0.18, lo=300, hi=5000): t = noise(d, lo, hi, d / 4); w = np.convolve(x, t[::1])[:len(x) + len(t)] if len(x) < 4000 else np.fft.irfft(np.fft.rfft(x, len(x) + len(t)) * np.fft.rfft(t, len(x) + len(t)), len(x) + len(t)); w = w / (np.abs(w).max() + 1e-9) * g; w[:len(x)] += x; return w
def seq(f, times): return m(*[(f(i), g, at) for i, (at, g) in enumerate(times)])
def wob(x, r, dp, ph=0): t = np.arange(len(x)) / SR; return x * (1 - dp + dp * np.sin(TAU * r * t + ph))
S = {}
def add(name, *v, g=1.0): S[name] = [(x / (np.abs(x).max() + 1e-9), g) for x in v]
def V(n, f): return [f(1 + (i - (n - 1) / 2) * 0.07, i) for i in range(n)]

# --- weapons: transient, crack, body, short tail
def gun(p, crack=0.035, body=(190, 60, 0.05), tail=0.16, src='shot', sg=0.7, lo=500):
    return F(dist(m((noise(0.012, 2500), 0.9), (noise(crack * 5, lo, 9500, crack), 1.0), (tone(body[0] * p, body[1] * p, 0.16, body[2], curve=0.025), 1.3), (I(src, p * 1.25, 0.34), sg), (noise(tail * 3, 400, 3200, tail), 0.16)), 2.4), 60)
add('rifle', *V(3, lambda p, i: gun(p, 0.022, (240, 80, 0.04), 0.1)), g=.52); add('mg', *V(3, lambda p, i: gun(p * .8, 0.03, (170, 50, 0.055), 0.1, 'shotlo')), g=.6)
add('shotgun', *V(2, lambda p, i: m((gun(p * .7, 0.06, (150, 38, 0.1), 0.25, 'shotlo', 1.0, 250), 1), (I('expl', 1.7, .5), .5), (noise(.03, 1500, 7000, .012), .35, .30), (noise(.04, 900, 5000, .015), .4, .40))), g=.8)
add('marksman', *V(2, lambda p, i: room(gun(p * .85, 0.045, (280, 45, 0.09), 0.3, 'shot', 1.0), .8, .35)), g=.8)
add('tacker', *V(3, lambda p, i: m((noise(.02, 2500, 12000, .006), 1), (tone(900 * p, 300, .05, .014), .8), (I('wood2', p), .7, .004), (fm(1900 * p, 1.41, 2, .07, .015), .3), (noise(.02, 3000, None, .005), .5, .035))), g=.42)
add('turret', *V(3, lambda p, i: m((gun(p * 1.35, 0.014, (320, 120, 0.03), 0.05), 1), (noise(.12, 3500, 9000, .05, .01), .3))), g=.5)
add('rocket', m((noise(1.1, 200, 3800, .4, .01), 1), (tone(120, 60, .4, .15), 1), (tone(700, 2100, .7, .3, shape='tri'), .22), (I('expl', 1.5, .5), .5)), g=.8)
add('flame', *V(3, lambda p, i: m((wob(noise(.24, 120, 1700, .16, .03), 31 + i * 7, .35), 1), (noise(.2, 2200, 7000, .09, .02), .25))), g=.3)
add('mortar', m((tone(260, 90, .25, .07, curve=.04), 1.2), (I('cork', .5), .7), (noise(.2, 200, 1500, .05), .7)), g=.7)
add('beam', wob(m((tone(118, 118, 1.6, shape='saw'), .4), (tone(238, 236, 1.6, shape='saw'), .3), (tone(1770, 1770, 1.6, vib=.004, vr=9), .12), (noise(1.6, 2500, 7000), .1)), 24, .18), g=.35)
for n, r, g in [('boomSmall', 1.45, .6), ('boom', 1.0, .9), ('boomBig', .72, 1.0)]:
    add(n, *V(2, lambda p, i: F(dist(m((noise(.02, 1200), .8), (I('expl', r * p), 1.0), (I('explhi', r * p * 1.2), .5), (tone(130 * r, 28, 1.1 / r, .28 / r, curve=.06 / r), 1.5), (noise(1.4 / r, 60, 900, .3 / r), .7), (noise(.9 / r, 1500, 6000, .22 / r, .03), .16)), 2.2), 32)), g=g)
# --- handling
add('reload', m((I('keyclick', .7), 1), (noise(.05, 1500, 8000, .012), .7), (I('door', 1.9, .16), .5, .02), (noise(.04, 2500, 9000, .01), .6, .16), (I('wood', .6), .5, .17)), g=.5)
add('reloaded', m((noise(.03, 2000, 9000, .008), 1), (I('agogo', .5, .1), .35, .004), (noise(.03, 1600, 7000, .01), 1, .09), (I('wood', .5), .8, .09)), g=.55)
add('swap', m((noise(.14, 700, 4500, .05, .03), .7), (I('door', 2.2, .12), .5, .06)), g=.4); add('throw', m((noise(.24, 500, 3000, .1, .07), 1), (tone(300, 700, .18, .1, .05), .15)), g=.4)
add('beacon', m((tone(1200, 1200, .09, shape='tri'), 1), (tone(1600, 1600, .09, shape='tri'), 1, .12), (tone(2400, 2400, .22, .1, shape='tri'), 1, .24)), g=.4)
for k, f in zip('UDLR', (784, 523, 587, 698)): add('code' + k, m((fm(f, 2, 1.2, .16, .05), 1), (I('keyclick', 1.0), .8), (noise(.02, 2500, 8000, .006), .4)), g=.5)
add('codeok', m((fm(784, 2, 1, .12, .06), .8), (fm(1047, 2, 1, .12, .06), .8, .07), (fm(1568, 2, 1, .4, .14), 1, .14), (I('punch', 1.3, .2), .9, .15), (I('wood', .5), .6, .15)), g=.6)
add('codebad', m((tone(180, 150, .16, shape='sq'), .7), (tone(140, 110, .28, .16, shape='sq'), .8, .17), (tone(540, 450, .16, shape='sq'), .22), (tone(420, 330, .28, .16, shape='sq'), .25, .17)), g=.4)
# --- soldier
add('step', *V(4, lambda p, i: m((noise(.07, 250, 2600, .02), 1), (tone(120 * p, 60, .05, .02), .7), (noise(.1, 2500, 8000, .03, .02), .2))), g=.16)
add('dive', m((noise(.3, 300, 2600, .12, .06), 1), (I('punch', .8, .25), .5, .2), (noise(.2, 200, 1800, .06), .7, .24)), g=.5); add('thud', *V(2, lambda p, i: m((tone(150 * p, 45, .2, .06, curve=.03), 1.2), (noise(.14, 120, 1200, .04), .7), (noise(.09, 500, 1800, .03), .45), (I('punch', .8 * p, .25), .5))), g=.55)
add('hurt', *V(3, lambda p, i: m((I('punch', p, .25), 1), (noise(.08, 300, 2500, .025), .6), (tone(520 * p, 260, .14, .07, .01, 'saw'), .16))), g=.6)
add('death', m((I('punch', .7), 1), (tone(900, 180, .55, .4, .01, 'tri', vib=.05, vr=13), .45, .05), (I('cork', .8), .6, .55), (noise(.3, 200, 1500, .1), .5, .6)), g=.7)
add('drink', m((I('cork', .8), 1), *[(tone(260 + 40 * i, 420 + 40 * i, .07, .04, .01), .8, .22 + i * .13) for i in range(3)], (noise(.35, 700, 2600, .16, .06), .35, .66), (I('glock', 1.0, .5), .25, .66)), g=.6)
add('pling', *V(3, lambda p, i: m((fm(2300 * p, 1.53, 3, .3, .06), 1), (fm(3700 * p, 2.7, 2, .12, .02), .5), (tone(2600 * p, 5200 * p, .16, .07), .3, .015))), g=.35)
add('clank', *V(2, lambda p, i: m((I('agogo', .42 * p, .4), 1), (fm(410 * p, 2.76, 4, .5, .12), .8), (noise(.03, 800, 6000, .01), .7))), g=.5)
add('klirr', *V(3, lambda p, i: m(*[(fm(f * p, 1.7, 1.6, .3, .05), .6, rng.random() * .1) for f in (2900, 3700, 4500, 5300, 6400)], (noise(.2, 4000, None, .05), .7))), g=.42)
# --- gore, junk, clay
add('splat', *V(4, lambda p, i: m((noise(.18, 180, 2400, .045), 1), (I('bubbles', 1.6 * p, .22, .05 + i * .12), .8), (tone(330 * p, 90, .12, .04), .7), (I('punch', 1.2 * p, .15), .5))), g=.5)
add('crash', *V(3, lambda p, i: m((I('crash', 1.6 * p, .5), .8), (I('agogo', .6 * p, .2), .5), (fm(620 * p, 3.1, 4, .3, .07), .6), (noise(.12, 900, 8000, .035), .8), (tone(700 * p, 120, .25, .08, shape='sq'), .15, .05))), g=.5)
add('smash', *V(3, lambda p, i: m((noise(.16, 700, 6000, .04), 1), (I('blockl', .7 * p), .8), *[(I('xylo', .35 + .2 * rng.random(), .15), .35, .02 + rng.random() * .14) for _ in range(5)], (noise(.2, 2500, 7000, .06, .03), .3, .05))), g=.5)
add('break', *V(2, lambda p, i: m((I('wood', .4 * p), 1), (noise(.2, 400, 4000, .06), .8), *[(I('block', .5 + rng.random() * .5), .5, rng.random() * .16) for _ in range(4)])), g=.4)
add('acid', m((noise(.8, 2500, 9000, .3, .02), .6), (I('bubbles', 1, .7), 1), (noise(.12, 200, 1500, .04), .7)), g=.4); add('zap', *V(3, lambda p, i: m((dist(wob(tone(140 * p, 90, .22, .12, shape='saw') + noise(.22, 1500, 9000, .1), 60 + i * 13, .6), 4), 1))), g=.42)
add('streak', m((I('harp', 1.5), .3), *[(I('glock', 2 ** (s / 12), .6), .7, i * .06) for i, s in enumerate((0, 4, 7, 12))], (I('tamb', 1), .3, .18)), g=.5)
# --- enemies
add('bite', *V(3, lambda p, i: m((I('cast', .8 * p), 1), (noise(.05, 800, 5000, .015), .9), (I('cast', .6 * p), .8, .05), (tone(220 * p, 90, .08, .03), .6))), g=.45)
add('chirp_krabbler', *V(4, lambda p, i: seq(lambda j: m((tone(3100 * p + 200 * j, 2600 * p, .035, .02, shape='tri'), 1), (noise(.03, 3000, 8000, .012), .5)), [(j * (.04 + .012 * i), 1 - j * .1) for j in range(4 + i)])), g=.24)
add('chirp_geraete', *V(4, lambda p, i: seq(lambda j: tone([660, 990, 440, 1320, 880][(j * (i + 2)) % 5] * p, [700, 900, 480, 1200, 600][j % 5], .06, .05, shape='sq'), [(j * .07, 1) for j in range(2 + i % 3)])), g=.2)
add('chirp_zwerge', *V(4, lambda p, i: m((wob(tone(330 * p, 250 * p, .32, .2, .02, 'saw', vib=.03, vr=9 + i), 14 + i * 3, .4), .6), (I('blockl', .8 * p), .3), (tone(1100 * p, 700, .3, .12, .02), .3))), g=.24)
add('tick', *V(2, lambda p, i: I('block', 1.2 * p)), g=.4); add('ring', wob(m((I('phone', 1, .8), 1), (fm(1500, 1.4, 3, .8, .5), .5)), 22, .3), g=.5)
add('spit', m((noise(.12, 500, 3500, .03), 1), (I('bubbles', 1.5, .2), .7, .02), (tone(500, 150, .14, .05), .6)), g=.45); add('orb', m((tone(420, 980, .3, .16, .03, vib=.06, vr=20), .8), (fm(700, .5, 4, .35, .12), .6)), g=.4)
add('toaster', m((I('string', .5), .7), (fm(500, 1.5, 5, .3, .05), .8), (I('agogo', .8, .15), .7, .02), (noise(.06, 1500, 8000, .02), .8)), g=.55); add('staple', *V(2, lambda p, i: m((noise(.02, 2000, 10000, .006), 1), (I('wood2', 1.3 * p), .9), (noise(.02, 2500, 9000, .005), .7, .03))), g=.45)
add('leap', m((noise(.25, 400, 2500, .1, .05), .8), (tone(240, 720, .22, .12, .02, 'tri'), .4)), g=.4); add('laser', *V(2, lambda p, i: m((tone(2600 * p, 500, .2, .07, shape='saw', curve=.05), .7), (tone(5200 * p, 900, .1, .03), .4), (noise(.03, 3000, None, .008), .6))), g=.32)
add('buzz', *V(2, lambda p, i: wob(tone(190 * p, 240 * p, .6, None, .1, 'saw', vib=.04, vr=11) * np.hanning(int(.6 * SR)), 47, .3)), g=.24); add('roll', m((F(I('thunder', 1.6, .9), 80, 900), 1), (noise(.8, 100, 700, .4, .1), .6)), g=.55)
add('hook', m((I('whistleS', .8), .3), (noise(.35, 900, 4500, .14, .05), .8), (I('guiro', 1.4, .3), .6)), g=.5); add('peck', m((I('wood', 1.1), 1), (I('wood', .9), .8, .07), (noise(.03, 1500, 6000, .01), .5)), g=.5)
add('charge', m((I('taiko', .8, .5), .8), (F(dist(I('tbone', .6, 1.0), 4), 80, 1800), .7), (noise(.6, 150, 900, .3, .1), .5)), g=.6); add('slam', m((I('taikolo', 1), 1), (tone(110, 28, .7, .2, curve=.05), 1.3), (I('explhi', 1.1, .5), .5), (noise(.4, 200, 2200, .1), .5)), g=.9)
add('dig', m((wob(noise(.9, 120, 1600, None, .08) * np.linspace(1, .2, int(.9 * SR)), 13, .5), 1), (I('foot', .6), .6, .1), (I('foot', .5), .6, .35), (I('foot', .7), .5, .6)), g=.55)
add('roar', m((F(dist(I('tbone', .42, 1.7), 6), 60, 1500), .9), (F(dist(I('tuba', .7, 1.4), 5), 50, 900), .8), (wob(noise(1.5, 150, 1400, .6, .08), 27, .5), .6), (tone(95, 48, 1.5, .8, .05, 'saw', vib=.05, vr=17), .5)), g=.95)
add('suck', m((wob(noise(1.6, 500, 3500, None, .3) * np.linspace(.5, 1, int(1.6 * SR)), 38, .15), .8), (tone(180, 420, 1.6, None, .2, 'saw'), .25), (tone(360, 840, 1.6, None, .2), .3)), g=.6); add('horn', m((I('tubahi', .75), .9), (I('tubahi', 1.12), .6), (dist(I('tbone', .9, 1.2), 3), .5)), g=.8)
# --- sky deliveries
add('podfall', m((noise(1.5, 300, 2600, None, .3) * np.linspace(.2, 1, int(1.5 * SR)) ** 1.5, .9), (tone(2100, 420, 1.5, None, .1), .35), (I('jet', 1.2, 1.5), .5)), g=.6)
add('podland', m((I('expl', .95), .8), (I('crash', .8, 1.0), .5), (fm(170, 2.7, 6, 1.2, .3), .7), (tone(90, 26, .8, .22, curve=.05), 1.5), (noise(.8, 200, 1800, .2), .5)), g=1); add('lid', m((I('agogo', .35, .4), .9), (I('cork', .5), .8), (fm(520, 2.3, 4, .6, .12), .6, .02), (I('agogo', .5, .3), .4, .28), (I('agogo', .47, .3), .25, .40)), g=.55)
add('whistle', m((tone(2600, 700, 1.3, None, .15, vib=.01), .7), (noise(1.3, 800, 3500, None, .4), .3)), g=.4); add('jet', m((I('jet', 1.5, 2.0), 1), (wob(noise(2.0, 300, 5000) * np.hanning(int(2 * SR)) ** 1.5, 17, .15), 1)), g=.7)
add('drain', m((I('bubbleslo', .6, 2.2), 1), (wob(tone(300, 70, 2.4, None, .2, 'tri'), 7, .4), .5), (wob(noise(2.4, 100, 1200, None, .3), 6, .4), .7), (I('bubbleslo', .45, 1.6), .7, .9)), g=.8); add('lens', m((I('choirhi', .75, 2.6), .6), (tone(200, 1600, 2.4, None, .8, vib=.01), .25), (noise(2.4, 3000, 9000, None, .8), .3)), g=.55)
add('bricks', m(*[(I('xylo', .6 + rng.random() * .8, .15), .4 + rng.random() * .5, .02 + .75 * rng.random() ** 1.5) for _ in range(26)], (noise(.5, 2000, 7000, .2), .2)), g=.6); add('deploy', m((I('door', 1.0, .3), .8), (I('guiro', .8, .4), .4, .1), (I('agogo', .5, .3), .7, .32), (noise(.05, 1500, 8000, .012), .7, .32)), g=.6)
# --- mission
add('alarm', seq(lambda i: m((tone(620, 620, .28, shape='sq'), .5), (tone(465, 465, .28, shape='sq'), .5, .28), (dist(I('horn', 1.2, .5), 3), .5)), [(i * .58, 1) for i in range(3)]), g=.5); add('breach', m((I('thunder', .9, 1.8), 1), (I('expllo', .8, 1.4), .6), (wob(noise(1.6, 60, 700, .6, .1), 11, .4), .8), (F(dist(I('horn', .5, 1.5), 4), 60, 1200), .5, .1)), g=.85)
add('nestclose', m((I('expllo', 1), 1), (I('bubbleslo', .7, 1.0), .7, .1), (tone(160, 30, .9, .25, curve=.08), 1.2), *[(I('glock', 2 ** (s / 12), .7), .35, .45 + i * .07) for i, s in enumerate((-5, 0, 4))]), g=.95)
for i, (a, b) in enumerate([('agogo', 1.3), ('glock', 1.2), ('glock3', 1.0)]): add(f'loot{i}', m((I(a, b, .5), .8), (I('glock2', [1.0, 1.0, 1.12][i], .5), .4, .05), (I('glock3', 1.26, .8), [0, .25, .7][i], .1)), g=[.32, .38, .5][i])
add('pickup', m((I('door', 2.2, .1), .7), (fm(660, 2, 1, .12, .05), .6), (fm(990, 2, 1, .2, .08), .7, .07)), g=.45); add('pickupBig', m((I('punch', 1.2, .2), .6), (I('door', 1.4, .2), .7), *[(fm(440 * 2 ** (s / 12), 2, 1.2, .3, .1), .6, .06 + i * .06) for i, s in enumerate((0, 5, 9, 12))]), g=.55)
add('objective', m((I('brass', 1.0, .22), .7), (I('brass', 1.335, .22), .7, .16), (I('brass', 1.68, .9), .8, .32), (I('glock', .84, 1), .4, .32), (I('timp', 1.1, 1), .5, .32)), g=.65); add('flag', m(*[(noise(.12, 250, 2200, .05, .02), .8, i * .11) for i in range(5)], (I('brass', 1.0, .7), .5, .5), (I('snare', 1), .5, .5)), g=.6)
add('insert', m((noise(.2, 800, 4000, .07, .03), .6), (I('agogo', .45, .3), .8, .16), (tone(160, 320, .5, .3, .05, 'saw'), .25, .2), (fm(880, 2, 1, .3, .12), .4, .3)), g=.6); add('launch', m((I('jet', .8, 3.0), .8), (noise(3.2, 80, 2500, 1.4, .15), 1), (tone(70, 40, 2.5, 1, .1), .9), (I('expl', .7), .7)), g=1)
add('firework', *V(3, lambda p, i: m((tone(900 * p, 2700 * p, .5, None, .05), .18), (I('expl', 1.2 * p), 1, .5), (tone(120, 40, .5, .12), .8, .5), *[(noise(.03, 2500, 9000, .008), .25 + .3 * rng.random(), .65 + rng.random() * .8) for _ in range(34)])), g=.7); add('crate', m((I('door', .9), .8), (I('creak', 1.6, .3), .4), (I('wood', .6), .7, .12), (I('glock2', 1, .5), .4, .2)), g=.55)
add('bus', m((F(I('engine', .8, 2.8), 50, 2500), 1), (wob(noise(3, 60, 500, None, .4), 13, .3), .8), (I('tubahi', 1.5, .4), .5, 1.2), (I('tubahi', 1.25, .5), .5, 1.55)), g=.75); add('busdoor', m((noise(.6, 1500, 8000, .22, .02), 1), (I('door', .8, .3), .7, .45), (I('bell', 1.0, 1.2), .35, .5), (I('bell', .8, 1.2), .35, .75)), g=.6)
add('open', m((I('scratch', 1.4, .12), .5), (noise(.12, 1200, 6000, .04, .02), .6), (fm(523, 2, 1, .12, .05), .4, .03)), g=.4); add('ui', m((I('wood2', .8), .8), (noise(.02, 2000, 8000, .005), .5)), g=.4); add('buy', m((I('punch', 1.4, .12), .8), (I('wood', .5), .8), (I('glock2', 1, .8), .5, .08), (I('glock2', 1.335, .9), .5, .15), (I('shaker', 1), .3, .05)), g=.6)
add('heart', m((tone(70, 38, .16, .06), 1), (tone(62, 34, .2, .07), .8, .2), (tone(330, 190, .1, .035, shape='sq'), .34), (tone(290, 170, .12, .04, shape='sq'), .27, .2)), g=.8); add('stamp', m((I('punch', .8), 1), (I('wood', .35), 1), (tone(120, 50, .15, .05), 1)), g=.8); add('gong', m((I('bell', .945, 1.6), .7), (I('bell', .75, 2.0), .7, .42)), g=.4); add('clock', *V(2, lambda p, i: m((I('block', .7 * p), 1), (I('blockl', .8), .3, .01))), g=.4)
add('amb_garten', m((noise(6, 300, 1500), .10), *[(I('bird', .8 + rng.random() * .6, .7), .25 + .3 * rng.random(), rng.random() * 5.2) for _ in range(6)]), g=.22); add('amb_wind', m((I('wind', .7, 3.9), .8), (I('wind', .8, 3.5), .8, 2.4), (noise(6, 200, 900), .15)), g=.3); add('amb_fire', m((noise(6, 80, 500), .35), *[(noise(.02, 1500, 9000, .005), .2 + .6 * rng.random() ** 3, rng.random() * 5.9) for _ in range(110)]), g=.25); add('amb_keller', m((tone(50, 50, 6, None, .1, 'saw'), .12), (tone(100, 100, 6, None, .1), .2), (noise(6, 100, 400), .2), *[(tone(1500, 900, .08, .03), .3, t) for t in (1.1, 3.9)]), g=.2)

gap = int(.06 * SR); y = [np.zeros(int(.1 * SR))]; mark = np.zeros(int(.2 * SR)); mark[0:24] = .98; y.append(mark); pos = len(y[0]) + len(mark); idx = {}
for k, L in S.items():
    idx[k] = []
    for x, g in L:
        x = F(x, 45); x = x / np.abs(x).max(); k2 = min(len(x), 300); x[-k2:] *= np.linspace(1, 0, k2); e = np.where(np.abs(x) > .004)[0]; x = x[:min(len(x), e[-1] + 200)]; idx[k].append([round((pos - int(.1 * SR)) / SR, 4), round(len(x) / SR, 4)]); y += [x * g * .95, np.zeros(gap)]; pos += len(x) + gap
y = np.concatenate(y); os.makedirs(out, exist_ok=True); sf.write(out + '/sfx.wav', y, SR); json.dump(idx, open(out + '/sfx.json', 'w'), separators=(',', ':')); print(len(S), 'sounds', sum(map(len, idx.values())), 'clips', round(len(y) / SR, 1), 's')
