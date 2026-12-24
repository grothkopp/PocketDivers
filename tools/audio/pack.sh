#!/bin/bash
# Packs sfx, announcer and barks into sprites: pack.sh <work dir> <repo>
set -e; W=$1; R=$2; O=$R/public/audio; mkdir -p "$O"
ffmpeg -v error -y -i "$W/sfx/sfx.wav" -c:a libmp3lame -b:a 96k -ac 1 "$O/sfx.mp3"
python3 -I - "$W" "$R" <<'P'
import sys, json, glob, os, re, numpy as np, soundfile as sf
W, R = sys.argv[1:]; SR = 44100
def pack(files, name):
    y = [np.zeros(4410), np.r_[np.full(24, .98), np.zeros(8820 - 24)]]; pos = 8820; idx = {}
    for k, f in files:
        x = sf.read(f)[0]; idx[k] = [round(pos / SR, 4), round(len(x) / SR, 4)]; y += [x, np.zeros(3000)]; pos += len(x) + 3000
    sf.write(f'{W}/{name}.wav', np.concatenate(y), SR); return idx
lines = json.load(open(R + '/src/engine/lines.json')); v = pack([(f'{k}_{i}', f'{W}/v/{k}_{i}.wav') for k, L in lines.items() for i in range(len(L))], 'voice')
src = open(R + '/src/game/text.ts', encoding='utf8').read(); blk = src[src.index('barks'):]; blk = blk[:blk.index('\n};')]; T = [t for _, a in re.findall(r'\n  (\w+): \[(.*)\],', blk) for t in re.findall(r"'([^']*)'", a)]
b = pack([(t, f'{W}/b/{i:03d}.wav') for i, t in enumerate(T)], 'barks'); json.dump({'sfx': json.load(open(W + '/sfx/sfx.json')), 'voice': v, 'barks': b, 'music': json.load(open(W + '/m/music.json'))}, open(R + '/src/engine/sprites.json', 'w'), ensure_ascii=False, separators=(',', ':'))
P
ffmpeg -v error -y -i "$W/voice.wav" -c:a libmp3lame -b:a 64k "$O/voice.mp3"; ffmpeg -v error -y -i "$W/barks.wav" -c:a libmp3lame -b:a 56k "$O/barks.mp3"; bash "$(dirname "$0")/master.sh" "$W/m" "$O"; du -sh "$O"
