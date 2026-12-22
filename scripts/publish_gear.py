"""Add the mixed catalog photos on top of the footwear already in the store.

Numbered files stay grouped the way they were named. Hash-named files are one
product each. Exact duplicate exports and the lower-resolution copies of the
same photos are left out. Every price is 0.
"""
import json
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image

SRC = Path(r"C:\Users\User\Desktop\New folder (2)\New folder\wetransfer_screenshot_20261201_180730_chatgpt-jpg_2026-12-01_1657")
OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "gear"
SQL = Path(__file__).resolve().parent / "gear.sql"

SKIP = {
    "file_00000000ffac81f6a77dc0ace90ad279.png",
    "file_00000000c1708210a227717af6e80a7d.png",
    "file_00000000cb1481f4a4e4a06f4d51a3b5.png",
    "Screenshot_20261201_175112_ChatGPT.jpg",
    "Screenshot_20261201_180720_ChatGPT.jpg",
    "Screenshot_20261201_180730_ChatGPT.jpg",
}

# Grouped by the number in the file name, plus the two loose photos that are not duplicates.
GROUPED = [
    {
        "name": "Multibirds Electronic Caller",
        "brand": "Multibirds",
        "categoryId": "cat-gadgets",
        "description": "An electronic game call in a black box marked Multibirds. The unit has a speaker grille and a yellow keypad, shown in the closed box and open in the case.",
        "files": ["1.1.png", "1.2.png"],
    },
    {
        "name": "Multibirds Caller with Antenna",
        "brand": "Multibirds",
        "categoryId": "cat-gadgets",
        "description": "A handheld electronic caller with a short antenna and a yellow keypad, packed in a black Multibirds box.",
        "files": ["2.1.png", "2.2.png"],
    },
    {
        "name": "Camo Tumblers",
        "brand": "",
        "categoryId": "cat-camping",
        "description": "Tall tumblers with clear lids, shown in four camouflage patterns: pink, orange, gray branch, and brown leaf.",
        "files": ["3.1.png", "3.2.png", "3.3.png", "3.4.png"],
    },
    {
        "name": "5m Outdoor Extension Cord",
        "brand": "",
        "categoryId": "cat-camping",
        "description": "An orange outdoor extension cord, coiled in a round bag marked 5m.",
        "files": ["4.1.png"],
    },
    {
        "name": "Rechargeable Induction Headlamp",
        "brand": "",
        "categoryId": "cat-camping",
        "description": "A rechargeable headlamp with a wide light panel and an elastic strap. Shown on the strap, with the spec card, and with its box.",
        "files": ["5.1.png", "5.2.png", "5.3.png"],
    },
    {
        "name": "COBA CB-350X Flashlight",
        "brand": "COBA",
        "categoryId": "cat-gadgets",
        "description": "A USB rechargeable flashlight, model CB-350X. The yellow box is marked 1800LM. Shown on the box and seated in an open case.",
        "files": ["6.1.png", "6.2.png", "6.3.png"],
    },
    {
        "name": "Camp Axe",
        "brand": "",
        "categoryId": "cat-knives-and-tools",
        "description": "A black camp axe with a hammer poll and a sheath. Shown sheathed and out of the sheath.",
        "files": ["7.1.png", "7.2.png"],
    },
    {
        "name": "Power Style Flashlight",
        "brand": "Power Style",
        "categoryId": "cat-gadgets",
        "description": "A compact flashlight in an olive Power Style case, with a wrist strap and a side light panel.",
        "files": ["8.1.png", "8.2.png"],
    },
    {
        "name": "Multisound Electronic Caller",
        "brand": "Multisound",
        "categoryId": "cat-gadgets",
        "description": "An electronic caller with a speaker and a yellow keypad, in a box marked Multisound.",
        "files": ["9.1.png", "9.2.png"],
    },
    {
        "name": "Strap Mount",
        "brand": "",
        "categoryId": "cat-accessories",
        "description": "A black strap mount with a clamp, shown as a head strap and as a chest harness.",
        "files": ["10.1.png", "10.2.png"],
    },
    {
        "name": "3M Hearing Protection",
        "brand": "3M",
        "categoryId": "cat-shooting",
        "description": "Over-ear hearing muffs. One pair is black with a red stripe and the other is yellow. Both carry a 3M mark. Shown as pairs and as single muffs.",
        "files": ["11.1.png", "11.2.png", "11.3.png", "11.4.png"],
    },
    {
        "name": "Multi Hunt Caller Kit",
        "brand": "Multi Hunt",
        "categoryId": "cat-gadgets",
        "description": "A camouflage electronic game-call kit marked Multi Hunt, with a handheld unit, a horn speaker, and a small remote.",
        "files": ["12.1.png", "12.2.png"],
    },
    {
        "name": "Red and Gold Flasks",
        "brand": "",
        "categoryId": "cat-camping",
        "description": "Two red flasks with gold caps, one shorter and one taller.",
        "files": ["bottle.png"],
    },
    {
        "name": "Ported Muzzle Device",
        "brand": "",
        "categoryId": "cat-shotgun-accessories",
        "description": "A black ported muzzle device with side openings, a toothed crown, and a threaded base.",
        "files": ["Screenshot_20261201_175053_ChatGPT.jpg"],
    },
    {
        "name": "OLX-YH Telescopic Baton",
        "brand": "OLX-YH",
        "categoryId": "cat-security",
        "description": "A black telescopic baton packed with a wall charger. The box reads OLX-YH.",
        "files": ["Screenshot_20261201_173809_ChatGPT.jpg"],
    },
]

