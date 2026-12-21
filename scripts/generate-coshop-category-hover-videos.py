#!/usr/bin/env python3
"""Owner category videos (Women/Men/Fitness/Baby/Toys/Pets/Food) -> transparent hover WebMs + empty plates.

Same treatment as Beauty/Home: each product video (floral dress /
emerald shirt rotating on a dark studio background) is keyed by fitting
a smooth polynomial model of the backdrop from the frame borders and
taking alpha from distance to that model; encoded VP9 with a real alpha
channel, watermark sparkle cropped out, no audio. On hover the product
plays half out of the card (shop.com style, CSS overflow visible);
mouse-leave returns to the flat original card.

Also writes cat-<id>-empty.webp: the category card with the flat
product erased (cream wall interpolated per row, wooden table and
emerald label pill restored exact), so no flat double shows behind
the moving product.

Usage: python3 scripts/generate-coshop-category-hover-videos.py [women|men]
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
W, H = 1280, 720

JOBS = {
    "women": {
        "src": Path.home() / "workspace/user/media_library/video/6d/"
               "6db8238201ac545790195a0b6f1e4bb2847e317938373858e635e0e3836de8ea.mp4",
        "crop": (330, 20, 620, 680),   # twirl skirt included, watermark out
        "patch": (0.17, 0.87),         # flat dress x-range in card
        "pill": (0.052, 0.728, 0.455, 0.928),
    },
    "men": {
        "src": Path.home() / "workspace/user/media_library/video/19/"
               "19883f0113d5849dd8d8427364dcbee495115cb8a51f7eb2e3558e4d1cd79f53.mp4",
        "crop": (300, 0, 680, 720),    # spread sleeves + zoom included
        "patch": (0.20, 0.84),         # flat shirt x-range in card
        "pill": (0.052, 0.728, 0.365, 0.928),
    },
    "fitness": {
        "src": Path.home() / "workspace/user/media_library/video/e2/"
               "e25dc61ca407d83ac9a0e5d4ee58a866b965ad0cd82b4d38b797efa68b2a3110.mp4",
        "crop": (80, 40, 1000, 640),
        "patch": (0.08, 0.96),
        "pill": (0.052, 0.728, 0.615, 0.928),
    },
    "baby-toddler": {
        "src": Path.home() / "workspace/user/media_library/video/c1/"
               "c17389a611465831481e0e9fcfa6448750b172eed02be93a1fa9786e5b09d459.mp4",
        "crop": (80, 60, 1120, 640),
        "patch": (0.18, 0.88),
        "pill": (0.052, 0.728, 0.555, 0.928),
    },
    "toys-games": {
        "src": Path.home() / "workspace/user/media_library/video/52/"
               "52495cb5fb7ce83319dafcb3078cef79c8ee5a8ae02daa81b81d0190327f8654.mp4",
        "crop": (140, 220, 980, 460),
        "patch": (0.18, 0.97),
        "pill": (0.052, 0.728, 0.525, 0.928),
    },
    "pet-supplies": {
        "src": Path.home() / "workspace/user/media_library/video/de/"
               "dee6acdadd50eea35d64471d6f7493d260afa3b3f21d8a0d101b6395ff1cfbdc.mp4",
        "crop": (140, 100, 980, 500),
        "patch": (0.10, 0.88),
        "pill": (0.052, 0.728, 0.465, 0.928),
    },
    "food-drinks": {
        "src": Path.home() / "workspace/user/media_library/video/3b/"
               "3b77349fc62b500c28c3f77fa58e7acf37e500147e9671be7f67b22e0274c0a2.mp4",
        "crop": (140, 140, 920, 520),
        "patch": (0.20, 0.82),
        "pill": (0.052, 0.728, 0.505, 0.928),
    },
    "sporting": {
        "src": Path.home() / "workspace/user/media_library/video/00/"
               "00a8f4453a04a7a1e0d632c9e0720b4ad1676ed6e89febd0dc22e3c807bf3ffc.mp4",
        "crop": (220, 20, 700, 680),
        "patch": (0.10, 0.92),
        "pill": (0.052, 0.728, 0.555, 0.928),
    },
}

_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32)
_x, _y = _xx / W, _yy / H
_feats = [np.ones_like(_x), _x, _y, _x * _x, _x * _y, _y * _y,
          _x ** 3, _y ** 3, _x * _x * _y, _x * _y * _y]
_A = np.stack([f.ravel() for f in _feats], 1)
_mask = np.zeros((H, W), bool)
_mask[:40] = _mask[-25:] = True
_mask[:, :35] = _mask[:, -35:] = True
_IDX = np.where(_mask.ravel())[0][::7]


def alpha_bg(fr: np.ndarray, coef, cat: str) -> tuple:
    Y = fr.reshape(-1, 3).astype(np.float32)
    if coef is None:
        coef, *_ = np.linalg.lstsq(_A[_IDX], Y[_IDX], rcond=None)
        for _ in range(2):
            d = np.linalg.norm(Y[_IDX] - _A[_IDX] @ coef, axis=1)
            keep = d < np.percentile(d, 70)
            coef, *_ = np.linalg.lstsq(_A[_IDX][keep], Y[_IDX][keep],
                                       rcond=None)
    bg = (_A @ coef).reshape(H, W, 3)
    dist = np.linalg.norm(fr.astype(np.float32) - bg, axis=2)
    # Backdrop has a centre glow the border model underestimates, so a
    # plain distance key leaves a grey haze rectangle. Gate it with the
    # product's own signal: dress is bright, shirt is saturated green.
    a = np.clip((dist - 30) / 22, 0, 1)
    lum = fr.astype(np.float32).mean(2)
    green = fr[:, :, 1].astype(np.float32) - fr[:, :, 0].astype(np.float32)
    if cat in ("women", "sporting"):
        a = np.maximum(a, np.clip((lum - 78) / 34, 0, 1))
        a[lum < 62] = 0
    elif cat in ("men", "fitness", "pet-supplies"):
        # Emerald + gold on dark: green saturation or warm brightness.
        warm = fr[:, :, 0].astype(np.float32) - fr[:, :, 2].astype(np.float32)
        a = np.maximum(a, np.clip((green - 7) / 16, 0, 1))
        a = np.maximum(a, np.clip((warm - 18) / 30, 0, 1) * np.clip((lum - 55) / 40, 0, 1))
        a[(green < 3) & (warm < 12)] = np.minimum(a[(green < 3) & (warm < 12)], 0.15)
        filled = ndimage.binary_fill_holes(a > 0.5)
        a = np.maximum(a, filled * 0.97)
    elif cat == "food-drinks":
        sat = fr.max(2).astype(np.float32) - fr.min(2).astype(np.float32)
        a = np.maximum(a, np.clip((sat - 22) / 30, 0, 1))
        a[sat < 14] = np.minimum(a[sat < 14], 0.12)
        filled = ndimage.binary_fill_holes(a > 0.5)
        a = np.maximum(a, filled * 0.97)
    else:
        # Cream-on-cream (teddy/towels, controller/blocks): boucle-like
        # texture + distance, closing/fill, keep big components only,
        # drop the smooth studio floor below the product base.
        blur = np.asarray(Image.fromarray(lum.astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(2))).astype(np.float32)
        tex = np.abs(lum - blur)
        texb = np.asarray(Image.fromarray(
            np.clip(tex * 8, 0, 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(3))).astype(np.float32) / 8
        score = np.clip((dist - 14) / 30, 0, 1) + np.clip((texb - 1.2) / 4, 0, 1) * 0.9
        # Saturated green parts (bow, controller trim, blocks) are sure.
        score = np.maximum(score, np.clip((green - 7) / 16, 0, 1) * 1.2)
        mask = score > (0.62 if cat == "baby-toddler" else 0.45)
        mask[685:, :] = False
        mask[575:, 1100:] = False  # watermark sparkle
        low = np.zeros_like(mask)
        low[620:, :] = True
        mask[low & (texb < 2.0)] = False
        mask = ndimage.binary_closing(mask, structure=np.ones((5, 5)) if cat == "baby-toddler" else np.ones((9, 9)))
        mask = ndimage.binary_fill_holes(mask)
        lab, n = ndimage.label(mask)
        if n:
            sizes = ndimage.sum(mask, lab, range(1, n + 1))
            keep = np.where(sizes > (15000 if cat == "baby-toddler" else 6000))[0] + 1
            mask = np.isin(lab, keep)
        mask = ndimage.binary_opening(mask, structure=np.ones((3, 3)))
        mask = ndimage.binary_fill_holes(mask)
        mask[low & (texb < 2.0)] = False
        a = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
    return a, coef


def make_video(cat: str, job: dict) -> None:
    cx, cy, cw, ch = job["crop"]
    out = ROOT / f"client/public/coshop/reference/cat-{cat}-hover.webm"
    dec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", str(job["src"]), "-an",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE)
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
         "-s", f"{cw}x{ch}", "-r", "24", "-i", "-",
         "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0",
         "-crf", "37", "-auto-alt-ref", "0", "-deadline", "good",
         "-cpu-used", "3", str(out)],
        stdin=subprocess.PIPE)
    n, coef, prev = 0, None, None
    while True:
        buf = dec.stdout.read(W * H * 3)
        if len(buf) < W * H * 3:
            break
        fr = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        a, coef = alpha_bg(fr, coef if n % 24 else None, cat)
        alpha = np.asarray(Image.fromarray(
            (a * 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
        if prev is not None:
            alpha = 0.65 * alpha + 0.35 * prev
        prev = alpha
        rgba = np.dstack([fr, (alpha * 255).astype(np.uint8)])
        enc.stdin.write(rgba[cy:cy + ch, cx:cx + cw].tobytes())
        n += 1
    dec.wait()
    enc.stdin.close()
    enc.wait()
    print(f"{cat} video: {n} frames -> {out} ({out.stat().st_size//1024} KB)")


def make_empty_plate(cat: str, job: dict) -> None:
    card_path = ROOT / f"client/public/coshop/reference/cat-{cat}.webp"
    out_path = ROOT / f"client/public/coshop/reference/cat-{cat}-empty.webp"
    card = Image.open(card_path).convert("RGB")
    a = np.asarray(card).astype(np.float32)
    h, w, _ = a.shape
    x0, x1 = int(w * job["patch"][0]), int(w * job["patch"][1])
    y0, y1 = 0, int(h * 0.92)
    rng = np.random.default_rng(11)
    lefts, rights = [], []
    for yy in range(y0, y1):
        left = np.median(a[yy, max(0, x0 - 30):x0 - 4], axis=0)
        right = np.median(a[yy, x1 + 4:min(w, x1 + 30)], axis=0)
        if left[1] > left[0] + 6:
            left = right
        if right[1] > right[0] + 6:
            right = left
        lefts.append(left)
        rights.append(right)
    lefts = ndimage.median_filter(np.array(lefts), size=(21, 1))
    rights = ndimage.median_filter(np.array(rights), size=(21, 1))
    for arr in (lefts, rights):
        arr[:, 1] = np.minimum(arr[:, 1], arr[:, 0])
    for i, yy in enumerate(range(y0, y1)):
        t = np.linspace(0, 1, x1 - x0)[:, None]
        a[yy, x0:x1] = lefts[i][None, :] * (1 - t) + rights[i][None, :] * t
    # Wooden table top inside the patch.
    wood = np.median(a[int(h * 0.82):int(h * 0.86),
                       int(w * 0.90):int(w * 0.98)].reshape(-1, 3), axis=0)
    wood = np.clip(wood * 1.18, 0, 255)
    wood_dark = wood * np.array([0.72, 0.62, 0.55])
    xs = np.linspace(0, 1, x1 - x0)
    horizon = h * (0.815 - 0.012 * xs)
    for yy in range(int(h * 0.76), y1):
        depth = np.clip((yy - horizon) / (h * 0.05), 0, 1)
        streak = 1 + 0.02 * np.sin(xs * 24 + yy * 0.35)
        col = (wood[None, :] * (1 - depth[:, None])
               + wood_dark[None, :] * depth[:, None]) * streak[:, None]
        blend = np.clip((yy - horizon + 3) / 6, 0, 1)[:, None]
        a[yy, x0:x1] = a[yy, x0:x1] * (1 - blend) + col * blend
    patch = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    m = np.zeros((h, w), np.uint8)
    m[y0:y1, x0:x1] = 255
    mask = Image.fromarray(m).filter(ImageFilter.GaussianBlur(8))
    out = Image.composite(patch, card, mask)
    # Exact emerald label pill restored whole.
    px0, py0, px1, py1 = job["pill"]
    pill = Image.new("L", (w, h), 0)
    ImageDraw.Draw(pill).rounded_rectangle(
        [w * px0, h * py0, w * px1, h * py1], radius=h * 0.10, fill=255)
    out = Image.composite(card, out, pill.filter(ImageFilter.GaussianBlur(1)))
    arr = np.asarray(out).astype(np.float32)
    grain = rng.normal(0, 1.1, (h, w, 1))
    region = np.asarray(mask).astype(np.float32)[..., None] / 255
    arr = np.clip(arr + grain * region, 0, 255).astype(np.uint8)
    Image.fromarray(arr).resize((w * 3, h * 3), Image.LANCZOS).save(
        out_path, quality=90)
    print(f"{cat} empty plate -> {out_path} ({out_path.stat().st_size//1024} KB)")


if __name__ == "__main__":
    cats = [c for c in sys.argv[1:] if c in JOBS] or list(JOBS)
    for cat in cats:
        if "--plate-only" not in sys.argv:
            make_video(cat, JOBS[cat])
        make_empty_plate(cat, JOBS[cat])
