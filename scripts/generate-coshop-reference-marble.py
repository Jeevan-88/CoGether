#!/usr/bin/env python3
"""Reconstruct CoShop category marble from the owner's reference image.

The reference IS the material specification: its ivory Calacatta surface and
liquid-gold veins (upper-left diagonal, upper-centre branching formation,
upper-right sweep) are preserved pixel-for-pixel. Only the areas hidden
behind category cards / heading text are diffusion-inpainted, and those
areas sit behind the live cards again. The 10 category cards are also
re-cropped from this same reference (curved walnut wooden bases, emerald accents).

Usage: python3 scripts/generate-coshop-reference-marble.py [reference.png]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
REF = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "workspace/user/media_library/image/image-72fbbbbd.png"
OUT = ROOT / "client/public/coshop"
CARDS = OUT / "reference"

# Card geometry measured on the 1849x851 reference.
COLS = [64, 415, 765, 1113, 1460]
ROWS = [147, 408]
CARD_W, CARD_H = 334, 230
NAMES = [
    ["beauty", "women", "men", "home", "fitness"],
    ["baby-toddler", "sporting", "food-drinks", "toys-games", "pet-supplies"],
]
PLATE_H = 685  # just below row 2, above the reference "Beauty" row


def inpaint(img: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Multi-scale diffusion fill: masked pixels take a smooth continuation
    of the surrounding marble; unmasked pixels are never touched. The mask
    edge is feathered and fine mineral grain is added inside the fill so no
    ghost rectangle of the removed cards remains."""
    work = img.astype(np.float32).copy()
    # Per-row interpolation between the marble margins either side of the
    # mask, so fill tone/vignette matches the surrounding surface.
    h, w = mask.shape
    xs = np.arange(w)
    for y in range(h):
        row_mask = mask[y]
        if not row_mask.any() or row_mask.all():
            continue
        for ch in range(3):
            work[y, :, ch] = np.interp(xs, xs[~row_mask], work[y, ~row_mask, ch])
    for radius in (24, 16, 12, 8, 6, 4, 3, 2):
        blurred = np.asarray(
            Image.fromarray(work.astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
        ).astype(np.float32)
        work[mask] = blurred[mask]
    # Fine grain + faint warm mineral variation inside the fill only.
    rng = np.random.default_rng(7)
    grain = rng.normal(0, 1.6, mask.shape[:2])[..., None]
    blotch = np.asarray(
        Image.fromarray(rng.integers(0, 255, mask.shape[:2], dtype=np.uint8))
        .filter(ImageFilter.GaussianBlur(90))
    ).astype(np.float32)[..., None]
    work[mask] += (grain + (blotch - 128) * 0.045)[mask]
    # Hard composite (feathering resurrects heading/shadow ghosts); the
    # diffusion fill already matches the surrounding marble tone.
    out = img.astype(np.float32).copy()
    out[mask] = work[mask]
    return np.clip(out, 0, 255).astype(np.uint8)


def main() -> None:
    ref = Image.open(REF).convert("RGB")
    assert ref.size == (1849, 851), f"unexpected reference size {ref.size}"
    arr = np.asarray(ref)

    # 1) Exact category cards from this reference.
    CARDS.mkdir(parents=True, exist_ok=True)
    for r, y in enumerate(ROWS):
        for c, x in enumerate(COLS):
            card = ref.crop((x, y, x + CARD_W, y + CARD_H))
            card.save(CARDS / f"cat-{NAMES[r][c]}.webp", quality=92, method=6)
    print("cards: 10 re-cropped", CARD_W, "x", CARD_H)

    # 2) Marble plate: mask cards + heading, inpaint, crop below row 2.
    mask = np.zeros(arr.shape[:2], dtype=bool)
    for y in ROWS:
        for x in COLS:
            # Include the card's contact shadow below / beside it.
            mask[max(y - 10, 0):y + CARD_H + 30, max(x - 10, 0):x + CARD_W + 10] = True
    mask[38:108, 78:375] = True  # "Categories >" heading text
    filled = inpaint(arr, mask)
    plate = Image.fromarray(filled).crop((0, 0, 1849, PLATE_H))
    # Gentle sharpen so metallic vein highlights stay crisp at full width.
    plate = plate.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
    plate.save(OUT / "marble-reference-plate.webp", quality=90, method=6)
    print("plate:", plate.size, "->", OUT / "marble-reference-plate.webp")

    # 3) Bottom strip plate: Beauty heading row ground with the curved
    # walnut perfume display + foliage at bottom-right preserved; only the
    # reference heading text and search pill are inpainted (live heading +
    # functional search sit there instead).
    bmask = np.zeros(arr.shape[:2], dtype=bool)
    bmask[748:851, 70:430] = True    # "Beauty" heading
    bmask[758:842, 555:1260] = True  # search pill
    bottom = Image.fromarray(inpaint(arr, bmask)).crop((0, PLATE_H, 1849, 851))
    bottom = bottom.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
    bottom.save(OUT / "marble-reference-bottom.webp", quality=90, method=6)
    print("bottom:", bottom.size, "->", OUT / "marble-reference-bottom.webp")


if __name__ == "__main__":
    main()
