#!/usr/bin/env python3
"""Aligned CoShop category cards: generated solid-cream product image as
the flat card (on the wooden base, emerald label kept), hover video
registered to the exact same product bounding box (no jitter), and
video alpha hole-filled so no part of the main item goes invisible.

Flat plate = the generated image itself (product untouched, no cutout
holes), transformed so its product bbox lands on the card target,
over a matching solid-cream gradient, with the wooden base strip and
label pill from the previous empty plate overlaid around the product.
Empty plate = same plate with only the product bbox inpainted, so the
background does not change on hover. Video CSS geometry is printed:
frame-0 product bbox maps exactly onto the flat product bbox.
"""
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "client/public/coshop/reference"
GEN = Path.home() / "workspace/category-products"
VID = Path.home() / "workspace/user/media_library/video"
CW, CH = 1002, 690  # card plate px (334x230 @3x)

# gen bbox = product bbox in the generated square image (shadow excluded)
# crop = existing hover-video crop in the 1280x720 source
# pill = emerald label rect in card fractions (from previous plates)
CATS = {
    "beauty": dict(gen=Path.home() / "workspace/user/media_library/image/image-41eb7096.png",
                   src="69/69b6f29b6bb3be1f2215c51a69a7c23fdbbfb023c6f9e8c941ec98e2065b72f7",
                   crop=(230, 0, 750, 680), bbox=(.325, .195, .645, .815),
                   pill=(.052, .728, 0.437, .928)),
    "women": dict(gen=GEN / "women-dress.webp",
                  src="6d/6db8238201ac545790195a0b6f1e4bb2847e317938373858e635e0e3836de8ea",
                  crop=(330, 20, 620, 680), bbox=(.23, .035, .79, .975),
                  pill=(.052, .728, 0.508, .928)),
    "men": dict(gen=GEN / "men-shirt.webp",
                src="19/19883f0113d5849dd8d8427364dcbee495115cb8a51f7eb2e3558e4d1cd79f53",
                crop=(300, 0, 680, 720), bbox=(.20, .255, .90, .835),
                pill=(.052, .728, 0.422, .928)),
    "home": dict(gen=GEN / "home-chair.webp",
                 src="81/814bab478bef9104cb3570fda4cd0625df7b5fdf884ed3d5f1a08b30f4889b23",
                 crop=(320, 120, 620, 540), bbox=(.20, .14, .89, .875),
                 pill=(.052, .728, 0.457, .928)),
    "fitness": dict(gen=GEN / "fitness-yoga.webp",
                    src="e2/e25dc61ca407d83ac9a0e5d4ee58a866b965ad0cd82b4d38b797efa68b2a3110",
                    crop=(80, 40, 1000, 640), bbox=(.055, .19, .985, .875),
                    pill=(.052, .728, 0.797, .928)),
    "baby-toddler": dict(gen=GEN / "baby-teddy.webp",
                         src="c1/c17389a611465831481e0e9fcfa6448750b172eed02be93a1fa9786e5b09d459",
                         crop=(80, 60, 1120, 640), bbox=(.015, .195, .945, .865),
                         pill=(.052, .728, 0.708, .928)),
    "sporting": dict(gen=GEN / "sports-bat.webp",
                     src="00/00a8f4453a04a7a1e0d632c9e0720b4ad1676ed6e89febd0dc22e3c807bf3ffc",
                     crop=(220, 20, 700, 680), bbox=(.17, .035, .73, .945),
                     pill=(.052, .728, 0.72, .928), center=.68, maxh=.80),
    "food-drinks": dict(gen=GEN / "food-almonds.webp",
                        src="3b/3b77349fc62b500c28c3f77fa58e7acf37e500147e9671be7f67b22e0274c0a2",
                        crop=(140, 140, 920, 520), bbox=(.17, .30, .975, .935),
                        pill=(.052, .728, 0.674, .928)),
    "toys-games": dict(gen=GEN / "toys-controller.webp",
                       src="52/52495cb5fb7ce83319dafcb3078cef79c8ee5a8ae02daa81b81d0190327f8654",
                       crop=(140, 220, 980, 460), bbox=(.155, .325, .94, .80),
                       pill=(.052, .728, 0.694, .928)),
    "pet-supplies": dict(gen=GEN / "pets-collar.webp",
                         src="de/dee6acdadd50eea35d64471d6f7493d260afa3b3f21d8a0d101b6395ff1cfbdc",
                         crop=(140, 100, 980, 500), bbox=(.09, .27, .81, .79),
                         pill=(.052, .728, 0.652, .928)),
}


