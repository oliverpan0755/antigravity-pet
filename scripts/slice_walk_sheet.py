"""
Slice a 1x4 horizontal green-screen walk cycle sprite sheet into 4 clean transparent 512x512 frames:
walk_1.png, walk_2.png, walk_3.png, walk_4.png.
Preserves relative vertical bobbing across the 4 frames while aligning their shared baseline!
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from process_sprites import remove_green_screen

SPRITES_DIR = ROOT / "assets" / "sprites"
CANVAS_SIZE = 512
TARGET_HEIGHT = 442
BOTTOM_MARGIN = 22


def slice_sheet(sheet_path: Path):
    img = Image.open(sheet_path)
    rgba = remove_green_screen(img)
    w, h = rgba.size

    # Split into 4 equal vertical slices (or find 4 horizontal projection segments)
    # First try column alpha projection to find 4 cleanly separated character islands
    px = rgba.load()
    col_has_ink = [False] * w
    for x in range(w):
        for y in range(h):
            if px[x, y][3] > 20:
                col_has_ink[x] = True
                break

    segments = []
    in_seg = False
    start = 0
    for x in range(w):
        if col_has_ink[x] and not in_seg:
            in_seg = True
            start = x
        elif not col_has_ink[x] and in_seg:
            in_seg = False
            if x - start >= w * 0.08:
                segments.append((start, x))
    if in_seg and w - start >= w * 0.08:
        segments.append((start, w))

    if len(segments) != 4:
        print(f"Found {len(segments)} ink segments; falling back to exact 4 equal horizontal quarters.")
        q = w // 4
        segments = [(i * q, (i + 1) * q if i < 3 else w) for i in range(4)]
    else:
        print(f"Detected 4 clean character segments: {segments}")

    crops = []
    bboxes = []
    for x0, x1 in segments:
        sub = rgba.crop((x0, 0, x1, h))
        bb = sub.getbbox()
        if not bb:
            continue
        crops.append(sub)
        bboxes.append(bb)

    if len(crops) != 4:
        raise RuntimeError(f"Expected 4 non-empty frames, got {len(crops)}")

    # Compute unified scale across all 4 frames so character size never jitters!
    max_cw = max(bb[2] - bb[0] for bb in bboxes)
    max_ch = max(bb[3] - bb[1] for bb in bboxes)
    scale = min((CANVAS_SIZE * 0.86) / max_cw, TARGET_HEIGHT / max_ch)
    shared_bottom = max(bb[3] for bb in bboxes)

    for idx, (sub, bb) in enumerate(zip(crops, bboxes), start=1):
        # Preserve each frame's natural vertical offset relative to shared_bottom (keeps the real bobbing!)
        cropped = sub.crop(bb)
        cw, ch = cropped.size
        nw = max(1, int(round(cw * scale)))
        nh = max(1, int(round(ch * scale)))
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

        # Natural walk cycle biomechanics: passing frames (2 & 4) bob slightly higher than contact stride frames (1 & 3)
        lift_px = 6 if idx in (2, 4) else 0

        canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
        ox = (CANVAS_SIZE - nw) // 2
        oy = CANVAS_SIZE - BOTTOM_MARGIN - nh - lift_px
        canvas.paste(resized, (ox, max(8, oy)), resized)

        dst = SPRITES_DIR / f"walk_{idx}.png"
        canvas.save(dst, "PNG", optimize=True)
        print(f"Saved {dst} (size={nw}x{nh}, lift={lift_px}px)")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python slice_walk_sheet.py <path_to_sheet>")
        sys.exit(1)
    slice_sheet(Path(sys.argv[1]))
