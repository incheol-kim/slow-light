# What is actually sung, and when: Whisper (large-v3, through stable-ts) listens to the separated voice
# with no lyrics given, so that repeats, dropped lines or changed words in the recording show up before
# the written lyrics are aligned to it (align.py).
#
#   .venv/Scripts/python tools/analysis/transcribe.py
#
# Reads local-only/temp/analysis/stems/htdemucs_ft/vocals.wav; writes
# local-only/temp/analysis/transcript.json and prints the words with their times.
import json
import warnings
from pathlib import Path

import stable_whisper

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[2]
AN = ROOT / "local-only" / "temp" / "analysis"
VOCALS = AN / "stems" / "htdemucs_ft" / "vocals.wav"

model = stable_whisper.load_model("large-v3", device="cuda")
result = model.transcribe(str(VOCALS), language="en", regroup=False, vad=False, condition_on_previous_text=False, verbose=None)
words = []
for seg in result.segments:
    print(f"[{seg.start:7.2f} - {seg.end:7.2f}] {seg.text.strip()}")
    for w in seg.words:
        words.append({"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3), "p": round(float(w.probability), 3)})
(AN / "transcript.json").write_text(json.dumps(words, indent=1), encoding="utf-8")
print()
for w in words:
    print(f"{w['start']:7.2f} {w['end']:7.2f} {w['p']:.2f} {w['word']}")
