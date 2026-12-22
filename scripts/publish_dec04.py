"""Add the 4 December 2026 batch on top of the products already in the store.

Numbered files are one product each (1.1 with 1.2, and so on). Every other
photo is a product on its own, matched below by the end of its file name.
Every price is 0. IDs start with dc, so this file only replaces its own rows.
"""
import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image

SRC = Path(r"C:\Users\User\Desktop\New folder (2)\New folder (2)\wetransfer_file_000000001e6c82108a5705c90e593df0-png_2026-12-04_1542")
OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "dec04"
SQL = Path(__file__).resolve().parent / "dec04.sql"
PREFIX = "dc"

APPAREL = "cat-apparel"
ACCESSORIES = "cat-accessories"
SHOTGUN = "cat-shotgun-accessories"
SHOOTING = "cat-shooting"
GADGETS = "cat-gadgets"
SECURITY = "cat-security"
OPTICS = "cat-optics"
OUTDOOR = "cat-outdoor-essentials"
CAMPING = "cat-camping"
KNIVES = "cat-knives-and-tools"

# files: the photos of one product. "ends" is the end of a file_... name.
# colors: optional (name, swatch) per photo, for products shown in more than one color.
PRODUCTS = [
    {
        "name": "Knit Three-Hole Balaclava",
        "brand": "",
        "categoryId": APPAREL,
        "description": "A knit balaclava with openings for the eyes and mouth. Comes in green and in black.",
        "files": ["1.1.png", "1.2.png"],
        "colors": [("Green", "#4f7d2b"), ("Black", "#2f2f2f")],
    },
    {
        "name": "Olive Sling Chest Bag",
        "brand": "",
        "categoryId": OUTDOOR,
        "description": "An olive sling bag with one shoulder strap and a quick-release buckle. The front has laser-cut webbing slots, a bungee cord, and zip pockets. The back is padded mesh.",
        "files": ["2.1.png", "2.2.png"],
    },
    {
        "name": "Remington Realtree Fleece Hood",
        "brand": "Remington",
        "categoryId": APPAREL,
        "description": "A fleece hood in Realtree Hardwoods camouflage, still on its Remington card. The card lists non-pill fleece, a cinched hood that covers the head, neck and face, and one size fits most. The back closes with a buckle strap.",
        "files": ["3.1.png", "3.2.png"],
    },
    {
        "name": "Camo Insulated Gloves",
        "brand": "",
        "categoryId": APPAREL,
        "description": "Insulated gloves in a leaf camouflage, with black grip palms and a buckle strap at the wrist. Shown from the back and from the palm.",
        "files": ["4.1.png", "4.2.png"],
    },
    {
        "name": "Olive Drop-Leg Bag",
        "brand": "",
        "categoryId": OUTDOOR,
        "description": "An olive drop-leg bag with a waist belt, a thigh strap, and several pockets with buckled flaps. Shown closed and with the top flap open.",
        "files": ["5.1.png", "5.2.png"],
    },
    {
        "name": "Brown Leather Belt Holster",
        "brand": "",
        "categoryId": ACCESSORIES,
        "description": "A brown leather pistol holster with stitched edges, belt slots, and a thumb snap. A star badge is pressed into the front.",
        "files": ["6.1.png", "6.2.png"],
    },
    {
        "name": "Black Leather Holster",
        "brand": "",
        "categoryId": ACCESSORIES,
        "description": "A black leather pistol holster. One view shows the back with two belt slots, the other the front with the retaining snap.",
        "files": ["7.1.png", "7.2.png"],
    },
    # One photo each, in file-name order.
    {"ends": "06d503cd", "name": "M8 Lighter Work Lamp", "brand": "M8", "categoryId": GADGETS,
     "description": "A pocket work lamp with a yellow COB light panel that also works as a lighter. Comes with a USB cable, in a box marked Lighter Working Lamp."},
    {"ends": "28249072", "name": "Cable Gun Lock", "brand": "", "categoryId": SECURITY,
     "description": "A red padlock with a steel cable loop and two keys. The tag warns not to use it on a loaded firearm."},
    {"ends": "adc5f27a", "name": "Black Tactical Gloves", "brand": "", "categoryId": APPAREL,
     "description": "Black full-finger tactical gloves with hard knuckle guards, grip pads on the palm, and a hook-and-loop wrist strap."},
    {"ends": "d1cafd1b", "name": "5.11 Clip Holster", "brand": "5.11", "categoryId": ACCESSORIES,
     "description": "A black nylon holster with a steel belt clip. The tag reads 5.11 Tactical Series."},
    {"ends": "bf6b4cac", "name": "Black Padded Gun Case", "brand": "", "categoryId": SHOTGUN,
     "description": "A long black padded gun case with a carry handle and a hook-and-loop flap at the top."},
    {"ends": "a82b962c", "name": "Green Shell Belt", "brand": "", "categoryId": SHOTGUN,
     "description": "A green cartridge belt with a long row of shell loops, tan edging, and a buckle."},
    {"ends": "3f91a893", "name": "Black Clip Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A small black nylon holster with a steel belt clip."},
    {"ends": "0e593df0", "name": "Tan Padded Gun Case", "brand": "", "categoryId": SHOTGUN,
     "description": "A long tan padded gun case with olive trim, a carry handle, and a hook-and-loop flap at the top."},
    {"ends": "77b0d81c", "name": "ISNAR Fleece Gloves", "brand": "ISNAR", "categoryId": APPAREL,
     "description": "Olive fleece gloves with black grip pads on the palm and fingers. The tag reads ISNAR."},
    {"ends": "fad27d99", "name": "Black Gun Sling", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black nylon sling with an adjustable slider and a loop at each end."},
    {"ends": "4f89b661", "name": "Nylon Gun Slings", "brand": "", "categoryId": ACCESSORIES,
     "description": "Nylon slings with adjustable buckles, shown in coyote, tan, and black."},
    {"ends": "f255e99d", "name": "Tan Shell Holder", "brand": "", "categoryId": SHOTGUN,
     "description": "A tan holder with a row of shell loops and a black strap."},
    {"ends": "a941e527", "name": "Black Clip Holster, Gray Backing", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black nylon holster with a gray backing and a steel belt clip."},
    {"ends": "3785d18d", "name": "Compact Clip Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A compact black nylon holster with a gray backing and a steel belt clip."},
    {"ends": "9335a661", "name": "Camo Mesh Boonie Hat", "brand": "", "categoryId": APPAREL,
     "description": "A wide-brim hat in a gray and orange leaf camouflage, with a mesh band around the crown and a chin cord."},
    {"ends": "ab8385ae", "name": "5.11 Camo Shooting Gloves", "brand": "5.11", "categoryId": APPAREL,
     "description": "Thin full-finger gloves with a camouflage back, black mesh palms, and a 5.11 wrist tab."},
    {"ends": "04fc1c82", "name": "Hand Clay Thrower", "brand": "", "categoryId": SHOOTING,
     "description": "A green plastic hand thrower for clay targets, with a curved cradle and a ribbed grip."},
    {"ends": "1391f668", "name": "Olive Belt Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "An olive nylon holster with a hook-and-loop strap and a belt loop."},
    {"ends": "215e485c", "name": "MASC Holster", "brand": "MASC", "categoryId": ACCESSORIES,
     "description": "A black holster with a leather face, a thumb snap, and a belt loop. Marked MASC."},
    {"ends": "3159525e", "name": "Camo Fleece Beanie", "brand": "", "categoryId": APPAREL,
     "description": "A fleece beanie in a green, tan, pink and black camouflage, with a small embroidered logo."},
    {"ends": "a2998897", "name": "True Adventure Folding Knife", "brand": "True Adventure", "categoryId": KNIVES,
     "description": "A folding knife with a black and red textured handle, packed with a black belt pouch. The card reads True Adventure, camping and outdoor gear."},
    {"ends": "41d638e1", "name": "Pink Mini Flashlight", "brand": "", "categoryId": GADGETS,
     "description": "A small pink aluminum flashlight with a textured grip and a key ring, in a black gift box."},
    {"ends": "94caa433", "name": "Lightweight Camo Hood", "brand": "", "categoryId": APPAREL,
     "description": "A thin hood in a leaf camouflage that covers the head, neck and face."},
    {"ends": "d9faeaa0", "name": "Black Drop-Leg Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black nylon drop-leg holster with a belt loop, two buckled thigh straps, and a retention strap."},
    {"ends": "207bc54d", "name": "Camping Cutlery in Pouch", "brand": "", "categoryId": CAMPING,
     "description": "A stainless knife, fork and spoon set that clips together, in a red snap pouch."},
    {"ends": "ab6f46d1", "name": "Camo Flip-Top Mittens", "brand": "", "categoryId": APPAREL,
     "description": "Camouflage gloves with fold-back mitten tops and black knit cuffs."},
    {"ends": "192c9fbb", "name": "Fiber-Optic Sight Set", "brand": "", "categoryId": SHOOTING,
     "description": "A three-pack of fiber-optic shotgun sights in green, orange and red. The card reads www.avtufek.com."},
    {"ends": "42290429", "name": "Black Leather Belt", "brand": "", "categoryId": APPAREL,
     "description": "A black textured belt with a silver buckle."},
    {"ends": "f6271fa0", "name": "Browning Grass Camo Cap", "brand": "Browning", "categoryId": APPAREL,
     "description": "A baseball cap in a reed-and-grass camouflage, with white grass across the brim and a pink Browning Buckmark on the front."},
    {"ends": "d180d0af", "name": "Blue Mini Flashlight", "brand": "", "categoryId": GADGETS,
     "description": "A small blue aluminum flashlight with a textured grip and a key ring, in a black gift box."},
    {"ends": "7359dfd2", "name": "Wooden Game Call", "brand": "", "categoryId": GADGETS,
     "description": "A wooden game call with a brass end on a black cord, shown with a small round tin."},
    {"ends": "1c91f1c1", "name": "Hunter Republic Folding Knife", "brand": "Hunter Republic", "categoryId": KNIVES,
     "description": "A folding knife with an olive textured handle, packed with a black belt pouch. The card reads Hunter Republic."},
    {"ends": "0f2a4cde", "name": "Camo Boonie Hat", "brand": "", "categoryId": APPAREL,
     "description": "A wide-brim hat in a green leaf camouflage, with a mesh band around the crown and a chin cord."},
    {"ends": "135f392e", "name": "Vertical Foregrip", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black vertical foregrip with a rail clamp and a ribbed handle."},
    {"ends": "b8e572c9", "name": "Camo Fleece Hood", "brand": "", "categoryId": APPAREL,
     "description": "A fleece hood in a green leaf camouflage that covers the head, neck and face, with a drawcord."},
    {"ends": "49c820fc", "name": "Stuck Choke Removal Tool", "brand": "", "categoryId": SHOTGUN,
     "description": "A tapered extractor and a steel bar for removing stuck choke tubes. The card is marked 3/4, 35M-50M, and made in Turkey."},
    {"ends": "89ba0ed0", "name": "Browning Green Camo Cap", "brand": "Browning", "categoryId": APPAREL,
     "description": "A baseball cap in a green branch camouflage with a tan Browning Buckmark on the front."},
    {"ends": "75cc6294", "name": "Olive Bucket Hat, Top View", "brand": "", "categoryId": APPAREL,
     "description": "An olive cotton bucket hat with a zip pocket on the crown, shown from above."},
    {"ends": "389102ca", "name": "Battlegrounds Keychains", "brand": "PUBG", "categoryId": ACCESSORIES,
     "description": "Metal keychains on PlayerUnknown's Battlegrounds cards. One is a helmet and backpack, the other a round PUBG badge."},
    {"ends": "07c98e9e", "name": "Rubber Bellows Plug", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black rubber plug with a ribbed bellows body and a narrow tip, in a sealed bag."},
    {"ends": "be08cfb5", "name": "Red Glow Stick", "brand": "", "categoryId": CAMPING,
     "description": "A red glow stick in its pack. The pack says it is easy to activate and glows for hours."},
    {"ends": "ea39966d", "name": "Snap Belt Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A small black holster with a belt loop and a two-snap strap."},
    {"ends": "3bf28024", "name": "Camo Winter Gloves", "brand": "", "categoryId": APPAREL,
     "description": "Insulated gloves in a leaf-and-branch camouflage, with black palms and a buckle strap at the wrist."},
    {"ends": "6bb3756f", "name": "Camo-Lined Leather Belt", "brand": "", "categoryId": APPAREL,
     "description": "A dark brown belt with a camouflage lining and a silver buckle."},
    {"ends": "2a00ee2e", "name": "Oak Camo Fleece Neck Hood", "brand": "", "categoryId": APPAREL,
     "description": "A fleece neck hood in a white and brown oak-leaf camouflage, with a drawcord."},
    {"ends": "01e25350", "name": "Multi Neck Warmer", "brand": "", "categoryId": APPAREL,
     "description": "An olive neck warmer with a drawcord, on a card that reads Multi Neck Warmer."},
    {"ends": "47585e5b", "name": "Columbus Black Sling Bag", "brand": "Columbus", "categoryId": OUTDOOR,
     "description": "A black sling bag with a padded strap, webbing loops, and two zip compartments. The hang tag reads Columbus."},
    {"ends": "fa0e7300", "name": "Browning Marsh Camo Cap", "brand": "Browning", "categoryId": APPAREL,
     "description": "A baseball cap in a dark reed camouflage with a pink Browning Buckmark on the front."},
    {"ends": "2e5975fc", "name": "Brown Leather Pancake Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A brown leather holster with belt slots on both sides, shown front and back."},
    {"ends": "615bfdc6", "name": "3D Leaf Camo Cap", "brand": "", "categoryId": APPAREL,
     "description": "A baseball cap covered in cut-out leaves in a gray, brown and green camouflage."},
    {"ends": "8a1bab0c", "name": "Tan Grip Sleeve", "brand": "", "categoryId": ACCESSORIES,
     "description": "A tan rubber grip sleeve with a stippled pattern that slips over a pistol grip, in a sealed bag."},
    {"ends": "2eb9d872", "name": "Browning Gold Logo Camo Cap", "brand": "Browning", "categoryId": APPAREL,
     "description": "A baseball cap in a tall-grass camouflage with a gold Browning Buckmark on the front."},
    {"ends": "388c2294", "name": "Gray Padded Gun Case", "brand": "", "categoryId": SHOTGUN,
     "description": "A long gray padded gun case with olive trim, a carry handle, and a hook-and-loop flap at the top."},
    {"ends": "14d18fa7", "name": "Suede Inside-Waistband Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black suede holster that sits inside the waistband, with a steel clip."},
    {"ends": "a35fb3b8", "name": "1101 Type Flashlight (Plus)", "brand": "", "categoryId": SECURITY,
     "description": "A black aluminum flashlight with a nylon holster and a charging lead, in a box marked 1101 Type Light Flashlight (Plus). The box describes it as a self-defense light."},
    {"ends": "54faeb75", "name": "Black Harness Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black nylon holster on a wide harness strap with a buckle."},
    {"ends": "acb9ae94", "name": "Olive Bucket Hat", "brand": "", "categoryId": APPAREL,
     "description": "An olive cotton bucket hat with a zip pocket on the crown."},
    {"ends": "634c2d05", "name": "Camp Shower Bag", "brand": "", "categoryId": CAMPING,
     "description": "A black camp shower bag with a red valve and shower head, in its packaging."},
    {"ends": "d8a18d20", "name": "Fast Rak Gun Rack", "brand": "Fast Rak", "categoryId": ACCESSORIES,
     "description": "Black foam gun-rack strips with slots for barrels. The card reads Fast Rak, magnetic or permanent adhesive."},
    {"ends": "85dee0f4", "name": "Stainless Cutlery Set", "brand": "", "categoryId": CAMPING,
     "description": "A stainless knife, fork and spoon with cut-out handles, joined on a ring."},
    {"ends": "34b59d37", "name": "Camo Fleece Hood with Drawcords", "brand": "", "categoryId": APPAREL,
     "description": "A fleece hood in a light leaf camouflage that covers the head, neck and face, with drawcords on both sides."},
    {"ends": "f6062269", "name": "Oak Camo Fleece Hood", "brand": "", "categoryId": APPAREL,
     "description": "A fleece hood in a white and brown oak-leaf camouflage, with a long neck flap and a drawcord."},
    {"ends": "fe16d628", "name": "KAKU 7\" Folding Saw", "brand": "KAKU", "categoryId": KNIVES,
     "description": "A folding garden saw with an orange and black grip, on a KAKU card marked 7 inches."},
    {"ends": "cfbda184", "name": "Sniper Scope Rings", "brand": "Sniper", "categoryId": OPTICS,
     "description": "A pair of black scope rings for a rail, with screws and an Allen key, in a clear case labeled Sniper."},
    {"ends": "33578599", "name": "Black Belt Holster", "brand": "", "categoryId": ACCESSORIES,
     "description": "A black nylon holster with a belt loop and a hook-and-loop strap."},
    {"ends": "1c44c825", "name": "Browning Branch Camo Cap", "brand": "Browning", "categoryId": APPAREL,
     "description": "A baseball cap in a dark branch camouflage with a tan Browning Buckmark, still on its Browning tag."},
    {"ends": "fcd89ba2", "name": "Slip-On Recoil Pad", "brand": "", "categoryId": SHOTGUN,
     "description": "A black rubber slip-on recoil pad with a crosshatch side panel, in a bag."},
    {"ends": "30d50e91", "name": "Browning Brush Camo Cap", "brand": "Browning", "categoryId": APPAREL,
     "description": "A baseball cap in a mossy brush camouflage with a pink Browning Buckmark on the front."},
    {"ends": "c5ed979d", "name": "Pruning Saw with Sheath", "brand": "", "categoryId": KNIVES,
     "description": "A curved pruning saw with a black and orange grip, and an orange sheath with a belt strap."},
    {"ends": "03448a6c", "name": "Slingshot with Laser Sight", "brand": "", "categoryId": SHOOTING,
     "description": "A slingshot with a blue metal handle and flat yellow bands, shown with a small laser sight, a mount, and steel balls."},
]


def save_webp(src: Path, dest: Path, max_side: int = 1400) -> None:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGB", im.size, (255, 255, 255))
    bg.paste(im, mask=im.getchannel("A"))
    scale = min(1.0, max_side / max(bg.size))
    if scale < 1:
        bg = bg.resize((round(bg.width * scale), round(bg.height * scale)), Image.Resampling.LANCZOS)
    bg.save(dest, "WEBP", quality=82, method=6)


def resolve_files() -> None:
    """Fill in "files" for the single photos and check every photo is used exactly once."""
    all_files = sorted(p.name for p in SRC.iterdir() if p.is_file() and p.suffix.lower() == ".png")
    for product in PRODUCTS:
        if "ends" in product:
            matches = [n for n in all_files if Path(n).stem.endswith(product["ends"])]
            if len(matches) != 1:
                raise SystemExit(f"{product['name']}: expected one file ending {product['ends']}, found {matches}")
            product["files"] = matches
    used = [n for p in PRODUCTS for n in p["files"]]
    missing = [n for n in used if not (SRC / n).is_file()]
    if missing:
        raise SystemExit("Missing files: " + ", ".join(missing))
    if len(used) != len(set(used)):
        raise SystemExit("A photo is used twice")
    unused = sorted(set(all_files) - set(used))
    if unused:
        raise SystemExit("Photos not in any product: " + ", ".join(unused))


def main() -> None:
    resolve_files()
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    base = datetime(2026, 12, 4, 15, 42, tzinfo=timezone.utc)
    statements = [f"DELETE FROM products WHERE id LIKE '{PREFIX}%';"]
    for index, product in enumerate(PRODUCTS, start=1):
        pid = f"{PREFIX}{index:03d}"
        images = []
        for shot, filename in enumerate(product["files"], start=1):
            rel = f"uploads/dec04/{pid}-{shot}.webp"
            save_webp(SRC / filename, OUT / f"{pid}-{shot}.webp")
            images.append(rel)
        ts = (base - timedelta(seconds=index)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        colors = product.get("colors")
        variants = []
        if len(images) > 1:
            variants = [
                {
                    "id": f"v{n}",
                    "name": colors[n - 1][0] if colors else str(n),
                    "color": colors[n - 1][1] if colors else "#8b8b7a",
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
            "categoryId": product["categoryId"],
            "price": 0,
            "compareAtPrice": None,
            "description": product["description"],
            "image": images[0],
            "details": [],
            "sizes": [],
            "variantLabel": "Color" if colors or not variants else "Photo",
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
        print(f"{pid}  {product['categoryId']:24}  {product['name']}  <- {', '.join(product['files'])}")
    SQL.write_text("\n".join(statements) + "\n", encoding="utf-8")
    print(f"Wrote {len(PRODUCTS)} products to {SQL}")


if __name__ == "__main__":
    main()
