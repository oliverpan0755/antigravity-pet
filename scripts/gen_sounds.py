"""
Generate high-quality 44.1kHz 16-bit PCM WAV sound effects for Antigravity Pet
using only Python stdlib (math, random, struct, wave).
Users can drop any custom .wav with the same name into assets/sounds/ to override.
"""
import math
import random
import struct
import wave
from pathlib import Path

SR = 44100
OUT_DIR = Path(__file__).resolve().parent.parent / "assets" / "sounds"


def write_wav(name: str, samples: list[float]):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / name
    # Soft-clip & normalize
    peak = max((abs(s) for s in samples), default=1.0)
    scale = 0.88 / peak if peak > 0.88 else 1.0
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s * scale))
            frames.extend(struct.pack("<h", int(v * 32767)))
        wf.writeframes(bytes(frames))
    print(f"Wrote {path.name} ({len(samples)/SR:.2f}s)")


def gen_nya():
    # Cute melodic "nya~" pitch rise then gentle fall with warm harmonics
    dur = 0.28
    n = int(SR * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        # Pitch contour: 580Hz -> 940Hz -> 720Hz
        if u < 0.35:
            f = 580 + (940 - 580) * math.sin((u / 0.35) * math.pi * 0.5)
        else:
            f = 940 - (940 - 690) * ((u - 0.35) / 0.65) ** 1.3
        phase += 2 * math.pi * f / SR
        env = math.sin(min(1.0, u / 0.08) * math.pi * 0.5) * ((1.0 - u) ** 0.75)
        val = (0.65 * math.sin(phase) + 0.28 * math.sin(2 * phase) + 0.12 * math.sin(3 * phase)) * env * 0.7
        out.append(val)
    write_wav("nya.wav", out)


def gen_hiss():
    # Expressive cat hiss (filtered white noise burst + sharp high-mid formant)
    dur = 0.34
    n = int(SR * dur)
    out = []
    prev = 0.0
    prev2 = 0.0
    rng = random.Random(42)
    for i in range(n):
        t = i / SR
        u = t / dur
        noise = rng.uniform(-1.0, 1.0)
        # High-pass emphasis for crisp "kshhh!" hiss
        hp = noise - 0.85 * prev + 0.25 * prev2
        prev2 = prev
        prev = noise
        env = math.sin(min(1.0, u / 0.12) * math.pi * 0.5) * ((1.0 - u) ** 1.2)
        # Tiny vocal growl undertone
        growl = 0.12 * math.sin(2 * math.pi * (460 - 180 * u) * t)
        out.append((hp * 0.55 + growl) * env)
    write_wav("hiss.wav", out)


def gen_bonk():
    # Classic hollow wooden mallet "BONK!"
    dur = 0.24
    n = int(SR * dur)
    out = []
    phase1 = 0.0
    phase2 = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        f1 = 360 * math.exp(-t * 14) + 190
        f2 = 780 * math.exp(-t * 22) + 410
        phase1 += 2 * math.pi * f1 / SR
        phase2 += 2 * math.pi * f2 / SR
        env = math.exp(-t * 17)
        click = math.exp(-t * 140) * 0.6
        val = (0.7 * math.sin(phase1) + 0.35 * math.sin(phase2) + click) * env
        out.append(val)
    write_wav("bonk.wav", out)


def gen_land():
    # Soft bouncy pillowy thump
    dur = 0.14
    n = int(SR * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        f = 190 * math.exp(-t * 24) + 72
        phase += 2 * math.pi * f / SR
        env = math.exp(-t * 26)
        out.append(math.sin(phase) * env * 0.72)
    write_wav("land.wav", out)


def gen_palm():
    # Epic "老吴撼地掌": quick fierce charge + deep earth-shattering sub boom + crackle
    dur = 0.62
    n = int(SR * dur)
    out = []
    p_sub = 0.0
    p_mid = 0.0
    rng = random.Random(7)
    for i in range(n):
        t = i / SR
        if t < 0.09:
            # Fierce hiss/charge whoosh
            u = t / 0.09
            val = (rng.uniform(-0.4, 0.4) + 0.35 * math.sin(2 * math.pi * (300 + 620 * u) * t)) * u
        else:
            dt = t - 0.09
            f_sub = 135 * math.exp(-dt * 9) + 36
            f_mid = 420 * math.exp(-dt * 18) + 95
            p_sub += 2 * math.pi * f_sub / SR
            p_mid += 2 * math.pi * f_mid / SR
            env_sub = math.exp(-dt * 4.5)
            env_hit = math.exp(-dt * 28)
            crack = rng.uniform(-1.0, 1.0) * math.exp(-dt * 22) * 0.48
            val = 0.85 * math.sin(p_sub) * env_sub + 0.45 * math.sin(p_mid) * env_hit + crack
        out.append(val)
    write_wav("palm.wav", out)


def gen_alert():
    # Delicate starlight chime (two crystal bells E6 -> B6)
    dur = 0.48
    n = int(SR * dur)
    out = []
    for i in range(n):
        t = i / SR
        v = 0.0
        # Note 1: 1318.5 Hz (E6)
        v += (0.55 * math.sin(2 * math.pi * 1318.5 * t) + 0.2 * math.sin(2 * math.pi * 2637 * t)) * math.exp(-t * 9)
        # Note 2: 1975.5 Hz (B6) starting at 0.11s
        if t >= 0.11:
            dt = t - 0.11
            v += (0.55 * math.sin(2 * math.pi * 1975.5 * dt) + 0.18 * math.sin(2 * math.pi * 3951 * dt)) * math.exp(-dt * 7.5)
        out.append(v * 0.65)
    write_wav("alert.wav", out)


def gen_nom():
    # Playful "chomp / nom!" sound for 猫吃鱼 easter egg
    dur = 0.26
    n = int(SR * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        # Two quick playful pops
        v = 0.0
        for start in (0.0, 0.11):
            if t >= start:
                dt = t - start
                f = 320 + 480 * math.exp(-dt * 30)
                phase += 2 * math.pi * f / SR
                v += math.sin(phase) * math.exp(-dt * 28) * 0.55
        out.append(v)
    write_wav("nom.wav", out)


def main():
    gen_nya()
    gen_hiss()
    gen_bonk()
    gen_land()
    gen_palm()
    gen_alert()
    gen_nom()
    print("All custom WAV sounds generated.")


if __name__ == "__main__":
    main()
