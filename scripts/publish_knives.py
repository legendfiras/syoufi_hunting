"""Turn the numbered knife photos into store products and a D1 import."""
import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image

SRC = Path(r"C:\Users\User\Desktop\New folder (2)\knives\wetransfer_146101-png_2026-11-27_1809")
OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "knives"
SQL = Path(__file__).resolve().parent / "knives.sql"
CATEGORY = "cat-knives-and-tools"

# files: extra views of one product. A single file is a product on its own.
PRODUCTS = [
    {
        "name": "Columbia Camp Axe",
        "brand": "Columbia",
        "description": "A camp axe with a black and orange grip and a broad head that includes a cutting edge and a few cutouts. It comes with a black nylon sheath. Marked Columbia.",
        "files": ["1.1.png", "1.2.png"],
    },
    {
        "name": "Buck Fixed-Blade Knife",
        "brand": "Buck",
        "description": "A short fixed blade with a drop point and a textured black handle. The blade and the nylon sheath are both marked Buck.",
        "files": ["2.1.png", "2.2.png"],
    },
    {
        "name": "Browning F123 Folding Knife",
        "brand": "Browning",
        "description": "A Browning folder, marked F123, with a wood-tone handle, floral bolsters, a belt cutter, and a glass breaker. Shown open, closed, and from the clip side. The box reads stainless steel knife.",
        "files": ["3.1.png", "3.2.png", "3.3.png"],
    },
    {
        "name": "Gold Leaf Folding Knife",
        "brand": "",
        "description": "A folding knife with a gold-tone blade and a silver handle covered in raised gold leaves. Shown open, with the pocket clip, and closed.",
        "files": ["4.1.png", "4.2.png", "4.3.png"],
    },
    {
        "name": "Beretta Eagle Folding Knife",
        "brand": "Beretta",
        "description": "A Beretta folder with a black grid handle, blue corner accents, and an eagle-and-forest etch on the blade. Shown closed from both sides and open.",
        "files": ["5.1.png", "5.2.png", "5.3.png"],
    },
    {
        "name": "Black Leg Sheath",
        "brand": "",
        "description": "A black nylon sheath built to strap to the leg, with a buckle and webbing. One photo has the knife seated in it. The other shows the sheath on its own.",
        "files": ["6.1.png", "6.2.png"],
    },
    {
        "name": "Gerber Bear Grylls Compact Knife",
        "brand": "Gerber",
        "description": "A small Gerber fixed blade with a gray and orange handle marked BG, and a hard sheath with an orange belt clip. Shown sheathed and out of the sheath.",
        "files": ["7.1.png", "7.2.png"],
    },
    {
        "name": "Slim Folder with Leather Sheath",
        "brand": "",
        "description": "A slim folding knife with a wood-grain handle and a narrow blade, sold with a tan leather sheath and a belt loop. The blade is marked 0621.",
        "files": ["8.1.png", "8.2.png"],
    },
    {
        "name": "Gerber Silver Folder",
        "brand": "Gerber",
        "description": "A plain silver Gerber folder with a drop-point blade and a finger choil. Two views of the same knife.",
        "files": ["9.1.png", "9.2.png"],
    },
    {
        "name": "Wood-Scale Folder",
        "brand": "",
        "description": "A folding knife with reddish wood scales, a satin drop-point blade, and a pocket clip. Shown closed and open.",
        "files": ["10.1.png", "10.2.png"],
    },
    {
        "name": "Field Knife with Compass Sheath",
        "brand": "",
        "description": "A fixed blade with an olive textured grip, a crossguard, and a saw section along the spine. The hard sheath has a small compass and slots for a fire kit.",
        "files": ["11.1.png", "11.2.png"],
    },
    {
        "name": "Columbia Tracker",
        "brand": "Columbia",
        "description": "A Columbia fixed blade with a gut hook, a short serrated stretch, and a textured gray handle. It comes with a hard sheath.",
        "files": ["12.1.png", "12.2.png"],
    },
    {
        "name": "Gerber Fixed Blade",
        "brand": "Gerber",
        "description": "A Gerber fixed blade with a coyote-tan grip, a black coated blade, and a tan hard sheath with an olive leg strap. Shown sheathed and drawn.",
        "files": ["13.1.png", "13.2.png"],
    },
    {
        "name": "Boker F86 Folder",
        "brand": "Boker",
        "description": "A Boker folder marked F86, with a skeletonized steel handle and a partly serrated blade. Three views.",
        "files": ["14.1.png", "14.2.png", "14.3.png"],
    },
    {
        "name": "Gerber Bear Grylls Paracord Knife",
        "brand": "Gerber",
        "description": "A small Gerber Bear Grylls fixed blade with an olive paracord wrap and a tan hard sheath. Shown sheathed and apart.",
        "files": ["15.1.png", "15.2.png"],
    },
    {
        "name": "Wolf Folding Knife",
        "brand": "",
        "description": "A folding knife with a gold-tone blade and a raised wolf on the silver handle. Two views.",
        "files": ["16.1.png", "16.2.png"],
    },
    {
        "name": "Beretta Wolf Folder",
        "brand": "Beretta",
        "description": "A Beretta folder with a black grid handle, blue accents, and a wolf etched into the blade. Two views.",
        "files": ["17.1.png", "17.2.png"],
    },
    {
        "name": "Neck Knife",
        "brand": "",
        "description": "A small double-edged fixed blade with a contoured black handle, a hard sheath, and a ball chain. Two views.",
        "files": ["18.1.png", "18.2.png"],
    },
    {
        "name": "Pattern-Blade Folder",
        "brand": "",
        "description": "A folding knife with a tan textured handle and a black-and-silver pattern running over the blade and the bolster. Three views.",
        "files": ["19.1.png", "19.2.png", "19.3.png"],
    },
    {
        "name": "Sheathed Karambit",
        "brand": "",
        "description": "A curved fixed blade in a hard gray sheath, with a round emblem on the sheath and a ring in the handle. Two views.",
        "files": ["20.1.png", "20.2.png"],
    },
    {
        "name": "Wood Handle Etched Folder",
        "brand": "",
        "description": "A folding knife with a burl-wood handle and a light etch of a bear and a bird on the blade. Two views.",
        "files": ["21.1.png", "21.2.png"],
    },
    {
        "name": "Boot Knife with Leather Sheath",
        "brand": "",
        "description": "A double-edged fixed blade with a stacked wood handle, a round guard, and a stitched leather sheath.",
        "files": ["144943.png"],
    },
    {
        "name": "Wharncliffe Folder",
        "brand": "",
        "description": "A stainless folding knife with a wharncliffe blade, a thumb hole, and a deep pocket clip.",
        "files": ["145804.png"],
    },
    {
        "name": "Ring-Lock Folder",
        "brand": "",
        "description": "A curved folding knife with a black handle, a locking ring, and a small deer etched in gold on the blade.",
        "files": ["145810.png"],
    },
    {
        "name": "Blue Swirl Folder",
        "brand": "",
        "description": "A wharncliffe folder with blue swirl scales, an engraved bolster, and a thumb hole.",
        "files": ["145812.png"],
    },
    {
        "name": "Winter Scene Folder",
        "brand": "",
        "description": "A folding knife with a winter hunting scene on the handle, scroll bolsters, and a short ball chain.",
        "files": ["145813.png"],
    },
    {
        "name": "Eagle Etch Folder",
        "brand": "",
        "description": "A folder with a grid-textured handle and an eagle etched on the blade.",
        "files": ["145829.png"],
    },
    {
        "name": "Silver Clip-Point Folder",
        "brand": "",
        "description": "A silver folder with a clip-point blade, a black pocket clip, and a flipper.",
        "files": ["145840.png"],
    },
    {
        "name": "Stonewashed Folder",
        "brand": "",
        "description": "A dark stonewashed folder with a drop-point blade, a pocket clip, and a flipper.",
        "files": ["145848.png"],
    },
    {
        "name": "Cord-Wrapped Knuckles",
        "brand": "",
        "description": "A steel knuckle piece wrapped in black cord, photographed from the front, the side, and wrapped for carry.",
        "files": ["145855.png"],
    },
    {
        "name": "Kershaw Folder",
        "brand": "Kershaw",
        "description": "A dark Kershaw folder with a drop-point blade and a flipper.",
        "files": ["145858.png"],
    },
    {
        "name": "Knuckle Folder",
        "brand": "",
        "description": "A folding knife built into a knuckle handle, with a printed scene on the scales and a pocket clip.",
        "files": ["145860.png"],
    },
    {
        "name": "Beretta Bear Folder",
        "brand": "Beretta",
        "description": "A Beretta folder with a grid handle, blue accents, and a bear etched on the blade.",
        "files": ["145863.png"],
    },
    {
        "name": "Branch Camo Folder",
        "brand": "",
        "description": "A closed folding knife in a pale branch camo, with black hardware.",
        "files": ["145871.png"],
    },
    {
        "name": "MTech Marines Folder",
        "brand": "MTech",
        "description": "An MTech folder marked Marines, with a black blade and digital-camo scales.",
        "files": ["145875.png"],
    },
    {
        "name": "Fox Knives Karambit",
        "brand": "Fox Knives",
        "description": "A Fox Knives karambit, marked FA42, with a wood inlay, blade holes, and a finger ring.",
        "files": ["145877.png"],
    },
    {
        "name": "Marsh Camo Folder",
        "brand": "",
        "description": "An open folder in a reed-and-water camo, with a pocket clip.",
        "files": ["145878.png"],
    },
    {
        "name": "U.S. Army Print Folder",
        "brand": "",
        "description": "A folder printed U.S. Army, model mark L2000, in a pale digital pattern, with a pocket clip. The wording is printed on the knife.",
        "files": ["145880.png"],
    },
    {
        "name": "Karambit with Sheath",
        "brand": "",
        "description": "A curved fixed blade marked SWHRT2, with finger holes and a hard sheath that carries a round emblem.",
        "files": ["146074.png"],
    },
    {
        "name": "Silver Karambit Folder",
        "brand": "",
        "description": "A silver folding karambit with blade holes, a pocket clip, and a finger ring.",
        "files": ["146099.png"],
    },
    {
        "name": "Gerber Portland Fixed Blade",
        "brand": "Gerber",
        "description": "A Gerber fixed blade with a coyote grip and a black coated blade, marked Made in USA, Portland, OR. The tan sheath has an olive strap.",
        "files": ["146101.png"],
    },
    {
        "name": "Hard Sheath with Ferro Rod",
        "brand": "",
        "description": "A hard gray sheath with a ferro rod strapped alongside it. The knife itself is not in the photo.",
        "files": ["146119.png"],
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
    base = datetime(2026, 11, 27, 18, 50, tzinfo=timezone.utc)
    statements = [
        "DELETE FROM products WHERE id LIKE 'knf%';"
    ]
    for index, product in enumerate(PRODUCTS, start=1):
        pid = f"knf{index:02d}"
        images = []
        for shot, filename in enumerate(product["files"], start=1):
            rel = f"uploads/knives/{pid}-{shot}.webp"
            save_jpg(SRC / filename, OUT / f"{pid}-{shot}.webp")
            images.append((Path(filename).stem, rel))
        ts = (base - timedelta(seconds=index)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        variants = []
        if len(images) > 1:
            variants = [
                {
                    "id": f"v{n}",
                    "name": label,
                    "color": "#8b8b7a",
                    "image": rel,
                    "price": None,
                    "inStock": True,
                }
                for n, (label, rel) in enumerate(images, start=1)
            ]
        data = {
            "id": pid,
            "name": product["name"],
            "brand": product["brand"],
            "categoryId": CATEGORY,
            "price": 0,
            "compareAtPrice": None,
            "description": product["description"],
            "image": images[0][1],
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
        print(f"{pid}  {product['name']}  ({len(images)} photo{'s' if len(images) != 1 else ''})")
    SQL.write_text("\n".join(statements) + "\n", encoding="utf-8")
    print(f"Wrote {len(PRODUCTS)} products to {SQL}")


if __name__ == "__main__":
    main()
