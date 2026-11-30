"""
Chroma-key (green screen) removal + edge despill + bounding-box normalization
for Gemini Neko desktop pet sprites. Uses only Python stdlib + Pillow.
"""
import colorsys
import os
import sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

RAW_DIR = Path(__file__).resolve().parent.parent / "raw_sprites"
OUT_DIR = Path(__file__).resolve().parent.parent / "assets" / "sprites"
CANVAS_SIZE = 512
TARGET_HEIGHT = 448
BOTTOM_MARGIN = 22


def is_green_bg(r, g, b):
    # Pure green screen detection in HSV + RGB dominance
    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    # Hue around 120 deg (0.20 to 0.45 in [0,1]) with decent saturation and green dominance
    if 0.19 <= h <= 0.46 and s >= 0.30 and v >= 0.22 and g > r + 18 and g > b + 18:
        return True
    return False


def remove_green_screen(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Step 1: Flood-fill from all border pixels that look green (protects any green inside character)
    visited = bytearray(w * h)
    q = deque()

    def try_seed(x, y):
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0 or is_green_bg(r, g, b):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, a = px[nx, ny]
                    if a == 0 or is_green_bg(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Step 2: Also clear enclosed pure-green pockets (e.g. between hair strands / legs)
    # Using stricter threshold so we don't touch character colors (Gemini Neko is blue/purple/pink/white/gold, no green!)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            if 0.22 <= hh <= 0.44 and ss >= 0.42 and vv >= 0.30 and g > r + 35 and g > b + 35:
                px[x, y] = (0, 0, 0, 0)

    # Step 3: Soft edge feathering + green despill on pixels adjacent to transparency
    # Find boundary pixels (opaque pixels touching transparent pixels)
    for _pass in range(2):
        boundary = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    boundary.append((x, y, r, g, b, a))
        for x, y, r, g, b, a in boundary:
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            if 0.18 <= hh <= 0.47 and g > max(r, b):
                spill = g - max(r, b)
                if spill > 28 and ss > 0.28:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    # Despill green channel to max(r, b) and soften alpha
                    new_g = min(g, max(r, b))
                    new_a = max(0, int(a * (1.0 - min(0.7, spill / 60.0))))
                    px[x, y] = (r, new_g, b, new_a)

    return rgba


def normalize_sprite(rgba: Image.Image, is_sleep: bool = False) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size

    if is_sleep:
        # Sleeping pose is wider and lower
        max_w = int(CANVAS_SIZE * 0.86)
        max_h = int(CANVAS_SIZE * 0.56)
        scale = min(max_w / cw, max_h / ch)
    else:
        max_w = int(CANVAS_SIZE * 0.86)
        max_h = TARGET_HEIGHT
        scale = min(max_w / cw, max_h / ch)

    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    ox = (CANVAS_SIZE - nw) // 2
    oy = CANVAS_SIZE - BOTTOM_MARGIN - nh
    canvas.paste(resized, (ox, max(12, oy)), resized)
    return canvas


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if not RAW_DIR.exists():
        print(f"No raw_sprites directory at {RAW_DIR}")
        sys.exit(1)

    files = sorted(p for p in RAW_DIR.iterdir() if p.suffix.lower() in (".png", ".webp", ".jpg", ".jpeg"))
    if not files:
        print("No images found in raw_sprites/")
        sys.exit(1)

    for src in files:
        print(f"Processing {src.name}...")
        img = Image.open(src)
        cut = remove_green_screen(img)
        norm = normalize_sprite(cut, is_sleep=(src.stem.lower() in ("sleep", "cry")))
        dst = OUT_DIR / f"{src.stem.lower()}.png"
        norm.save(dst, "PNG", optimize=True)
        print(f"  -> {dst}")

    print("All sprites processed successfully.")


if __name__ == "__main__":
    main()
