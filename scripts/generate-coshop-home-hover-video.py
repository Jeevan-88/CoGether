#!/usr/bin/env python3
"""Owner chair video -> transparent hover WebM + empty Home plate.

Same treatment as the Beauty lipstick (generate-coshop-beauty-hover-
video.py): the cream boucle chair rotating on a light studio background
is keyed out and encoded as VP9 with a real alpha channel, so on hover
it plays standing on the Home card's wooden table with the emerald
label and gold frame kept, and mouse-leave returns to the flat card.

The chair is cream-on-cream, so a plain colour key eats holes in the
boucle. The matte therefore combines distance-to-background-model with
local texture (boucle is high-frequency, the studio backdrop is smooth),
then closing + hole-fill + largest component. Below the chair base the
smooth studio floor/shadow is dropped (only textured chair and the warm
wooden feet survive). The watermark sparkle at frame right is cropped
out. No audio.

Also writes cat-home-empty.webp: the Home card with the flat chair
erased (cream wall interpolated per row, wooden table and emerald
label kept), so no flat double shows behind the moving chair.

Usage: python3 scripts/generate-coshop-home-hover-video.py [video.mp4]
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else (
    Path.home() / "workspace/user/media_library/video/81/"
    "814bab478bef9104cb3570fda4cd0625df7b5fdf884ed3d5f1a08b30f4889b23.mp4"
)
OUT_VIDEO = ROOT / "client/public/coshop/reference/cat-home-hover.webm"
CARD = ROOT / "client/public/coshop/reference/cat-home.webp"
OUT_EMPTY = ROOT / "client/public/coshop/reference/cat-home-empty.webp"
W, H = 1280, 720
CROP = (320, 120, 620, 540)  # x, y, w, h — chair area, watermark excluded

# Polynomial background model basis, fit from frame borders (as Beauty).
_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32)
_x, _y = _xx / W, _yy / H
_feats = [np.ones_like(_x), _x, _y, _x * _x, _x * _y, _y * _y,
          _x ** 3, _y ** 3, _x * _x * _y, _x * _y * _y]
_A = np.stack([f.ravel() for f in _feats], 1)
_mask = np.zeros((H, W), bool)
_mask[:40] = _mask[-25:] = True
_mask[:, :35] = _mask[:, -35:] = True
_IDX = np.where(_mask.ravel())[0][::7]
_coef = None


def bg_distance(fr: np.ndarray, refit: bool) -> np.ndarray:
    global _coef
    Y = fr.reshape(-1, 3).astype(np.float32)
    if refit or _coef is None:
        coef, *_ = np.linalg.lstsq(_A[_IDX], Y[_IDX], rcond=None)
        for _ in range(2):  # robust refit, drop product/shadow outliers
            d = np.linalg.norm(Y[_IDX] - _A[_IDX] @ coef, axis=1)
            keep = d < np.percentile(d, 70)
            coef, *_ = np.linalg.lstsq(_A[_IDX][keep], Y[_IDX][keep],
                                       rcond=None)
        _coef = coef
    bg = (_A @ _coef).reshape(H, W, 3)
    return np.linalg.norm(fr.astype(np.float32) - bg, axis=2)


def chair_alpha(fr: np.ndarray, refit: bool) -> np.ndarray:
    dist = bg_distance(fr, refit)
    a = np.clip((dist - 14) / 30, 0, 1)
    gray = fr.astype(np.float32).mean(2)
    blur = np.asarray(Image.fromarray(gray.astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(2))).astype(np.float32)
    tex = np.abs(gray - blur)
    texb = np.asarray(Image.fromarray(
        np.clip(tex * 8, 0, 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(3))).astype(np.float32) / 8
    score = a + np.clip((texb - 1.2) / 4, 0, 1) * 0.9
    mask = score > 0.32
    # Chair lives in this box; outside it is studio floor / watermark.
    mask[635:, :] = False
    mask[:, :300] = False
    mask[:, 930:] = False
    # Below the chair base the studio floor/shadow is smooth: keep only
    # textured boucle and the warm wooden feet there.
    warm = (fr[:, :, 0].astype(np.int16) - fr[:, :, 2].astype(np.int16) > 28) \
        & (gray < 175)
    low = np.zeros_like(mask)
    low[545:, :] = True
    mask[low & (texb < 2.0) & ~warm] = False
    mask = ndimage.binary_closing(mask, structure=np.ones((9, 9)))
    mask = ndimage.binary_fill_holes(mask)
    lab, n = ndimage.label(mask)
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        mask = lab == (1 + np.argmax(sizes))
    mask = ndimage.binary_opening(mask, structure=np.ones((3, 3)))
    mask = ndimage.binary_fill_holes(mask)
    mask[low & (texb < 2.0) & ~warm] = False
    lab, n = ndimage.label(mask)
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        mask = lab == (1 + np.argmax(sizes))
    alpha = Image.fromarray((mask * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(1.2))
    return np.asarray(alpha).astype(np.float32) / 255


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
    prev = None
    while True:
        buf = dec.stdout.read(W * H * 3)
        if len(buf) < W * H * 3:
            break
        fr = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        # Backdrop is static; refitting the model every second is plenty.
        a = chair_alpha(fr, refit=(n % 24 == 0))
        if prev is not None:  # temporal smoothing, no edge flicker
            a = 0.65 * a + 0.35 * prev
        prev = a
        rgba = np.dstack([fr, (a * 255).astype(np.uint8)])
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
    # Flat chair occupies roughly x 12-88%, y 4-84% of the card; the
    # emerald Home label (bottom-left) and wooden table stay.
    x0, x1 = int(w * 0.10), int(w * 0.90)
    y0, y1 = int(h * 0.03), int(h * 0.90)
    rng = np.random.default_rng(11)
    lefts, rights = [], []
    for yy in range(y0, y1):
        left = np.median(a[yy, max(0, x0 - 26):x0 - 4], axis=0)
        right = np.median(a[yy, x1 + 4:min(w, x1 + 26)], axis=0)
        if left[1] > left[0] + 6:  # label rows: wall colour only
            left = right
        if right[1] > right[0] + 6:  # leaf rows top-right
            right = left
        lefts.append(left)
        rights.append(right)
    # Smooth row colours vertically (leaf/label rows otherwise streak)
    # and keep the wall warm: green never exceeds red in the patch.
    lefts = ndimage.median_filter(np.array(lefts), size=(21, 1))
    rights = ndimage.median_filter(np.array(rights), size=(21, 1))
    for arr in (lefts, rights):
        arr[:, 1] = np.minimum(arr[:, 1], arr[:, 0])
    for i, yy in enumerate(range(y0, y1)):
        t = np.linspace(0, 1, x1 - x0)[:, None]
        a[yy, x0:x1] = lefts[i][None, :] * (1 - t) + rights[i][None, :] * t
    # Wooden table top inside the patch: horizon near y 82%, walnut
    # gradient sampled from the real table at the card edges.
    wood = np.median(a[int(h * 0.82):int(h * 0.86),
                       int(w * 0.90):int(w * 0.98)].reshape(-1, 3), axis=0)
    wood = np.clip(wood * 1.18, 0, 255)
    wood_dark = wood * np.array([0.72, 0.62, 0.55])
    xs = np.linspace(0, 1, x1 - x0)
    horizon = h * (0.815 - 0.012 * xs)
    for yy in range(int(h * 0.76), y1):
        depth = np.clip((yy - horizon) / (h * 0.05), 0, 1)
        streak = 1 + 0.05 * np.sin(xs * 80 + yy * 0.35)
        col = (wood[None, :] * (1 - depth[:, None])
               + wood_dark[None, :] * depth[:, None]) * streak[:, None]
        blend = np.clip((yy - horizon + 3) / 6, 0, 1)[:, None]
        a[yy, x0:x1] = a[yy, x0:x1] * (1 - blend) + col * blend
    patch = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    m = np.zeros((h, w), np.uint8)
    m[y0:y1, x0:x1] = 255
    mask = Image.fromarray(m).filter(ImageFilter.GaussianBlur(8))
    out = Image.composite(patch, card, mask)
    # Restore the exact emerald label and top-right leaves from the
    # original card (only their green pixels, dilated a touch), so the
    # patch never eats the label or smears the foliage.
    orig = np.asarray(card).astype(np.int16)
    green = (orig[:, :, 1] > orig[:, :, 0] + 18) & (orig[:, :, 1] > 55)
    keep = np.zeros((h, w), bool)
    keep[int(h * 0.68):, :int(w * 0.48)] = green[int(h * 0.68):,
                                                 :int(w * 0.48)]
    keep[:int(h * 0.38), int(w * 0.78):] = green[:int(h * 0.38),
                                                  int(w * 0.78):]
    keep = ndimage.binary_dilation(keep, structure=np.ones((5, 5)))
    keep = ndimage.binary_fill_holes(keep)  # white label icon/text inside
    # Exact label pill (measured on the card) restored whole, so its
    # smooth edge/icon/text survive untouched.
    pill = Image.new("L", (w, h), 0)
    ImageDraw.Draw(pill).rounded_rectangle(
        [w * 0.052, h * 0.728, w * 0.430, h * 0.928],
        radius=h * 0.10, fill=255)
    keep = keep | (np.asarray(pill) > 0)
    keep_img = Image.fromarray((keep * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(1.5))
    out = Image.composite(card, out, keep_img)
    arr = np.asarray(out).astype(np.float32)
    grain = rng.normal(0, 1.1, (h, w, 1))
    region = np.asarray(mask).astype(np.float32)[..., None] / 255
    arr = np.clip(arr + grain * region, 0, 255).astype(np.uint8)
    # Upscale 3x like the Beauty plate so the card stays crisp.
    Image.fromarray(arr).resize((w * 3, h * 3), Image.LANCZOS).save(
        OUT_EMPTY, quality=90)
    print(f"empty plate -> {OUT_EMPTY} ({OUT_EMPTY.stat().st_size//1024} KB)")


if __name__ == "__main__":
    if "--plate-only" not in sys.argv:
        make_video()
    make_empty_plate()