# One entry per remaining file, in sorted filename order.
SINGLES = [
    ("5.11 Field Watch", "5.11", "cat-gadgets", "A black digital watch resting on a black tin marked 5.11."),
    ("Stainless Carafe", "", "cat-camping", "A stainless carafe with a black lid and a small red button on the top."),
    ("Red-Bezel Digital Watch", "", "cat-gadgets", "A black digital watch with a red bezel, shown in a clear display case."),
    ("Threaded Steel Tube", "", "cat-shotgun-accessories", "A dark steel tube with a threaded section near one end."),
    ("0.5L Vacuum Flask", "", "cat-camping", "A stainless vacuum flask with a black strap and a handle. The box is marked 0.5L."),
    ("Akko Star Emergency Light", "Akko Star", "cat-camping", "A white Akko Star LED emergency light, marked 3W + 1W, shown with its box."),
    ("NATO Aerosol", "NATO", "cat-security", "A boxed aerosol marked American Style NATO, in a green carton with a red star."),
    ("Caller Horn Speaker", "", "cat-gadgets", "A black horn speaker with a coiled lead and a 3.5mm plug, for an electronic caller."),
    ("Steel Tube Set", "", "cat-shotgun-accessories", "A standing bundle of dark metal tubes."),
    ("P50 W582 Searchlight", "P50", "cat-gadgets", "A box for a P50 multifunctional searchlight, model W582, showing the light on a small stand."),
    ("5.11 Watch, Olive Strap", "5.11", "cat-gadgets", "A digital watch with an olive strap, packed in a black tin marked 5.11."),
    ("Gun Cleaning Kit", "", "cat-shotgun-accessories", "An aluminum-cased cleaning kit with rods, brushes, and a printed layout card in the lid."),
    ("Square Digital Watch", "", "cat-gadgets", "A square digital watch with a metal bezel and a black strap, shown in a clear case."),
    ("1.0L Power Bottle", "", "cat-camping", "A stainless vacuum bottle with a black strap. The box reads Power Bottle, 1.0L."),
    ("Black Tube", "", "cat-shotgun-accessories", "A matte black tube, open at one end."),
    ("Olive Caller Speaker", "", "cat-gadgets", "A small olive speaker with a coiled lead and a 3.5mm plug."),
    ("15m Outdoor Extension Cord", "", "cat-camping", "An orange outdoor extension cord, coiled in a round bag marked 15m."),
    ("Threaded Barrel Adapter", "", "cat-shotgun-accessories", "A short steel tube with a threaded end and a smooth end."),
    ("Triple LED Headlamp", "", "cat-camping", "A headlamp with three round LEDs and a wide lower panel, on a patterned strap. The box is marked LED."),
    ("Seagull Riflescope", "Seagull", "cat-optics", "A black riflescope with turrets and ring mounts, in front of a blue Seagull box."),
    ("Cased Electronic Caller", "", "cat-gadgets", "An electronic caller in a hard case, with a remote, a control box, and two round speakers."),
    ("High Intensity Searchlight", "", "cat-gadgets", "A large handheld searchlight with a pistol grip, shown beside its box marked High Intensity Searchlight."),
    ("Portable Power Unit", "", "cat-gadgets", "A black power unit with jumper clamps and a socket. The box is marked 2 USB and 3100mAh."),
    ("Aviflex Fiber-Optic Sights", "Aviflex", "cat-shooting", "A three-pack of fiber-optic sight rods in green, orange, and red. The card reads Aviflex."),
    ("Waterproof COB Flashlight", "", "cat-gadgets", "A small flashlight in a clear waterproof housing, with a yellow COB panel and a USB plug. The box reads Flashlight."),
    ("Stilcrin Gun Oil", "Stilcrin", "cat-shotgun-accessories", "An aerosol can of Stilcrin gun oil, marked lubricant for arms."),
    ("Power Style Case", "Power Style", "cat-gadgets", "A black hard case labeled Power Style."),
    ("Tactical Axe with Sheath", "", "cat-knives-and-tools", "A black axe with a hammer poll, shown beside its sheath."),
    ("USB Charging LED Flashlight", "", "cat-gadgets", "A black flashlight with a side light panel and a wrist strap, packed in an olive case marked USB charging LED flashlight."),
    ("Cleaning Kit with Glasses", "", "cat-shotgun-accessories", "An aluminum-cased cleaning kit with rods, brushes, and a pair of tinted glasses."),
    ("Motorized Bird Decoy", "", "cat-gadgets", "Two bird decoys on a motorized base, with red and black leads."),
    ("Suoer Fast Charger", "Suoer", "cat-gadgets", "A Suoer smart fast charger, model SON-1205B, with alligator clips and a mains plug."),
    ("COB Keychain Light", "", "cat-gadgets", "A small square COB light with a clip, shown with its box marked COB rechargeable keychain light."),
    ("Camo Sunglasses", "", "cat-accessories", "Dark sunglasses in a camouflage drawstring pouch."),
    ("COB Keychain Light with Cable", "", "cat-gadgets", "A square COB keychain light with a short USB cable, shown in front of its box."),
    ("Liontori Gun Color", "Liontori", "cat-shotgun-accessories", "A bottle of Liontori gun color, marked Blau."),
    ("Olive Horn Speaker", "", "cat-gadgets", "An olive horn speaker on a metal bracket, with a coiled lead and a 3.5mm plug."),
    ("Round Caller Speaker", "", "cat-gadgets", "A round olive speaker with a long lead and a 3.5mm plug."),
    ("P50 Searchlight", "P50", "cat-gadgets", "A P50 multifunctional searchlight, model W582, shown with its box and the handheld light."),
    ("Camping LED Flashlight", "", "cat-camping", "A black and yellow camping flashlight on a stand. The box reads W5187-1 and camping LED flashlight."),
    ("KQ 3388 Horn Speaker", "", "cat-gadgets", "A black horn speaker on a round base. The base is marked KQ 3388, and a lead ends in a right-angle plug."),
    ("Long Choke Tube", "", "cat-shotgun-accessories", "A long dark metal tube with a threaded section."),
    ("Battery-Pack Headlamp", "", "cat-camping", "A headlamp with a separate battery pack on the strap. The box reads LED headlamp."),
    ("Choke Tube Set", "", "cat-shotgun-accessories", "Five dark metal choke tubes of mixed lengths, laid in a row."),
    ("Camo Horn Caller", "", "cat-gadgets", "A camouflage electronic caller with a horn speaker and a short antenna."),
    ("0.75L Vacuum Flask", "", "cat-camping", "A stainless vacuum flask with a black strap. The box is marked 0.75L."),
    ("10m Outdoor Extension Cord", "", "cat-camping", "An orange outdoor extension cord, coiled in a round bag marked 10m."),
    ("Matte Black Tube", "", "cat-shotgun-accessories", "A long matte-black tube."),
    ("Gun Oil Spray", "", "cat-shotgun-accessories", "An aerosol of gun oil, shown from the back of the can and marked lubricant gun oil."),
    ("NATO Aerosol Box", "NATO", "cat-security", "A green box marked American Style NATO, with the can pictured on the front."),
    ("12V Travel Mug", "", "cat-camping", "A stainless travel mug with a black lid and a 12-volt plug in the base."),
    ("Bracket Horn Speaker", "", "cat-gadgets", "An olive horn speaker mounted on a bracket, with a coiled lead."),
    ("Suunto Field Watch", "Suunto", "cat-gadgets", "A black Suunto digital watch in a gray tray. The face shows the time and a compass reading."),
    ("Zoom Flashlight", "", "cat-gadgets", "A black zoom flashlight with a green lanyard, beside a box marked super light rechargeable flashlight."),
    ("Dome Caller Speaker", "", "cat-gadgets", "A dark green dome speaker on a round base, with a long lead and a 3.5mm plug."),
    ("Flashlight Kit", "", "cat-gadgets", "A black flashlight kit in a hard case, with a battery, a charger, and a mount in foam."),
    ("Akko Star 3W Light", "Akko Star", "cat-camping", "A white Akko Star LED emergency light, marked 3W + 1W, shown beside its box."),
    ("Water Resist Sports Watch", "", "cat-gadgets", "A black sports watch with an analog face and a digital window, marked water resist, in a clear case."),
    ("Game Call Reed", "", "cat-gadgets", "A game-call reed in a clear tube, shown in the tube and beside it."),
    ("5.11 Watch, Green Strap", "5.11", "cat-gadgets", "A digital watch with a green strap in a black tin marked 5.11."),
    ("Akko Star 5W Light", "Akko Star", "cat-camping", "A white Akko Star rechargeable emergency light, marked 5W + 1W, shown with its box."),
    ("Rechargeable Torch Kit", "", "cat-gadgets", "A rechargeable torch kit with a power box, spare bulbs, and a lead."),
    ("Suunto Digital Watch", "Suunto", "cat-gadgets", "A black Suunto digital watch with a red display, in a black box marked Suunto."),
    ("Vacuum Flask Set", "", "cat-camping", "Three stainless vacuum flasks with black straps, in three heights."),
    ("Olive Plug-in Horn", "", "cat-gadgets", "An olive horn speaker with a coiled lead and a 3.5mm plug."),
    ("Handheld Spotlight", "", "cat-gadgets", "A handheld spotlight with a row of colored lenses on the box, and a red switch on the light."),
    ("NATO Boxed Aerosol", "NATO", "cat-security", "A green box marked American Style NATO, showing the black can on the front."),
    ("COB Headlamp", "", "cat-camping", "A black headlamp with a wide COB panel and an orange-patterned strap."),
    ("Police Aerosol", "Police", "cat-security", "A black aerosol in a box marked Police, with an eagle on the carton."),
    ("Olive Dome Speaker", "", "cat-gadgets", "A small olive dome speaker with a lead and a 3.5mm plug."),
    ("Riflescope", "", "cat-optics", "A black riflescope with ring mounts, in front of a black box marked Riflescope."),
    ("Threaded Barrel Extension", "", "cat-shotgun-accessories", "A black barrel extension with a threaded joint in the middle and a longer smooth section."),
    ("Suunto Red-Face Watch", "Suunto", "cat-gadgets", "A black Suunto watch with a red face, in a black box marked Suunto."),
    ("5.11 Watch", "5.11", "cat-gadgets", "A black digital watch with 511 on the strap, in a tin marked 5.11."),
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
    singles = sorted(p.name for p in SRC.iterdir() if p.is_file() and p.name.startswith("file_") and p.name not in SKIP)
    if len(singles) != len(SINGLES):
        raise SystemExit(f"Expected {len(SINGLES)} single photos, found {len(singles)}")
    products = list(GROUPED)
    for filename, (name, brand, category, description) in zip(singles, SINGLES):
        products.append({
            "name": name,
            "brand": brand,
            "categoryId": category,
            "description": description,
            "files": [filename],
        })
    missing = [name for p in products for name in p["files"] if not (SRC / name).is_file()]
    if missing:
        raise SystemExit("Missing files: " + ", ".join(missing))
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    base = datetime(2026, 12, 1, 18, 10, tzinfo=timezone.utc)
    statements = ["DELETE FROM products WHERE id LIKE 'gd%';"]
    for index, product in enumerate(products, start=1):
        pid = f"gd{index:03d}"
        images = []
        for shot, filename in enumerate(product["files"], start=1):
            rel = f"uploads/gear/{pid}-{shot}.webp"
            save_jpg(SRC / filename, OUT / f"{pid}-{shot}.webp")
            images.append(rel)
        ts = (base - timedelta(seconds=index)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        variants = []
        if len(images) > 1:
            variants = [
                {"id": f"v{n}", "name": str(n), "color": "#8b8b7a", "image": rel, "price": None, "inStock": True}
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
        print(f"{pid}  {product['categoryId']:28}  {product['name']}")
    SQL.write_text("\n".join(statements) + "\n", encoding="utf-8")
    print(f"Wrote {len(products)} products to {SQL}")


if __name__ == "__main__":
    main()
