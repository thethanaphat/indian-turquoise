"""สร้างไอคอน PNG จากรูปทรงเดียวกับ public/icons/icon.svg
รันใหม่เมื่อเปลี่ยนรูปไอคอน: python3 scripts/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"


def draw(size: int) -> Image.Image:
    s = size * 4  # วาดใหญ่แล้วย่อ ได้ขอบเนียน
    u = s / 64
    img = Image.new("RGB", (s, s), (43, 29, 24))
    d = ImageDraw.Draw(img)
    for r, color in ((19, (207, 211, 209)), (16.5, (31, 179, 169))):
        d.ellipse([(32 - r) * u, (32 - r) * u, (32 + r) * u, (32 + r) * u], fill=color)
    for line in ([(19, 27), (27, 31), (32, 28), (38, 36), (47, 34)], [(27, 31), (25, 40), (30, 46)], [(38, 36), (37, 45)]):
        d.line([(x * u, y * u) for x, y in line], fill=(11, 95, 92), width=int(1.6 * u), joint="curve")
    shine = Image.new("L", (s, s), 0)
    ImageDraw.Draw(shine).ellipse([20 * u, 19.5 * u, 32 * u, 25.5 * u], fill=150)
    shine = shine.rotate(28, center=(26 * u, 22.5 * u))
    img.paste((255, 255, 255), mask=shine)
    return img.resize((size, size), Image.LANCZOS)


for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
    draw(size).save(OUT / name)
