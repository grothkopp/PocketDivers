"""Renders the announcer lines (src/engine/lines.json) and soldier barks (barks in src/game/text.ts)
with Supertonic 3 through sherpa-onnx. Usage: python3 -I voice.py <model dir> <repo> <out dir>"""
import sys, json, re, os
import numpy as np, soundfile as sf, sherpa_onnx as s
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
d, repo, out = sys.argv[1].rstrip('/') + '/', sys.argv[2], sys.argv[3]
SR = 44100
m = s.OfflineTtsSupertonicModelConfig(duration_predictor=d+'duration_predictor.onnx', text_encoder=d+'text_encoder.onnx', vector_estimator=d+'vector_estimator.onnx', vocoder=d+'vocoder.onnx', tts_json=d+'tts.json', unicode_indexer=d+'unicode_indexer.bin', voice_style=d+'voice.bin')
tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=m, num_threads=2)))
def say(text, sid, speed=1.0, steps=12):
    g = s.GenerationConfig(); g.sid = sid; g.num_steps = steps; g.speed = speed; g.extra = {'lang': 'de'}
    return np.array(tts.generate(text, g).samples, dtype=np.float32)
def trim(x, th=0.012):
    e = np.convolve(np.abs(x), np.ones(400) / 400, 'same'); i = np.where(e > th * max(1e-6, np.abs(x).max()) )[0]
    return x[max(0, i[0] - 600): i[-1] + 2500] if len(i) else x
def band(x, lo, hi, n=2): return sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)
rng = np.random.default_rng(7)
ir = rng.standard_normal(int(SR * 0.55)) * np.exp(-np.arange(int(SR * 0.55)) / (SR * 0.11)); ir = band(ir, 350, 3800); ir /= np.sqrt((ir ** 2).sum())
slap = np.zeros(int(SR * 0.3)); slap[int(SR * 0.115)] = 0.33; slap[int(SR * 0.235)] = 0.14
def norm(x, rms=0.16, peak=0.95):
    e = x[np.abs(x) > 0.02]; x = x * (rms / max(1e-6, np.sqrt((e ** 2).mean()))); return np.tanh(x * 1.1) * peak
def tannoy(x):
    """municipal loudspeaker on a pole: band limited, overdriven, one slap from the block of flats opposite"""
    y = band(x, 260, 5200); y = y / np.abs(y).max(); y = np.tanh(y * 3.2) * 0.6 + band(y, 900, 2600) * 0.5
    y = np.concatenate([y, np.zeros(int(SR * 0.5))]); w = fftconvolve(y, ir)[:len(y)] * 0.16 + fftconvolve(y, slap)[:len(y)]; return norm(y + w)
lines = json.load(open(repo + '/src/engine/lines.json')); part = sys.argv[4] if len(sys.argv) > 4 else 'ab'
if 'a' in part:
    os.makedirs(out + '/v', exist_ok=True)
    for k, L in lines.items():
        for i, t in enumerate(L):
            f = f'{out}/v/{k}_{i}.wav'
            if os.path.exists(f): continue
            fem = k in ('late', 'board', 'bus_called') or k.startswith('t_')
            sf.write(f, tannoy(trim(say(t, 2 if fem else 9, 1.02 if fem else 1.0))), SR); print(k, i, flush=True)
if 'b' in part:
    os.makedirs(out + '/b', exist_ok=True)
    src = open(repo + '/src/game/text.ts', encoding='utf8').read(); blk = src[src.index('barks'):]; blk = blk[:blk.index('\n};')]
    n = 0
    for k, a in re.findall(r'\n  (\w+): \[(.*)\],', blk):
        for t in re.findall(r"'([^']*)'", a):
            f = f'{out}/b/{n:03d}.wav'; n += 1
            if os.path.exists(f): continue
            x = trim(say(t, [5, 7, 3, 8, 1][n % 5], 0.86)); x = resample_poly(x, 100, 124)  # 7 cm soldiers: small vocal tract
            sf.write(f, norm(band(x, 180, 9000), 0.17), SR); print('bark', t, flush=True)