def bg_gradient(gen_img: Image.Image) -> Image.Image:
    """Solid-cream gradient fitted to the generated image's borders."""
    small = gen_img.resize((256, 256))
    a = np.asarray(small).astype(np.float32)
    top = np.median(a[:14].reshape(-1, 3), axis=0)
    bot = np.median(a[-14:].reshape(-1, 3), axis=0)
    left = np.median(a[:, :14].reshape(-1, 3), axis=0)
    right = np.median(a[:, -14:].reshape(-1, 3), axis=0)
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float32)
    ty, tx = yy / CH, xx / CW
    base = (top[None, None] * (1 - ty[..., None]) + bot[None, None] * ty[..., None]
            + (right - left)[None, None] * (tx[..., None] - .5) * .6)
    rng = np.random.default_rng(3)
    base += rng.normal(0, 0.8, (CH, CW, 1))
    return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))


def product_mask(gen_img: Image.Image) -> np.ndarray:
    """Rough product mask (only used to keep wood off the product feet)."""
    fr = np.asarray(gen_img.resize((1024, 1024))).astype(np.float32)
    gray = fr.mean(2)
    blur = np.asarray(Image.fromarray(gray.astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(2))).astype(np.float32)
    tex = np.abs(gray - blur)
    border = np.median(np.concatenate(
        [fr[:30].reshape(-1, 3), fr[-30:].reshape(-1, 3)]), axis=0)
    dist = np.linalg.norm(fr - border, axis=2)
    mask = (dist > 26) | (tex > 3.5)
    mask = closing(mask, 11)
    mask = ndimage.binary_fill_holes(mask)
    lab, n = ndimage.label(mask)
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        mask = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 5000])
    return mask


def target_bbox(bbox, center=0.575, maxh=0.84):
    bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
    scale = min(0.84 * CW / bw, maxh * CH / bh)  # px per image fraction
    tw, th = bw * scale, bh * scale
    cx, bottom = center * CW, 0.868 * CH
    return (cx - tw / 2, bottom - th, cx + tw / 2, bottom), scale


