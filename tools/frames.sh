#!/bin/bash
# tools/frames.sh name   assets-src/name.mp4 -> 96 numbered WebPs in public/frames/name
cd "$(dirname "$0")/.."; FF=node_modules/ffmpeg-static/ffmpeg; IN=assets-src/$1.mp4; OUT=public/frames/$1; N=96
D=$($FF -hide_banner -i "$IN" 2>&1 | sed -nE 's/.*Duration: 00:00:([0-9.]+).*/\1/p')
mkdir -p "$OUT"
$FF -v error -y -i "$IN" -vf "fps=$N/$D,scale=1600:900:flags=lanczos" -frames:v $N -c:v libwebp -quality 74 "$OUT/%04d.webp"
echo "$1: $(ls "$OUT" | wc -l) frames, $(du -sh "$OUT" | cut -f1)"
