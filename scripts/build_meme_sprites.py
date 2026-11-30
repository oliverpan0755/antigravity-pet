"""
Process newly added meme sprites:
1. Green-screen chroma-key for idle_blink.jpg
2. Clean white-background flood-fill cutout for user-uploaded meme stickers (bonk, eat_fish, sign_qu)
3. Composite dramatic golden-purple shockwave aura onto angry.png to craft wu_palm.png (老吴撼地掌)
"""
import math
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "assets" / "sprites"
RAW_DIR = ROOT / "raw_sprites"
UPLOADED_DIR = Path(
    r"C:\Users\潘格拉斯的暗影精灵11\.gemini\antigravity\brain\61bd5160-82ab-43d9-82a7-91c097a92e0d\.user_uploaded"
)

CANVAS_SIZE = 512
TARGET_HEIGHT = 448
BOTTOM_MARGIN = 22


def remove_white_bg(img: Image.Image, threshold: int = 240) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q = deque()

    def is_white(r, g, b, a):
        if a == 0:
            return True
        return r >= threshold and g >= threshold and b >= threshold and max(r, g, b) - min(r, g, b) < 22

    def seed(x, y):
        idx = y * w + x
        if visited[idx]:
            return
        if is_white(*px[x, y]):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_white(*px[nx, ny]):
                    visited[idx] = 1
                    q.append((nx, ny))

    # Soften 1px white halo along outer boundary
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                lum = (r + g + b) / 3.0
                if lum > 225 and max(r, g, b) - min(r, g, b) < 24:
                    px[x, y] = (r, g, b, int(a * 0.35))
    return rgba


def fit_to_canvas(rgba: Image.Image, max_h: int = TARGET_HEIGHT, crop_top_ratio: float = 0.0) -> Image.Image:
    if crop_top_ratio > 0:
        w, h = rgba.size
        rgba = rgba.crop((0, int(h * crop_top_ratio), w, h))
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    scale = min((CANVAS_SIZE * 0.90) / cw, max_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    ox = (CANVAS_SIZE - nw) // 2
    oy = CANVAS_SIZE - BOTTOM_MARGIN - nh
    canvas.paste(resized, (ox, max(12, oy)), resized)
    return canvas


def build_wu_palm():
    angry_path = SPRITES_DIR / "angry.png"
    if not angry_path.exists():
        print("angry.png not found, skipping wu_palm")
        return
    base = Image.open(angry_path).convert("RGBA")
    canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))

    # 1. Back golden-purple martial shockwave aura & speed lines
    aura = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(aura)
    cx, cy = CANVAS_SIZE // 2, int(CANVAS_SIZE * 0.56)

    # Radial burst rays
    for i in range(24):
        angle = (math.pi * 2 * i) / 24.0
        r1 = 110 if i % 2 == 0 else 135
        r2 = 235 if i % 2 == 0 else 200
        x1, y1 = cx + math.cos(angle) * r1, cy + math.sin(angle) * r1
        x2, y2 = cx + math.cos(angle) * r2, cy + math.sin(angle) * r2
        color = (255, 210, 95, 190) if i % 2 == 0 else (196, 130, 255, 175)
        draw.line([(x1, y1), (x2, y2)], fill=color, width=5 if i % 2 == 0 else 3)

    # Ground shockwave ellipses under feet
    fy = CANVAS_SIZE - BOTTOM_MARGIN - 20
    draw.ellipse([cx - 210, fy - 42, cx + 210, fy + 38], outline=(255, 214, 102, 220), width=7)
    draw.ellipse([cx - 165, fy - 28, cx + 165, fy + 24], outline=(196, 140, 255, 210), width=4)

    aura_glow = aura.filter(ImageFilter.GaussianBlur(radius=4))
    canvas.alpha_composite(aura_glow)
    canvas.alpha_composite(aura)

    # 2. Composite furious catgirl slightly forward & dynamic
    canvas.alpha_composite(base)

    # 3. Front palm-strike golden starlight ring near her raised paws
    front = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    fd = ImageDraw.Draw(front)
    px, py = cx + 52, int(CANVAS_SIZE * 0.49)
    fd.ellipse([px - 42, py - 42, px + 42, py + 42], outline=(255, 232, 138, 235), width=5)
    fd.ellipse([px - 24, py - 24, px + 24, py + 24], fill=(255, 224, 120, 120), outline=(255, 250, 210, 240), width=3)
    # Four-pointed impact star
    star_pts = [
        (px, py - 56), (px + 12, py - 12),
        (px + 56, py), (px + 12, py + 12),
        (px, py + 56), (px - 12, py + 12),
        (px - 56, py), (px - 12, py - 12),
    ]
    fd.polygon(star_pts, fill=(255, 244, 185, 215), outline=(255, 195, 70, 240))

    front_glow = front.filter(ImageFilter.GaussianBlur(radius=3))
    canvas.alpha_composite(front_glow)
    canvas.alpha_composite(front)

    out = SPRITES_DIR / "wu_palm.png"
    canvas.save(out, "PNG", optimize=True)
    print(f"Created {out}")


def main():
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)

    # Cutout uploaded meme images (clean white bg)
    memes = [
        ("media_1795966194414_7e2d5b6e.webp", "bonk.png", 448, 0.0),
        ("media_1795966284912_3cbfd761.webp", "eat_fish.png", 410, 0.22),  # crop out top Chinese title
        ("media_1795966279984_c9b9e7a8.webp", "sign_qu.png", 436, 0.0),
    ]
    for src_name, dst_name, max_h, crop_top in memes:
        src = UPLOADED_DIR / src_name
        if not src.exists():
            print(f"Missing {src}")
            continue
        im = Image.open(src)
        cut = remove_white_bg(im)
        norm = fit_to_canvas(cut, max_h=max_h, crop_top_ratio=crop_top)
        dst = SPRITES_DIR / dst_name
        norm.save(dst, "PNG", optimize=True)
        print(f"Created {dst}")

    build_wu_palm()


if __name__ == "__main__":
    main()
