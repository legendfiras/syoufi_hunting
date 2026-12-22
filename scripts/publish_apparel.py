"""Turn the numbered apparel photos into store products and a D1 import."""
import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image

SRC = Path(r"C:\Users\User\Desktop\New folder (2)\Appearl\wetransfer_file_000000000db88210bd089ccd9231ae41-png_2026-11-29_2132")
OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "apparel"
SQL = Path(__file__).resolve().parent / "apparel.sql"
CATEGORY = "cat-apparel"

# files: extra views of one garment. A single file is a product on its own.
PRODUCTS = [
    {
        "name": "Mesh-Back Camo Vest",
        "brand": "",
        "description": "A sleeveless hunting vest in a tree-and-leaf camouflage. Solid green covers the shoulders and the pocket flaps, with shell loops on the lower pockets. The back is green mesh with a game pocket.",
        "files": ["1.2.png", "1.1.png"],
        # These two files are already on R2 under the opposite names. Keep those URLs so the cached copies stay correct.
        "urls": ["uploads/apparel/app01-2.webp", "uploads/apparel/app01-1.webp"],
    },
    {
        "name": "Browning Cattail Hoodie",
        "brand": "Browning",
        "description": "A zip hoodie in a brown cattail camouflage, with a black hem and cuffs. An orange Browning mark sits on the chest.",
        "files": ["2.1.png", "2.2.png"],
    },
    {
        "name": "Camo Fleece Vest",
        "brand": "",
        "description": "A sleeveless fleece vest in a leaf camouflage, with a tall collar, a full zip, and two zip pockets.",
        "files": ["3.1.png", "3.2.png"],
    },
    {
        "name": "Olive Hooded Puffer",
        "brand": "",
        "description": "An olive quilted jacket with a hood and horizontal baffles. A small patch is sewn on the sleeve.",
        "files": ["4.1.png", "4.2.png"],
    },
    {
        "name": "Charcoal Hooded Puffer",
        "brand": "",
        "description": "A dark gray hooded puffer with a full zip, zip hand pockets, and a small patch on the sleeve.",
        "files": ["5.1.png", "5.2.png"],
    },
    {
        "name": "Fox and Dove Camo Sweatshirt",
        "brand": "",
        "description": "A brown camouflage sweatshirt with a kangaroo pocket and pale drawstrings. A fox leaping at a dove is printed on the chest.",
        "files": ["6.1.png", "6.2.png"],
    },
    {
        "name": "Browning Softshell Hoodie",
        "brand": "Browning",
        "description": "A charcoal softshell hoodie with a full zip and a zip chest pocket. The Browning mark is on the chest.",
        "files": ["7.1.png", "7.2.png"],
    },
    {
        "name": "Beretta Field Jacket",
        "brand": "Beretta",
        "description": "A black hooded field jacket with four flap pockets and a full zip. The Beretta mark is stitched on the chest.",
        "files": ["8.1.png", "8.2.png", "8.3.png", "8.4.png"],
    },
    {
        "name": "Under Armour Softshell",
        "brand": "Under Armour",
        "description": "An olive hooded softshell with a full zip, zip chest and hand pockets, and velcro patches on the sleeves. The Under Armour mark is on the chest.",
        "files": ["9.1.png", "9.2.png"],
    },
    {
        "name": "Olive Hooded Softshell",
        "brand": "",
        "description": "An olive hooded softshell with a full zip, a vertical zip pocket on the chest, and velcro tabs at the cuffs.",
        "files": ["10.1.png", "10.2.png"],
    },
    {
        "name": "Reed Camo Game Vest",
        "brand": "",
        "description": "A sleeveless vest in a reed camouflage, with a front zip and large lower pockets. The lining is a pale gray.",
        "files": ["11.1.png", "11.2.png"],
    },
    {
        "name": "Browning Shell Vest",
        "brand": "Browning",
        "description": "An olive shooting vest with camouflage panels on the shoulders and hem, and rows of shell loops across the front. The neck label reads Browning.",
        "files": ["12.1.png", "12.2.png"],
    },
    {
        "name": "Browning Pocket Vest",
        "brand": "Browning",
        "description": "An olive utility vest with a full zip, several cargo pockets, a mesh pocket, and a short row of shell loops. Marked Browning.",
        "files": ["13.1.png", "13.2.png"],
    },
    {
        "name": "Camo-Trim Shell Vest",
        "brand": "",
        "description": "An olive shooting vest with camouflage panels on the shoulders and the lower front, and two rows of shell loops.",
        "files": ["14.1.png", "14.2.png"],
    },
    {
        "name": "Beretta Camo Vest",
        "brand": "Beretta",
        "description": "A hunting vest with black shoulders, a tree camouflage body, and tan shell holders on the lower pockets. The Beretta mark is on the chest.",
        "files": ["15.1.png", "15.2.png"],
    },
    {
        "name": "Bird Camo Long Sleeve",
        "brand": "",
        "description": "A long-sleeve shirt in a gray, olive, and white camouflage made of bird shapes.",
        "files": ["16.1.png", "16.2.png"],
    },
    {
        "name": "Olive T-Shirt",
        "brand": "",
        "description": "A plain olive short-sleeve t-shirt with a ribbed crew neck.",
        "files": ["17.1.png", "17.2.png"],
    },
    {
        "name": "Forest Green T-Shirt",
        "brand": "",
        "description": "A plain dark green short-sleeve t-shirt with a ribbed crew neck.",
        "files": ["18.1.png", "18.2.png"],
    },
    {
        "name": "Leaf Camo Field Jacket",
        "brand": "",
        "description": "A hooded field jacket in a yellow-green leaf camouflage, with a button front, cargo pockets, and a row of shell loops.",
        "files": ["19.1.png", "19.2.png", "19.3.png", "19.4.png"],
    },
    {
        "name": "Bird Camo Hoodie",
        "brand": "",
        "description": "A brown camouflage hoodie with a kangaroo pocket and pale drawstrings. Three birds are printed across the chest.",
        "files": ["20.1.png", "20.2.png"],
    },
    {
        "name": "Charcoal Fleece Jacket",
        "brand": "",
        "description": "A charcoal fleece jacket with a stand collar, a full zip, and two hand pockets.",
        "files": ["21.1.png", "21.2.png"],
    },
    {
        "name": "Camo Game Vest",
        "brand": "",
        "description": "A tree-camouflage vest with solid green shoulders, green pocket flaps, and two short rows of shell loops.",
        "files": ["22.1.png", "22.2.png"],
    },
    {
        "name": "Snow-Branch Camo Jacket",
        "brand": "",
        "description": "A hooded jacket in a pale birch-and-oak camouflage, with a black lining and zip pockets.",
        "files": ["23.1.png", "23.2.png", "23.3.png", "23.4.png"],
    },
    {
        "name": "Salazahunters Camo Hoodie",
        "brand": "Salazahunters",
        "description": "An olive hoodie with camouflage sleeves and a camouflage kangaroo pocket. A gold deer head and the word Salazahunters are stitched on the chest.",
        "files": ["24.1.png", "24.2.png"],
    },
    {
        "name": "Bird Camo Long-Sleeve Shirt",
        "brand": "",
        "description": "A long-sleeve shirt in a brown leaf camouflage, with three birds printed across the chest.",
        "files": ["25.1.png", "25.2.png"],
    },
    {
        "name": "Bark Camo Field Jacket",
        "brand": "",
        "description": "A hooded jacket in a bark-and-leaf camouflage, with snap flap pockets and a brown lining.",
        "files": ["26.1.png", "26.2.png", "26.3.png", "26.4.png"],
    },
    {
        "name": "Bark Camo Hooded Jacket",
        "brand": "",
        "description": "A hooded jacket in a cracked-bark camouflage, with a black hood lining, a snap front, and two flap pockets.",
        "files": ["27.1.png", "27.2.png", "27.3.png", "27.4.png"],
    },
    {
        "name": "Pine Camo Long Sleeve",
        "brand": "",
        "description": "A long-sleeve shirt in a pine-and-oak camouflage, with needles, cones, and leaves across the fabric.",
        "files": ["28.png"],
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
    base = datetime(2026, 11, 29, 21, 40, tzinfo=timezone.utc)
    statements = [
        "DELETE FROM products WHERE id LIKE 'app%';"
    ]
    for index, product in enumerate(PRODUCTS, start=1):
        pid = f"app{index:02d}"
        images = list(product.get("urls") or [])
        if not images:
            for shot, filename in enumerate(product["files"], start=1):
                rel = f"uploads/apparel/{pid}-{shot}.webp"
                save_jpg(SRC / filename, OUT / f"{pid}-{shot}.webp")
                images.append(rel)
        ts = (base - timedelta(seconds=index)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        variants = []
        if len(images) > 1:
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
            "variantLabel": "Photo" if variants else "Color",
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
        print(f"{pid}  {product['name']}  ({len(images)} photo{'s' if len(images) != 1 else ''})")
    SQL.write_text("\n".join(statements) + "\n", encoding="utf-8")
    print(f"Wrote {len(PRODUCTS)} products to {SQL}")


if __name__ == "__main__":
    main()
