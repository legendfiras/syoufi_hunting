"""Turn the numbered footwear photos into store products and a D1 import."""
import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image

SRC = Path(r"C:\Users\User\Desktop\New folder (2)\foot wear\wetransfer_file_00000000661481f4b481bc5379594f53-png_2026-12-01_1700")
OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "footwear"
SQL = Path(__file__).resolve().parent / "footwear.sql"
CATEGORY = "cat-footwear"

# files: extra views of one boot, grouped by the number in the file name.
PRODUCTS = [
    {
        "num": 1,
        "name": "Becasse Rubber Boots",
        "brand": "Becasse",
        "description": "Knee-high olive rubber boots with a molded shaft and a lug sole. A white Becasse label sits on the front of the shaft. Shown as a pair and from the side.",
        "files": ["1.1.png", "1.2 (2).png"],
    },
    {
        "num": 2,
        "name": "Skilled Hunters Camo Boots",
        "brand": "Skilled Hunters",
        "description": "Mid-height hunting boots in a leaf-and-branch camouflage, with tan suede panels, tan laces, and a tan lug sole. A zipper closes the inner side. The hang tag reads Skilled Hunters. Shown as a pair, from the side, and from the heel.",
        "files": ["2.1.png", "2.2.png", "2.3.png"],
    },
    {
        "num": 4,
        "name": "SUNATURE Reed Camo Boots",
        "brand": "SUNATURE",
        "description": "Tall rubber boots in a reed-and-grass camouflage, with a brown sole, a brown collar, and an adjustable strap near the top. The hang tag shows a yellow deer head and the name SUNATURE. Shown as a pair and from the side.",
        "files": ["4.1.png", "4.2.png"],
    },
    {
        "num": 5,
        "name": "ELLEON Combat Boots",
        "brand": "ELLEON",
        "description": "Black leather combat boots with speed laces, a side zipper, and a lug sole. The shaft is stamped ELLEON. Shown as a pair, from the side, and from the heel.",
        "files": ["5.1.png", "5.2.png", "5.3.png"],
    },
    {
        "num": 6,
        "name": "Tan Canvas Field Boots",
        "brand": "",
        "description": "Tan canvas boots with suede panels on the toe and heel, tan laces, and a tan sole. A zipper runs up the inner side. Shown from the front and from the heel.",
        "files": ["6.1.png", "6.2.png"],
    },
    {
        "num": 7,
        "name": "Tan Canvas Tactical Boots",
        "brand": "",
        "description": "Tan canvas boots with suede overlays on the toe and ankle, tan laces, a side zipper, and a tan lug sole. Shown as a pair and from the side.",
        "files": ["7.1.png", "7.2.png"],
    },
]


def save_jpg(src: Path, dest: Path, max_side: int = 1400) -> None:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGB", im.size, (255, 255, 255))
    bg.paste(im, mask=im.getchannel("A"))
    scale = min(1.0, max_side / max(bg.size))
    if scale < 1:
        bg = bg.resize((round(bg.width * scale), round(bg.height * scale)), Image.Resampling.LANCZOS)
    bg.save(dest, "WEBP", quality=82, method=6)


def main() -> None:
    missing = [name for p in PRODUCTS for name in p["files"] if not (SRC / name).is_file()]
    if missing:
        raise SystemExit("Missing files: " + ", ".join(missing))
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    base = datetime(2026, 12, 1, 17, 0, tzinfo=timezone.utc)
    statements = [
        "DELETE FROM products WHERE id LIKE 'ftw%';"
    ]
    for index, product in enumerate(PRODUCTS):
        pid = f"ftw{product['num']:02d}"
        images = []
        for shot, filename in enumerate(product["files"], start=1):
            rel = f"uploads/footwear/{pid}-{shot}.webp"
            save_jpg(SRC / filename, OUT / f"{pid}-{shot}.webp")
            images.append(rel)
        ts = (base - timedelta(seconds=index)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        variants = [
            {
                "id": f"v{n}",
                "name": str(n),
                "color": "#8b8b7a",
                "image": rel,
                "price": None,
                "inStock": True,
            }
            for n, rel in enumerate(images, start=1)
        ]
        data = {
            "id": pid,
            "name": product["name"],
            "brand": product["brand"],
            "categoryId": CATEGORY,
            "price": 0,
            "compareAtPrice": None,
            "description": product["description"],
            "image": images[0],
            "details": [],
            "sizes": [],
            "variantLabel": "Photo",
            "variants": variants,
            "inStock": True,
            "active": True,
            "featured": False,
            "pointsPerDollar": None,
            "redeemPoints": None,
            "createdAt": ts,
            "updatedAt": ts,
        }
        payload = json.dumps(data, ensure_ascii=False).replace("'", "''")
        statements.append(
            "INSERT INTO products (id, active, created_at, data) VALUES "
            f"('{pid}', 1, '{ts}', '{payload}');"
        )
        print(f"{pid}  {product['name']}  ({len(images)} photos)  <- {', '.join(product['files'])}")
    SQL.write_text("\n".join(statements) + "\n", encoding="utf-8")
    print(f"Wrote {len(PRODUCTS)} products to {SQL}")


if __name__ == "__main__":
    main()
