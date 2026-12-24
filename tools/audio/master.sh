#!/bin/bash
# loudness, limiter and mp3 for every rendered music file: master.sh <wav dir> <out dir>
mkdir -p "$2"; one() { f=$1; n=$(basename "$f" .wav); t=-17; [[ $n == *_a || $n == menu ]] && t=-20; [[ $n == *_b ]] && t=-16
i=$(ffmpeg -hide_banner -i "$f" -af "highpass=f=42,lowshelf=f=130:g=-4,equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=3200:t=q:w=0.8:g=2,ebur128=framelog=quiet" -f null - 2>&1 | grep -m1 -A3 "Integrated" | grep "I:" | awk '{print $2}')
g=$(awk "BEGIN{print $t-($i)}"); ffmpeg -v error -y -i "$f" -af "highpass=f=42,lowshelf=f=130:g=-4,equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=3200:t=q:w=0.8:g=2,volume=${g}dB,alimiter=limit=0.86:attack=4:release=70:level=0" -ar 44100 -c:a libmp3lame -b:a 80k -joint_stereo 1 "$2/$n.mp3"; echo "$n in $i LUFS gain $g $(du -k "$2/$n.mp3" | cut -f1)k"; }
export -f one; ls "$1"/*.wav | xargs -P4 -I{} bash -c 'one {} '"$2"
