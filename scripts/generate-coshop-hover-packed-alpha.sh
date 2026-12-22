#!/usr/bin/env bash
# Packed-alpha H.264 fallback for CoShop category hover videos.
# iOS Safari (and every iOS browser, all WebKit) cannot decode VP9/WebM
# at all, and ffmpeg/libx265 cannot write HEVC-with-alpha, so the
# transparent product is packed into a plain H.264 MP4: RGB frames on
# top, alpha as grayscale below (double height). The client unpacks it
# in a WebGL canvas (CoShopHub.jsx) only on browsers without VP9.
set -euo pipefail
cd "$(dirname "$0")/.."
for webm in client/public/coshop/reference/cat-*-hover.webm; do
  mp4="${webm%.webm}-packed.mp4"
  echo "== $mp4"
  ffmpeg -y -v error -c:v libvpx-vp9 -i "$webm" \
    -filter_complex "[0:v]format=rgba,split[rgb][a];[rgb]format=rgb24[top];[a]alphaextract,format=rgb24[bot];[top][bot]vstack,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -profile:v high -crf 21 -preset medium \
    -movflags +faststart -an "$mp4"
done
ls -lh client/public/coshop/reference/cat-*-hover-packed.mp4
