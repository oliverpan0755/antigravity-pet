"""
Green-screen MP4 -> Transparent VP9-Alpha WebM converter for Antigravity Pet.
Inspired by dsh-pet's animation pipeline (https://github.com/PC2005-cloud/dsh-pet).

Features:
  - Automatically finds system `ffmpeg` or `imageio_ffmpeg` bundled binary.
  - Masks out bottom-right AI watermarks (e.g. 即梦AI) with pure green before keying.
  - Clean HSV chromakey + green despill -> 512x512 VP9 with alpha (yuva420p).

Usage:
  1. Put green-screen (#00FF00) mp4 videos into ./raw_videos/ named after states:
     idle.mp4, walk.mp4, think.mp4, wait.mp4, happy.mp4, angry.mp4, drag.mp4, sleep.mp4, eat_token.mp4
  2. Run: python scripts/video_to_webm.py
  3. Transparent .webm files are written to ./assets/webm/ and automatically take priority over PNG sprites.
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IN_DIR = ROOT / "raw_videos"
OUT_DIR = ROOT / "assets" / "webm"


def resolve_ffmpeg() -> str | None:
    sys_bin = shutil.which("ffmpeg")
    if sys_bin:
        return sys_bin
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def convert_one(ffmpeg_bin: str, src: Path, dst: Path, pingpong: bool = False):
    base_vf = (
        "drawbox=x=iw*0.74:y=ih*0.89:w=iw*0.26:h=ih*0.11:color=0x00FF00:t=fill,"
        "drawbox=x=0:y=0:w=iw*0.26:h=ih*0.10:color=0x00FF00:t=fill,"
        "chromakey=0x00FF00:0.24:0.08,"
        "despill=type=green:mix=0.55:expand=0,"
        "scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,"
        "pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,"
        "format=yuva420p"
    )
    if pingpong:
        fc = (
            f"[0:v]{base_vf},split=2[f][r0];"
            "[r0]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[rev];"
            "[f]trim=start_frame=1,setpts=PTS-STARTPTS[fwd];"
            "[rev][fwd]concat=n=2:v=1:a=0,format=yuva420p[out]"
        )
        cmd = [
            ffmpeg_bin, "-y", "-i", str(src),
            "-filter_complex", fc, "-map", "[out]",
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
            "-auto-alt-ref", "0", "-crf", "26", "-b:v", "0", "-an",
            str(dst),
        ]
    else:
        cmd = [
            ffmpeg_bin, "-y", "-i", str(src),
            "-vf", base_vf,
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
            "-auto-alt-ref", "0", "-crf", "24", "-b:v", "0", "-an",
            str(dst),
        ]
    print(f"Converting {src.name} -> {dst.name} (pingpong={pingpong})...")
    subprocess.run(cmd, check=True)


def main():
    pingpong = "--pingpong" in sys.argv
    ffmpeg_bin = resolve_ffmpeg()
    if not ffmpeg_bin:
        print("Error: ffmpeg not found. Run `pip install imageio-ffmpeg` or `winget install Gyan.FFmpeg`.")
        sys.exit(1)

    IN_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    videos = sorted(p for p in IN_DIR.iterdir() if p.suffix.lower() in (".mp4", ".mov", ".mkv", ".webm"))
    if not videos:
        print(f"No source videos found in {IN_DIR}.")
        return

    for v in videos:
        dst = OUT_DIR / f"{v.stem.lower()}.webm"
        convert_one(ffmpeg_bin, v, dst, pingpong=pingpong)

    print("Done! Transparent .webm animations are ready in assets/webm/.")


if __name__ == "__main__":
    main()
