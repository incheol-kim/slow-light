# The lyrics with their times, for the page: src/data/lyrics.js.
#
#   .venv/Scripts/python tools/analysis/make_lyrics.py
#
# Reads local-only/temp/analysis/align.json (align.py: the forced alignment of the written lyrics to the
# separated voice) and the voice's loudness. For every word: when it starts, when each of its letters
# starts, and when its sound ends. The starts are the alignment's (two models agreed within 0.06 s on
# all but three words, which are corrected below from the voice's spectrogram); a word's end is the
# next word's start when that follows at once, else the moment the voice has died away (a held note
# lasts as long as it sounds).
import json
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
AN = ROOT / "local-only" / "temp" / "analysis"
OUT = ROOT / "src" / "data" / "lyrics.js"

# Corrections read from the voice's spectrogram (overview.py close-ups): word index -> new start.
#   "Oh,": the note begins where the pitch leaps from the held "gone" (86.25), not at the model's 86.32/87.10
#   "the" (light goes traveling on): the voice re-enters at 93.06; MMS spread the word over the rest before it
START_FIX = {"Oh,": 86.25, "the@light": 93.06}
# word -> its sound's end, where another instrument takes over in the separated voice before it has died away:
#   "go.": the held note is the voice to 65.25; from there the saxophone's fill is in the stem
END_FIX = {"go.": 65.25}

HOP = 0.01


def voice_db():
    y, sr = sf.read(AN / "stems" / "htdemucs_ft" / "vocals.wav", dtype="float32", always_2d=True)
    y = y.mean(1)
    r = librosa.feature.rms(y=y, frame_length=int(sr * 0.03), hop_length=int(sr * HOP), center=True)[0]
    return 20 * np.log10(np.maximum(r, 1e-6))


def sound_end(db, start, limit):
    """When the voice that began at start has died away: 30 dB under the word's loudest moment (or
    under -50 dB) for 0.1 s; never past limit."""
    a = int(start / HOP)
    b = min(int(limit / HOP), len(db) - 1)
    if b <= a + 2:
        return limit
    peak = db[a : min(b, a + int(1.5 / HOP))].max()
    floor = max(peak - 30.0, -50.0)
    run = 0
    for k in range(a + int(0.08 / HOP), b):
        run = run + 1 if db[k] < floor else 0
        if run >= int(0.1 / HOP):
            return round((k - run + 1) * HOP, 3)
    return limit


def main():
    al = json.loads((AN / "align.json").read_text(encoding="utf-8"))
    db = voice_db()
    words = al["words"]
    dur = len(db) * HOP
    out_lines = [{"text": text, "words": []} for text in al["lines"]]
    for i, w in enumerate(words):
        nxt = words[i + 1] if i + 1 < len(words) else None
        start = w["mms"][0]
        chars = [c[1] for c in w["chars"]]
        key = w["word"]
        if key == "the" and nxt and nxt["word"] == "light" and abs(start - 91.4) < 0.5:
            key = "the@light"
        if key in START_FIX:
            fixed = START_FIX[key]
            # the letters keep their spacing where they still fit, else spread evenly to the old end
            end_c = w["mms"][1] if key != "the@light" else 93.20
            chars = [round(fixed + (end_c - fixed) * k / len(chars), 3) for k in range(len(chars))]
            start = fixed
        chars[0] = start
        next_start = nxt["mms"][0] if nxt else dur
        if nxt and nxt["word"] == "the" and abs(next_start - 91.4) < 0.5:
            next_start = START_FIX["the@light"]
        if nxt and nxt["word"] == "Oh,":
            next_start = START_FIX["Oh,"]
        end = END_FIX.get(key) or sound_end(db, start, next_start)
        # a letter the model put after the sound has ended (in another instrument's bleed) is held at the end
        chars = [min(c, round(end - 0.02, 3)) for c in chars]
        out_lines[w["line"]]["words"].append({"w": w["word"], "t0": round(start, 3), "t1": round(end, 3), "c": [round(c, 3) for c in chars]})

    lines_js = []
    for ln in out_lines:
        ws = ",\n".join(f"      {{ w: {json.dumps(x['w'], ensure_ascii=False)}, t0: {x['t0']}, t1: {x['t1']}, c: {json.dumps(x['c'])} }}" for x in ln["words"])
        lines_js.append(f"  {{\n    text: {json.dumps(ln['text'], ensure_ascii=False)},\n    words: [\n{ws},\n    ],\n  }}")
    body = ",\n".join(lines_js)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "// The lyrics of Slow Light with the times at which they are sung, in seconds of the audio. Made by\n"
        "// tools/analysis/make_lyrics.py from the forced alignment of the written lyrics to the recording's\n"
        "// voice; not edited by hand (a correction goes into that tool). For every word: w, the word as\n"
        "// written; t0, when it starts; t1, when its sound ends (a held note lasts); c, when each of its\n"
        "// letters starts (the letters a-z and the apostrophe only, in order).\n"
        f"export const LYRICS = [\n{body},\n];\n",
        encoding="utf-8",
        newline="\n",
    )
    for ln in out_lines:
        a, b = ln["words"][0]["t0"], ln["words"][-1]["t1"]
        print(f"{a:7.2f} - {b:7.2f}  {ln['text']}".encode("ascii", "replace").decode())
        print("        " + "  ".join(f"{x['w']}:{x['t1'] - x['t0']:.2f}" for x in ln["words"]).encode("ascii", "replace").decode())


if __name__ == "__main__":
    main()
