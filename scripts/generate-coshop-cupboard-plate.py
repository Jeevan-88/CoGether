#!/usr/bin/env python3
"""CoShop catalogue cupboard plate from the owner's reference image.

Owner instruction (2026-12-21): keep the exact reference image and overlay
the live product cards on top of it; do NOT reconstruct wooden surfaces.
So the walnut cupboard, shelf planks, LED glow, slat pillars, hanging
plants and marble edges are preserved pixel-for-pixel from the reference
(image-9117a7ef.png, 1742x903). The only pixels changed are the faces of
the 8 reference cards, blanked to plain cream: the live cards overlay
those exact slots, and an empty slot (last bay / filtered results) must
never show a fake reference product, price or "Buy on Nykaa" button.

Card geometry measured on the reference (see CoShopPremium.css bay rules,
which position live cards over these same slots in %):
  columns x/w: 141/345, 529/339, 904/343, 1291/337
  rows    y/h: 28/374, 456/373

Usage: python3 scripts/generate-coshop-cupboard-plate.py [reference.png]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
REF = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "workspace/user/media_library/image/image-9117a7ef.png"
OUT = ROOT / "client/public/coshop/catalogue-cupboard-plate.webp"

COLS = [(141, 345), (529, 339), (904, 343), (1291, 337)]
ROWS = [(28, 374), (456, 373)]
RADIUS = 26


def main() -> None:
    img = Image.open(REF).convert("RGB")
    assert img.size == (1742, 903), f"unexpected reference size {img.size}"

    # Blank card faces only, inset 2px so the reference card's own gold
    # edge and contact shadow stay untouched. Fill is a warm cream
    # gradient (photo area beige -> info area ivory) with fine grain, so
    # an uncovered slot reads as an empty cream card on the shelf.
    overlay = Image.new("RGB", img.size, (0, 0, 0))
    mask = Image.new("L", img.size, 0)
    draw = ImageDraw.Draw(mask)
    for y, h in ROWS:
        for x, w in COLS:
            draw.rounded_rectangle([x + 2, y + 2, x + w - 3, y + h - 3], radius=RADIUS, fill=255)

    grad = np.zeros((img.height, img.width, 3), dtype=np.float32)
    top = np.array([246, 231, 210], dtype=np.float32)     # warm beige photo area
    bottom = np.array([255, 252, 244], dtype=np.float32)  # ivory info area
    for y, h in ROWS:
        t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
        grad[y:y + h] = top[None, None, :] * (1 - t) + bottom[None, None, :] * t
    rng = np.random.default_rng(11)
    grad += rng.normal(0, 1.4, grad.shape[:2])[..., None]
    overlay = Image.fromarray(np.clip(grad, 0, 255).astype(np.uint8))

    img.paste(overlay, (0, 0), mask.filter(ImageFilter.GaussianBlur(1.2)))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "WEBP", quality=86, method=6)
    print(f"wrote {OUT} {img.size} {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
