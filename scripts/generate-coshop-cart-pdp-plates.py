#!/usr/bin/env python3
"""CoShop cart + PDP plates from the owner's exact reference images.

Owner instruction (2026-12-21, same as catalogue cupboard): keep the exact
reference image and overlay the live content on top; do NOT reconstruct
marble/wooden surfaces. So the ivory Calacatta marble, liquid-gold veins,
walnut slats/trust bar, card borders/shadows and the PDP wooden pedestal
are preserved pixel-for-pixel. Only the areas the live UI occupies are
blanked/inpainted, so no fake reference product, price, GST row, Apple
Pay button or free-delivery claim can ever show through:

  cart  image-1302dcbb.png 1672x941, plate cropped below the reference
        nav (the site header sits there) -> 1672x841
        heading inpainted; items-card + summary-card interiors blanked
        cream (borders kept); trust-bar interior diffusion-filled from
        its own walnut margins (wood kept, false claims removed).
  pdp   image-f365b1e8.png 1740x904, plate cropped below the reference
        header/category pills (the site header has both) -> 1740x719
        gallery product area + thumb slots blanked cream (frame and
        walnut pedestal kept); details text/button area inpainted
        marble (bottom veins + side slats kept).

Usage: python3 scripts/generate-coshop-cart-pdp-plates.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path.home() / "workspace/user/media_library/image"
OUT = ROOT / "client/public/coshop"


def inpaint(img: np.ndarray, mask: np.ndarray, right_only=False) -> np.ndarray:
    """Multi-scale diffusion fill (same technique as the marble plate):
    masked pixels take a smooth continuation of the surroundings;
    unmasked pixels are never touched."""
    work = img.astype(np.float32).copy()
    h, w = mask.shape
    xs = np.arange(w)
    for y in range(h):
        row_mask = mask[y]
        if not row_mask.any() or row_mask.all():
            continue
        for ch in range(3):
            if right_only:
                # Left margin is gallery foliage; fill from the marble
                # margin on the right only, else a green smear appears.
                right = xs[~row_mask & (xs > np.where(row_mask)[0].max())]
                work[y, row_mask, ch] = work[y, right[:60], ch].mean()
            else:
                work[y, :, ch] = np.interp(xs, xs[~row_mask], work[y, ~row_mask, ch])
    for radius in (24, 16, 12, 8, 6, 4, 3, 2):
        blurred = np.asarray(
            Image.fromarray(np.clip(work, 0, 255).astype(np.uint8)).filter(
                ImageFilter.GaussianBlur(radius))
        ).astype(np.float32)
        work[mask] = blurred[mask]
    rng = np.random.default_rng(7)
    grain = rng.normal(0, 1.6, mask.shape[:2])[..., None]
    blotch = np.asarray(
        Image.fromarray(rng.integers(0, 255, mask.shape[:2], dtype=np.uint8))
        .filter(ImageFilter.GaussianBlur(90))
    ).astype(np.float32)[..., None]
    work[mask] += (grain + (blotch - 128) * 0.045)[mask]
    out = img.astype(np.float32).copy()
    out[mask] = work[mask]
    return np.clip(out, 0, 255).astype(np.uint8)


def blank_cream(img: Image.Image, boxes, radius=24):
    """Blank card interiors to warm cream, inset so the reference card's
    own gold edge + shadow stay untouched."""
    mask = Image.new("L", img.size, 0)
    draw = ImageDraw.Draw(mask)
    for (x0, y0, x1, y1) in boxes:
        draw.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=255)
    grad = np.zeros((img.height, img.width, 3), dtype=np.float32)
    top = np.array([253, 248, 238], dtype=np.float32)
    bottom = np.array([250, 243, 230], dtype=np.float32)
    t = np.linspace(0, 1, img.height, dtype=np.float32)[:, None, None]
    grad[:] = top[None, None, :] * (1 - t) + bottom[None, None, :] * t
    rng = np.random.default_rng(11)
    grad += rng.normal(0, 1.2, grad.shape[:2])[..., None]
    overlay = Image.fromarray(np.clip(grad, 0, 255).astype(np.uint8))
    img.paste(overlay, (0, 0), mask.filter(ImageFilter.GaussianBlur(1.2)))
    return img


def save(img: Image.Image, name: str):
    img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=55, threshold=2))
    path = OUT / name
    img.save(path, "WEBP", quality=88, method=6)
    print(f"wrote {path} {img.size} {path.stat().st_size // 1024} KB")


def cart_plate():
    ref = Image.open(MEDIA / "image-1302dcbb.png").convert("RGB")
    assert ref.size == (1672, 941), ref.size
    arr = np.asarray(ref)
    mask = np.zeros(arr.shape[:2], dtype=bool)
    mask[118:238, 82:560] = True        # "Your Cart (3)" heading + subtitle
    mask[824:894, 74:1012] = True       # trust-bar claims (wood margins feed fill)
    img = Image.fromarray(inpaint(arr, mask))
    img = blank_cream(img, [
        (74, 268, 1022, 787),           # items card interior
        (1051, 268, 1592, 829),         # order summary interior
    ], radius=26)
    save(img.crop((0, 100, 1672, 941)), "cart-reference-plate.webp")


def pdp_plate():
    ref = Image.open(MEDIA / "image-f365b1e8.png").convert("RGB")
    assert ref.size == (1740, 904), ref.size
    arr = np.asarray(ref)
    mask = np.zeros(arr.shape[:2], dtype=bool)
    mask[228:762, 748:1585] = True      # brand/title/desc/price/buttons area
    mask[752:838, 995:1360] = True     # reference Save/Share pills (live ones overlay)
    seeded = arr.astype(np.float32).copy()
    for y in range(seeded.shape[0]):
        if mask[y].any():
            seeded[y, mask[y]] = arr[y, 1600:1700].mean(axis=0)
    img = Image.fromarray(inpaint(seeded.astype(np.uint8), mask, right_only=True))
    img = blank_cream(img, [
        (180, 240, 728, 688),           # gallery product area (pedestal below kept)
        (80, 242, 176, 662),            # thumbnail slots
    ], radius=22)
    save(img.crop((0, 196, 1740, 904)), "pdp-reference-plate.webp")


if __name__ == "__main__":
    cart_plate()
    pdp_plate()
