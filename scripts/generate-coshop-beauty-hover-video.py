#!/usr/bin/env python3
"""Owner lipstick video -> transparent hover WebM + empty Beauty plate.

The uploaded video (red lipstick + gold cap on a cream studio background,
lipstick lifts, tilts toward the viewer, settles back) is keyed by fitting
a smooth polynomial model of the cream background from the frame borders
and taking alpha from each pixel's distance to that model. The watermark
sparkle at frame right is cropped out. Output is VP9 with a real alpha
channel (yuva420p), cropped to the product, no audio.

Also writes cat-beauty-empty.webp: the current Beauty card with the flat
lipstick+cap erased (cream wall interpolated per row, wooden base and
emerald label kept), so on hover the video product stands on the same
wooden table with no flat double behind it.

Usage: python3 scripts/generate-coshop-beauty-hover-video.py [video.mp4]
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else (
    Path.home() / "workspace/user/media_library/video/69/"
    "69b6f29b6bb3be1f2215c51a69a7c23fdbbfb023c6f9e8c941ec98e2065b72f7.mp4"
)
OUT_VIDEO = ROOT / "client/public/coshop/reference/cat-beauty-hover.webm"
CARD = ROOT / "client/public/coshop/reference/cat-beauty.webp"
OUT_EMPTY = ROOT / "client/public/coshop/reference/cat-beauty-empty.webp"
W, H = 1280, 720
CROP = (230, 0, 750, 680)  # x, y, w, h — product area, watermark excluded


def alpha_bg(fr: np.ndarray) -> np.ndarray:
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = xx / W, yy / H
    feats = [np.ones_like(x), x, y, x * x, x * y, y * y,
             x ** 3, y ** 3, x * x * y, x * y * y]
    A = np.stack([f.ravel() for f in feats], 1)
    mask = np.zeros((H, W), bool)
    mask[:40] = mask[-25:] = True
    mask[:, :35] = mask[:, -35:] = True
    idx = np.where(mask.ravel())[0][::7]
    Y = fr.reshape(-1, 3).astype(np.float32)
    coef, *_ = np.linalg.lstsq(A[idx], Y[idx], rcond=None)
    for _ in range(2):  # robust refit, drop product/shadow outliers
        d = np.linalg.norm(Y[idx] - A[idx] @ coef, axis=1)
        keep = d < np.percentile(d, 70)
        coef, *_ = np.linalg.lstsq(A[idx][keep], Y[idx][keep], rcond=None)
    bg = (A @ coef).reshape(H, W, 3)
    dist = np.linalg.norm(fr.astype(np.float32) - bg, axis=2)
    return np.clip((dist - 14) / 30, 0, 1)


def make_video() -> None:
    cx, cy, cw, ch = CROP
    dec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", str(SRC), "-an",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE)
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
         "-s", f"{cw}x{ch}", "-r", "24", "-i", "-",
         "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0",
         "-crf", "34", "-auto-alt-ref", "0", "-deadline", "good",
         "-cpu-used", "3", str(OUT_VIDEO)],
        stdin=subprocess.PIPE)
    n = 0
    while True:
        buf = dec.stdout.read(W * H * 3)
        if len(buf) < W * H * 3:
            break
        fr = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        a = alpha_bg(fr)
        alpha = Image.fromarray((a * 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(0.7))
        rgba = np.dstack([fr, np.asarray(alpha)])
        enc.stdin.write(rgba[cy:cy + ch, cx:cx + cw].tobytes())
        n += 1
    dec.wait()
    enc.stdin.close()
    enc.wait()
    print(f"video: {n} frames -> {OUT_VIDEO} ({OUT_VIDEO.stat().st_size//1024} KB)")


def make_empty_plate() -> None:
    card = Image.open(CARD).convert("RGB")
    a = np.asarray(card).astype(np.float32)
    h, w, _ = a.shape
    # Flat lipstick+cap occupy roughly x 45-75%, y 4-81% of the card.
    x0, x1 = int(w * 0.445), int(w * 0.755)
    y0, y1 = int(h * 0.03), int(h * 0.815)
    rng = np.random.default_rng(7)
    for yy in range(y0, y1):
        left = np.median(a[yy, x0 - 70:x0 - 12], axis=0)
        right = np.median(a[yy, x1 + 12:x1 + 70], axis=0)
        if left[1] > left[0]:  # emerald label rows: wall colour only
            left = right
        t = np.linspace(0, 1, x1 - x0)[:, None]
        a[yy, x0:x1] = left[None, :] * (1 - t) + right[None, :] * t
    # Wooden table top inside the patch: horizon rises gently to the
    # right; below it a walnut gradient sampled from the real table top,
    # above it the cream wall already filled. Soft edge, faint streaks.
    wood = np.median(a[int(h * 0.79):int(h * 0.815),
                       int(w * 0.82):int(w * 0.95)].reshape(-1, 3), axis=0)
    wood_dark = wood * np.array([0.72, 0.62, 0.55])
    xs = np.linspace(0, 1, x1 - x0)
    horizon = h * (0.782 - 0.018 * xs)
    for yy in range(int(h * 0.74), y1):
        depth = np.clip((yy - horizon) / (h * 0.045), 0, 1)
        streak = 1 + 0.05 * np.sin(xs * 90 + yy * 0.35)
        col = (wood[None, :] * (1 - depth[:, None])
               + wood_dark[None, :] * depth[:, None]) * streak[:, None]
        blend = np.clip((yy - horizon + 3) / 6, 0, 1)[:, None]
        a[yy, x0:x1] = a[yy, x0:x1] * (1 - blend) + col * blend
    # Feather the patch edges, add faint grain so it is not dead flat.
    patch = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    mask = Image.new("L", (w, h), 0)
    m = np.zeros((h, w), np.uint8)
    m[y0:y1, x0:x1] = 255
    mask = Image.fromarray(m).filter(ImageFilter.GaussianBlur(14))
    out = Image.composite(patch, card, mask)
    arr = np.asarray(out).astype(np.float32)
    grain = rng.normal(0, 1.1, (h, w, 1))
    region = np.asarray(mask).astype(np.float32)[..., None] / 255
    arr = np.clip(arr + grain * region, 0, 255).astype(np.uint8)
    Image.fromarray(arr).save(OUT_EMPTY, quality=90)
    print(f"empty plate -> {OUT_EMPTY} ({OUT_EMPTY.stat().st_size//1024} KB)")


if __name__ == "__main__":
    if "--plate-only" not in sys.argv:
        make_video()
    make_empty_plate()
