# What the picture takes from the sound, for the page: src/data/music.js.
#
#   .venv/Scripts/python tools/analysis/make_music.py
#
# Reads the separated stems (separate.py) and the mix (resources/Slow Light.wav). Writes loudness curves
# on a 20 ms grid (the voice, the saxophone, the whole band) and lists of moments: when a note of the
# saxophone, the piano, the bass or the drums begins, and how strongly. No pitch: the picture answers
# when a note begins, never how high it is. Nothing here can be turned back into the music.
import base64
import json
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
AN = ROOT / "local-only" / "temp" / "analysis"
OUT = ROOT / "src" / "data" / "music.js"
HOP = 0.02
SR = 22050
HOP_N = int(SR * HOP)  # 441


def stem(model, name):
    y, sr = sf.read(AN / "stems" / model / f"{name}.wav", dtype="float32", always_2d=True)
    return librosa.resample(y.mean(1), orig_sr=sr, target_sr=SR)


def level(y, win=0.06):
    """Loudness on the grid, 0 .. 1 over -60 .. 0 dB (relative to the stem's own loudest moment)."""
    r = librosa.feature.rms(y=y, frame_length=int(SR * win), hop_length=HOP_N, center=True)[0]
    db = 20 * np.log10(np.maximum(r, 1e-7))
    db -= db.max()
    return np.clip((db + 60) / 60, 0, 1)


def b64(a01):
    return base64.b64encode(np.round(np.clip(a01, 0, 1) * 255).astype(np.uint8).tobytes()).decode()


def onsets(y, delta, wait=0.06):
    """The attacks of a struck or plucked instrument -> times, strengths 0 .. 1"""
    env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=256)
    fr = librosa.onset.onset_detect(onset_envelope=env, sr=SR, hop_length=256, backtrack=False, delta=delta, wait=int(wait * SR / 256))
    t = librosa.frames_to_time(fr, sr=SR, hop_length=256)
    return t, env[fr] / max(env.max(), 1e-9)


def note_starts(y, gate_db=-38.0):
    """When the notes of a blown line begin: the peaks of its spectral change (a tongued note, a new
    pitch in a slur), kept only where the line is actually sounding, each moved back to where the change
    starts. -> times, strengths 0 .. 1"""
    hop = 256
    env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=hop, aggregate=np.median, fmax=6000)
    wait = int(0.11 * SR / hop)
    pk = librosa.onset.onset_detect(onset_envelope=env, sr=SR, hop_length=hop, backtrack=False, delta=0.09, wait=wait)
    fr = librosa.onset.onset_backtrack(pk, env)
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=hop, center=True)[0]
    db = 20 * np.log10(np.maximum(rms, 1e-7))
    db -= db.max()
    times, strengths = [], []
    for f, p in zip(fr, pk):
        after = db[p : p + int(0.12 * SR / hop)].max() if p < len(db) else -99
        if after < gate_db:
            continue
        # never more than 60 ms before the peak of the change: a slow swell is not an early start
        f = max(f, p - int(0.06 * SR / hop))
        times.append(f * hop / SR)
        strengths.append(env[p])
    s = np.array(strengths)
    return np.array(times), s / max(s.max(), 1e-9)


def main():
    mix, sr0 = sf.read(ROOT / "resources" / "Slow Light.wav", dtype="float32", always_2d=True)
    mix = librosa.resample(mix.mean(1), orig_sr=sr0, target_sr=SR)
    dur = len(mix) / SR
    voice = stem("htdemucs_ft", "vocals")
    sax = stem("htdemucs_6s", "other")
    piano = stem("htdemucs_6s", "piano")
    bass = stem("htdemucs_ft", "bass")
    drums = stem("htdemucs_ft", "drums")

    n = int(np.ceil(dur / HOP)) + 1
    fit = lambda a: np.pad(a, (0, max(0, n - len(a))))[:n]

    voice_l = fit(level(voice))
    sax_l = fit(level(sax))
    loud = fit(level(mix, win=0.4))

    st, ss = note_starts(sax)
    pt, ps = onsets(piano, delta=0.12)
    keep = ps > 0.06
    pt, ps = pt[keep], ps[keep]
    bt, bs = onsets(bass, delta=0.16, wait=0.12)
    keep = bs > 0.08
    bt, bs = bt[keep], bs[keep]
    dt, ds = onsets(drums, delta=0.10, wait=0.05)
    keep = ds > 0.03
    dt, ds = dt[keep], ds[keep]
    cen = librosa.feature.spectral_centroid(y=drums, sr=SR, hop_length=256)[0]
    dh = [float(np.clip((np.log2(max(cen[min(int(x * SR / 256) + 1, len(cen) - 1)], 50.0)) - 7.0) / 6.0, 0, 1)) for x in dt]

    rows = lambda t, s: "[" + ", ".join(f"[{a:.3f}, {b:.2f}]" for a, b in zip(t, s)) + "]"
    rows3 = lambda t, s, h: "[" + ", ".join(f"[{a:.3f}, {b:.2f}, {c:.2f}]" for a, b, c in zip(t, s, h)) + "]"
    lines = [
        "// What the picture takes from the sound of Slow Light. Made by tools/analysis/make_music.py from the",
        "// recording (its stems separated with Demucs); not edited by hand.",
        "//   HOP        the curves' grid, seconds",
        "//   voice, sax, loud: loudness curves as base64 bytes, 0 .. 255 over the bottom 60 dB of each",
        "//   saxNotes, piano, bass: the moments at which a note begins [time, strength 0 .. 1]",
        "//   drums: the strokes' moments [time, strength 0 .. 1, brightness 0 .. 1]",
        f"export const HOP = {HOP};",
        f"export const N = {n};",
        f"export const voice = '{b64(voice_l)}';",
        f"export const sax = '{b64(sax_l)}';",
        f"export const loud = '{b64(loud)}';",
        f"export const saxNotes = {rows(st, ss)};",
        f"export const piano = {rows(pt, ps)};",
        f"export const bass = {rows(bt, bs)};",
        f"export const drums = {rows3(dt, ds, dh)};",
    ]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(chr(10).join(lines) + chr(10), encoding="utf-8", newline=chr(10))
    print(f"dur {dur:.2f} s, grid {n}; saxophone {len(st)} notes, piano {len(pt)}, bass {len(bt)}, drums {len(dt)}")
    json.dump({"sax_notes": [[float(a), float(b)] for a, b in zip(st, ss)], "sax_l": sax_l.tolist()}, open(AN / "curves.json", "w"))


if __name__ == "__main__":
    main()
