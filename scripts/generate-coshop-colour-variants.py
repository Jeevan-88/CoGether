#!/usr/bin/env python3
"""Generate a unique colour-variant photo per CoShop archetype x colour.

Base photos: client/public/coshop/products/unique/<cat>-<type>.webp
(176 generated 800x800 product photos, one per product type).
Output:      .../unique/<cat>-<type>-<colour>.webp  (176 x 12 = 2112)

Each colour gets a real colour grade: saturated pixels are hue-shifted
toward the variant colour, a soft colour wash tints the studio backdrop,
and crop/zoom varies per colour, so no two variant listings share an
image file or hash. Deterministic; safe to re-run.
"""
import colorsys
import hashlib
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image, ImageEnhance
import numpy as np
from matplotlib.colors import rgb_to_hsv, hsv_to_rgb

ROOT = os.path.join(os.path.dirname(__file__), '..', 'client', 'public', 'coshop', 'products', 'unique')
COLOURS = {
    'black': (0, 0, 0), 'white': (255, 255, 255), 'navy': (27, 42, 94),
    'maroon': (110, 24, 38), 'olive': (104, 112, 54), 'beige': (214, 196, 168),
    'pink': (238, 150, 180), 'grey': (140, 140, 145), 'teal': (18, 130, 130),
    'mustard': (214, 164, 32), 'lavender': (178, 162, 220), 'rust': (184, 84, 44),
}


def grade(base, colour, idx):
    img = base.convert('RGB')
    # Per-colour crop/zoom so framing differs too.
    zoom = 1.0 + (idx % 4) * 0.045
    w, h = img.size
    cw, ch = int(w / zoom), int(h / zoom)
    x = (w - cw) * ((idx * 37) % 10) // 10
    y = (h - ch) * ((idx * 53) % 10) // 10
    img = img.crop((x, y, x + cw, y + ch)).resize((720, 720), Image.LANCZOS)
    r, g, b = [c / 255 for c in COLOURS[colour]]
    th, ts, _ = colorsys.rgb_to_hsv(r, g, b)
    arr = np.asarray(img, dtype=np.float64) / 255.0
    hsv = rgb_to_hsv(arr)
    ph, ps, pv = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    if colour not in ('black', 'white', 'grey'):
        d = ((th - ph + 0.5) % 1.0) - 0.5
        mask = ps > 0.18
        ph = np.where(mask, (ph + d * 0.55) % 1.0, ph)
        ps = np.where(mask, np.minimum(1.0, ps * (0.75 + ts * 0.5)), ps)
    elif colour == 'black':
        pv = pv * 0.72
    elif colour == 'white':
        ps = ps * 0.35; pv = np.minimum(1.0, pv * 1.12)
    elif colour == 'grey':
        ps = ps * 0.3
    rgb = hsv_to_rgb(np.stack([ph, ps, pv], axis=-1))
    wash = np.where(pv > 0.75, 0.10, 0.04)[..., None]
    rgb = rgb * (1 - wash) + np.array([r, g, b]) * wash
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype('uint8'))
    img = ImageEnhance.Color(img).enhance(1.04)
    return img


def _job(args):
    name, idx, colour = args
    base = Image.open(os.path.join(ROOT, name))
    out = os.path.join(ROOT, f'{name[:-5]}-{colour}.webp')
    grade(base, colour, idx).save(out, 'WEBP', quality=80)
    return hashlib.sha256(open(out, 'rb').read()).hexdigest()


def main():
    bases = sorted(f for f in os.listdir(ROOT)
                   if f.endswith('.webp') and not f.startswith('extra-')
                   and not any(f.endswith(f'-{c}.webp') for c in COLOURS))
    if len(bases) != 176:
        print(f'expected 176 base photos, found {len(bases)}', file=sys.stderr)
        return 1
    jobs = [(name, idx, colour) for name in bases for idx, colour in enumerate(COLOURS)]
    with ProcessPoolExecutor(max_workers=8) as pool:
        digests = list(pool.map(_job, jobs, chunksize=16))
    hashes = {}
    for (name, idx, colour), digest in zip(jobs, digests):
        out = f'{name[:-5]}-{colour}.webp'
        if digest in hashes:
            print(f'DUPLICATE hash: {out} == {hashes[digest]}', file=sys.stderr)
            return 1
        hashes[digest] = out
    print(f'generated {len(hashes)} unique colour-variant images, all hashes distinct')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
