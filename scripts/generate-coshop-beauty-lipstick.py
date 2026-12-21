#!/usr/bin/env python3
"""Composite the owner-approved generated lipstick onto the Beauty card.

The generated product photo (red lipstick + gold cap on cream) is cut out by
flood-filling its cream background from the borders, so only the product
remains. The old lipstick is erased from the exact reference Beauty card
(cream wall interpolated per row; wooden base, emerald label and gold frame
untouched) and the cut-out is stood on the same wooden base with a soft
contact shadow. Output overwrites client/public/coshop/reference/cat-beauty.webp
at 3x card size for retina sharpness.

Usage: python3 scripts/generate-coshop-beauty-lipstick.py [generated.webp]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else (
    Path.home() / "workspace/imagine_media/"
    "media-generation-no-screenshot-generated-image-0-339bc001-df1b-4ee3-b5fe-d7e165b97437.webp"
)
REF = Path.home() / "workspace/user/media_library/image/image-72fbbbbd.png"
OUT = ROOT / "client/public/coshop/reference/cat-beauty.webp"
SCALE = 3
CARD_W, CARD_H = 334, 230


def cutout(src: Image.Image) -> Image.Image:
    """RGBA product only: cream background flood-filled from the borders."""
    a = np.asarray(src.convert("RGB")).astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # Cream studio background: bright, low chroma. Gold/red product is not.
    bg_cand = (b > 185) & ((r - b) < 48) & ((r - g) < 28)
    lab, _ = ndimage.label(bg_cand)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, border[border > 0])
    fg = ~bg
    lab2, n2 = ndimage.label(fg)
    sizes = ndimage.sum(fg, lab2, range(1, n2 + 1))
    keep = lab2 == (np.argmax(sizes) + 1)
    # Drop the pale floor-shadow tail trailing right of the tube base
    # (x>=1330 only, so the gold base band itself is never eaten).
    shadow = (b > 165) & ((r - b) < 55)
    keep[1580:, 1330:] &= ~shadow[1580:, 1330:]
    # Erode a touch to kill the cream fringe, then feather the alpha edge.
    keep = ndimage.binary_erosion(keep, iterations=2)
    alpha = ndimage.gaussian_filter(keep.astype(np.float32), 1.4)
    alpha = np.clip(alpha, 0, 1)
    ys, xs = np.where(alpha > 0.02)
    rgba = np.dstack([a.astype(np.uint8), (alpha * 255).astype(np.uint8)])
    return Image.fromarray(rgba).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def erase_old_lipstick(card: Image.Image) -> Image.Image:
    """Remove the reference lipstick; keep wood, label and gold frame.

    The whole cream wall is rebuilt as a smooth gradient fitted to the
    reference wall colours (bright left, warmer right), so no patch edge
    can show. The old gold base disc on the wood is covered with clean
    wooden-base pixels cloned from the Men card (same base design).
    """
    a = np.asarray(card.convert("RGB")).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Fit wall colour ~ f(x, y) on known wall pixels (left + right of product).
    sample = np.zeros((h, w), dtype=bool)
    sample[14:140, 14:108] = True
    sample[14:176, 272:322] = True
    sx, sy = xx[sample] / w, yy[sample] / h
    feats = np.stack([np.ones_like(sx), sx, sy, sx * sx, sx * sy], axis=1)
    wall = np.zeros_like(a)
    fx, fy = xx / w, yy / h
    full = np.stack([np.ones_like(fx), fx, fy, fx * fx, fx * fy], axis=-1)
    for ch in range(3):
        coef, *_ = np.linalg.lstsq(feats, a[..., ch][sample], rcond=None)
        wall[..., ch] = full @ coef
    rng = np.random.default_rng(11)
    wall += rng.normal(0, 1.1, (h, w, 1))  # fine mineral grain

    filled = a.copy()
    filled[8:184, 8:326] = wall[8:184, 8:326]
    men = ROOT / "client/public/coshop/reference/cat-men.webp"
    if men.exists():  # clean wooden-base top surface, same base design
        wood = np.asarray(Image.open(men).convert("RGB").resize((w, h))).astype(np.float32)
        filled[184:202, 148:272] = np.clip(wood[194:212, 148:272] * 1.07, 0, 255)
    # Rounded mask so the rebuilt wall never squares off the card frame.
    mask_img = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask_img)
    md.rounded_rectangle([7, 7, w - 8, 184], radius=22, fill=255)
    mask = np.asarray(mask_img).astype(np.float32) / 255
    mask = np.clip(ndimage.gaussian_filter(mask, 2.5) * 1.8, 0, 1)
    wood_mask = np.zeros((h, w), dtype=np.float32)
    wood_mask[184:202, 148:272] = 1
    wood_mask = np.clip(ndimage.gaussian_filter(wood_mask, 6) * 1.7, 0, 1)
    mask = np.maximum(mask, wood_mask)[..., None]
    out = Image.fromarray(np.clip(a * (1 - mask) + filled * mask, 0, 255).astype(np.uint8))
    # Restore the emerald Beauty label pixel-exact over the rebuilt wall,
    # masked to the pill shape (green + gold rim) so no rectangle shows.
    la = a[142:214, 12:156]
    pill = (la[..., 1] > la[..., 0] + 8) & (la[..., 0] < 90)
    pill = ndimage.binary_dilation(pill, iterations=1)
    alpha = Image.fromarray(
        (np.clip(ndimage.gaussian_filter(pill.astype(np.float32), 1.2), 0, 1) * 255)
        .astype(np.uint8)
    )
    out.paste(card.crop((12, 142, 156, 214)), (12, 142), alpha)
    return out


def main() -> None:
    if REF.exists():  # exact reference card (wooden base + Beauty label)
        card = Image.open(REF).convert("RGB").crop((64, 147, 64 + CARD_W, 147 + CARD_H))
    else:
        card = Image.open(OUT).convert("RGB").resize((CARD_W, CARD_H), Image.LANCZOS)
    card = erase_old_lipstick(card).resize(
        (CARD_W * SCALE, CARD_H * SCALE), Image.LANCZOS
    )

    product = cutout(Image.open(SRC))
    # Stand it on the wooden base: base line y=188, height 168 (card units),
    # centred where the reference lipstick stood (x~205).
    h = 168 * SCALE
    w = round(product.width * h / product.height)
    product = product.resize((w, h), Image.LANCZOS)
    px = round(205 * SCALE - w / 2)
    py = 188 * SCALE - h

    # Soft contact shadow on the wood under cap + tube.
    shadow = Image.new("RGBA", card.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(shadow)
    d.ellipse([px + w * 0.02, 181 * SCALE, px + w * 1.04, 193 * SCALE],
              fill=(43, 20, 4, 55))
    shadow = shadow.filter(ImageFilter.GaussianBlur(4 * SCALE))
    card = Image.alpha_composite(card.convert("RGBA"), shadow)
    card.alpha_composite(product, (px, py))

    card.convert("RGB").save(OUT, quality=92, method=6)
    print("beauty card:", card.size, "product", product.size, "->", OUT)


if __name__ == "__main__":
    main()