def make_plates(cat, job):
    gen = Image.open(job["gen"]).convert("RGB")
    old_empty = Image.open(REF / f"cat-{cat}-empty.webp").convert("RGB").resize((CW, CH))
    old_card = Image.open(REF / f"cat-{cat}.webp").convert("RGB").resize((CW, CH))
    (tx0, ty0, tx1, ty1), scale = target_bbox(job["bbox"], job.get("center", .575), job.get("maxh", .84))
    # Transform: generated image scaled by `scale` (px per fraction of
    # its width), product bbox landing exactly on the target bbox.
    gw = int(round(scale))
    gen_scaled = gen.resize((gw, gw), Image.LANCZOS)
    ox = int(round(tx0 - job["bbox"][0] * scale))
    oy = int(round(ty0 - job["bbox"][1] * scale))

    grad = bg_gradient(gen)
    flat = grad.copy()
    # Feathered paste of the whole generated image (product untouched).
    feather = Image.new("L", (gw, gw), 0)
    ImageDraw.Draw(feather).rectangle([26, 26, gw - 26, gw - 26], fill=255)
    feather = feather.filter(ImageFilter.GaussianBlur(22))
    flat.paste(gen_scaled, (ox, oy), feather)

    # Wooden base strip from the old plate, kept off the product feet.
    pmask = product_mask(gen)
    pmask_img = Image.fromarray((pmask * 255).astype(np.uint8)).resize((gw, gw))
    prod_on_card = Image.new("L", (CW, CH), 0)
    prod_on_card.paste(pmask_img, (ox, oy))
    prod_dil = prod_on_card.filter(ImageFilter.MaxFilter(13)).filter(
        ImageFilter.GaussianBlur(6))
    wood_mask = Image.new("L", (CW, CH), 0)
    ImageDraw.Draw(wood_mask).rectangle([0, int(CH * .795), CW, CH], fill=255)
    wood_mask = wood_mask.filter(ImageFilter.GaussianBlur(7))
    wm = np.asarray(wood_mask).astype(np.float32) / 255
    wm *= 1 - np.asarray(prod_dil).astype(np.float32) / 255
    wm[int(CH * .795):int(ty1) + 4, int(tx0):int(tx1)] *= 0.15
    flat = Image.composite(old_empty, flat,
                           Image.fromarray((wm * 255).astype(np.uint8)))

    # Emerald label pill exact from the old plate, on top.
    px0, py0, px1, py1 = job["pill"]
    pill = Image.new("L", (CW, CH), 0)
    ImageDraw.Draw(pill).rounded_rectangle(
        [CW * px0, CH * py0, CW * px1, CH * py1], radius=CH * .10, fill=255)
    flat = Image.composite(old_card, flat, pill.filter(ImageFilter.GaussianBlur(1)))

    # Champagne frame.
    frame = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    ImageDraw.Draw(frame).rounded_rectangle(
        [2, 2, CW - 3, CH - 3], radius=64, outline=(198, 161, 91, 220), width=3)
    flat = Image.alpha_composite(flat.convert("RGBA"), frame).convert("RGB")

    # Empty plate: identical outside the product bbox; inside it the
    # solid gradient + full wood strip + label (video product sits here).
    empty_base = grad.copy()
    wm_full = np.asarray(wood_mask).astype(np.float32) / 255
    empty_base = Image.composite(
        old_empty, empty_base, Image.fromarray((wm_full * 255).astype(np.uint8)))
    empty_base = Image.composite(old_card, empty_base,
                                 pill.filter(ImageFilter.GaussianBlur(1)))
    empty_base = Image.alpha_composite(empty_base.convert("RGBA"), frame).convert("RGB")
    region = Image.new("L", (CW, CH), 0)
    ImageDraw.Draw(region).rectangle(
        [tx0 - 80, ty0 - 40, tx1 + 80, ty1 + 24], fill=255)
    empty = Image.composite(empty_base, flat,
                            region.filter(ImageFilter.GaussianBlur(16)))

    flat.save(REF / f"cat-{cat}.webp", quality=92)
    empty.save(REF / f"cat-{cat}-empty.webp", quality=92)
    return (tx0 / CW, ty0 / CH, tx1 / CW, ty1 / CH)


def closing(mask, k):
    mask = ndimage.binary_closing(mask, structure=np.ones((1, k)))
    return ndimage.binary_closing(mask, structure=np.ones((k, 1)))


def fix_alpha(cat, fr_crop, alpha):
    """Hole-fill the existing matte; restore keyed-out product parts."""
    mask = alpha > 0.45
    mask = closing(mask, 9)
    mask = ndimage.binary_fill_holes(mask)
    fr = fr_crop.astype(np.float32)
    gray, warm = fr.mean(2), fr[:, :, 0] - fr[:, :, 2]
    if cat == "toys-games":
        # White controller on near-identical grey-cream: colour cannot
        # separate them, but the product outline/shadow is an edge
        # barrier. Flood the smooth background from the borders;
        # everything not reached (controller interior included) is
        # product, so no white chunk goes invisible.
        gx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
        gy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
        smooth = np.maximum(gx, gy) < 7
        lab, n = ndimage.label(smooth)
        border = set(np.unique(np.concatenate(
            [lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        flooded = np.isin(lab, list(border))
        add = ~flooded
        add = closing(add, 9)
        add = ndimage.binary_fill_holes(add)
        lab, n = ndimage.label(add)
        if n:
            sizes = ndimage.sum(add, lab, range(1, n + 1))
            add = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 2500])
        # Only where the old matte already had product nearby.
        near = ndimage.binary_dilation(mask, structure=np.ones((61, 61)))
        mask |= add & near
        # Bridge the weak white-on-cream outline so the controller's
        # right side cannot be bitten out of the matte.
        mask = ndimage.binary_fill_holes(closing(mask, 31))
    if cat in ("baby-toddler", "home"):
        blur = np.asarray(Image.fromarray(gray.astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(2))).astype(np.float32)
        tex = np.abs(gray - blur)
        near = ndimage.binary_dilation(mask, structure=np.ones((31, 31)))
        mask |= near & (tex > 2.6)
    if cat == "sporting":
        # Black handle on black backdrop: bridge bat top to the red tip.
        upper = np.zeros_like(mask)
        upper[:int(mask.shape[0] * .55)] = True
        mask |= upper & closing(mask, 27)
    mask = closing(mask, 7)
    mask = ndimage.binary_fill_holes(mask)
    lab, n = ndimage.label(mask)
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        mask = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 1800])
    mask = ndimage.binary_fill_holes(mask)
    filled = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(1.0))).astype(np.float32) / 255
    return np.maximum(alpha, filled * 0.99), mask


