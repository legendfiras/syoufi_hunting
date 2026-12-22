"""Cut product photos off a red cloth and place each one on a white square.

Usage:
  python scripts/white-background.py "C:\\path\\to\\photos" "C:\\path\\to\\output"
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from rembg import new_session, remove


def strip_cloth(cut: Image.Image) -> Image.Image:
    """Drop leftover red cloth, the shadow it casts, and the dark fringe on the cut edge."""
    arr = np.array(cut.convert("RGBA"))
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    cloth = (arr[:, :, 3] > 8) & (r > 36) & (g < 50) & ((r - g) > 28) & ((r - b) > 8)
    arr[:, :, 3][cloth] = 0

    alpha = Image.fromarray(arr[:, :, 3], "L")
    outside = alpha.point(lambda v: 255 if v < 12 else 0).filter(ImageFilter.MaxFilter(5))
    near_edge = np.asarray(outside) > 0
    dark_fringe = near_edge & (arr[:, :, 3] > 0) & (np.maximum(np.maximum(r, g), b) < 55) & (g < 40)
    arr[:, :, 3][dark_fringe] = 0
    return Image.fromarray(arr)


def on_white(cut: Image.Image, max_side: int) -> Image.Image:
    rgba = strip_cloth(cut)
    alpha = np.asarray(rgba.getchannel("A"))
    ys, xs = np.where(alpha > 12)
    if len(xs) == 0:
        raise RuntimeError("nothing left after the background was removed")

    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    width, height = x1 - x0 + 1, y1 - y0 + 1
    pad = int(max(width, height) * 0.08)
    side = max(width, height) + pad * 2

    canvas = Image.new("RGB", (side, side), (255, 255, 255))
    cropped = rgba.crop((x0, y0, x1 + 1, y1 + 1))
    canvas.paste(cropped, ((side - width) // 2, (side - height) // 2), cropped)

    if side > max_side:
        canvas = canvas.resize((max_side, max_side), Image.Resampling.LANCZOS)
    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("dest", type=Path)
    parser.add_argument("--max-side", type=int, default=1200)
    args = parser.parse_args()

    photos = sorted(
        p for p in args.source.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    )
    if not photos:
        raise SystemExit(f"No photos in {args.source}")

    args.dest.mkdir(parents=True, exist_ok=True)
    session = new_session("u2net")
    print(f"{len(photos)} photos")
    for path in photos:
        image = Image.open(path).convert("RGB")
        cut = remove(image, session=session)
        out = args.dest / f"{path.stem}.jpg"
        on_white(cut, args.max_side).save(out, "JPEG", quality=90, optimize=True)
        print(f"  {out.name}")
    print(f"Wrote {args.dest}")


if __name__ == "__main__":
    main()