def make_video(cat, job):
    cx, cy, cw, ch = job["crop"]
    src = VID / f"{job['src']}.mp4"
    old = REF / f"cat-{cat}-hover.webm"
    dec_rgb = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", str(src), "-an", "-f", "rawvideo",
         "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    dec_a = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-c:v", "libvpx-vp9", "-i", str(old),
         "-an", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], stdout=subprocess.PIPE)
    tmp = REF / f"cat-{cat}-hover-new.webm"
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
         "-s", f"{cw}x{ch}", "-r", "24", "-i", "-", "-c:v", "libvpx-vp9",
         "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "34",
         "-auto-alt-ref", "0", "-deadline", "good", "-cpu-used", "5", str(tmp)],
        stdin=subprocess.PIPE)
    n, first_bbox = 0, None
    while True:
        buf = dec_rgb.stdout.read(1280 * 720 * 3)
        abuf = dec_a.stdout.read(cw * ch * 4)
        if len(buf) < 1280 * 720 * 3 or len(abuf) < cw * ch * 4:
            break
        fr = np.frombuffer(buf, np.uint8).reshape(720, 1280, 3)[cy:cy + ch, cx:cx + cw]
        alpha = np.frombuffer(abuf, np.uint8).reshape(ch, cw, 4)[:, :, 3].astype(np.float32) / 255
        alpha, mask = fix_alpha(cat, fr, alpha)
        if n == 0:
            ys, xs = np.where(mask)
            first_bbox = (xs.min() / cw, ys.min() / ch, xs.max() / cw, ys.max() / ch)
        rgba = np.dstack([fr, (alpha * 255).astype(np.uint8)])
        enc.stdin.write(rgba.tobytes())
        n += 1
    dec_rgb.wait(); dec_a.wait(); enc.stdin.close(); enc.wait()
    tmp.replace(old)
    print(f"{cat}: {n} frames, {old.stat().st_size // 1024} KB, "
          f"frame0 bbox {[round(v, 3) for v in first_bbox]}")
    return first_bbox


if __name__ == "__main__":
    import sys
    cats = [c for c in sys.argv[1:] if c in CATS] or list(CATS)
    for cat in cats:
        job = CATS[cat]
        tgt = make_plates(cat, job)
        if "--plates-only" in sys.argv:
            print(f"PLATE {cat} target {[round(v,3) for v in tgt]}")
            continue
        vb = make_video(cat, job)
        cw, ch = job["crop"][2], job["crop"][3]
        w_frac = (tgt[2] - tgt[0]) / (vb[2] - vb[0])
        h_frac = w_frac * (334 / 230) * (ch / cw)
        left = tgt[0] - vb[0] * w_frac
        top = tgt[1] - vb[1] * h_frac
        print(f"CSS {cat}: left:{left*100:.2f}%;top:{top*100:.2f}%;"
              f"width:{w_frac*100:.2f}%;height:{h_frac*100:.2f}%  "
              f"target {[round(v,3) for v in tgt]}")
