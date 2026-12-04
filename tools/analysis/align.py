# The written lyrics laid onto the recording: for every word, when it is sung. Two independent readings
# of the separated voice, printed side by side so that a word they disagree on can be looked at by hand:
#   1. MMS forced alignment (torchaudio MMS_FA, a wav2vec2 CTC model): the letters' places on a 20 ms grid.
#   2. The same forced alignment over another model's letters (wav2vec2 large LV-60k 960 h).
# Beside them, where the word is the same, the time Whisper heard it at with no lyrics given (transcribe.py).
#
#   .venv/Scripts/python tools/analysis/align.py
#
# Reads resources/Slow Light - lyrics.txt and local-only/temp/analysis/stems/htdemucs_ft/vocals.wav;
# writes local-only/temp/analysis/align.json: { words: [{ line, word, mms: [start, end, score],
# chars: [[char, start, end, score], ...], w2v: [start, end], heard: [start, end] }] }.
import json
import re
import warnings
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio
import torchaudio.functional as AF

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[2]
AN = ROOT / "local-only" / "temp" / "analysis"
VOCALS = AN / "stems" / "htdemucs_ft" / "vocals.wav"
LYRICS = ROOT / "resources" / "Slow Light - lyrics.txt"


def lyric_lines() -> list[str]:
    lines = []
    for raw in LYRICS.read_text(encoding="utf-8").splitlines():
        s = raw.strip()
        if s and not s.startswith("["):
            lines.append(s)
    return lines


def norm(word: str) -> str:
    return re.sub(r"[^a-z']", "", word.lower())


def mms_align(wave16: torch.Tensor, words: list[str]):
    bundle = torchaudio.pipelines.MMS_FA
    device = "cuda"
    model = bundle.get_model(with_star=False).to(device).eval()
    tokenizer = bundle.get_tokenizer()
    aligner = bundle.get_aligner()
    sr = bundle.sample_rate
    # emissions in 20 s pieces with 4 s of context on each side (the whole song at once does not fit)
    piece, ctx = 20 * sr, 4 * sr
    hop = 320  # samples per frame
    ems = []
    n = wave16.shape[-1]
    with torch.inference_mode():
        for a in range(0, n, piece):
            lo, hi = max(0, a - ctx), min(n, a + piece + ctx)
            em, _ = model(wave16[None, lo:hi].to(device))
            em = em[0].cpu()
            f0 = (a - lo) // hop
            f1 = f0 + (min(n, a + piece) - a) // hop
            ems.append(em[f0:f1])
    emission = torch.cat(ems)
    spans = aligner(emission, tokenizer(words))
    sec = hop / sr
    out = []
    for word, sp in zip(words, spans):
        chars = [[c, round(s.start * sec, 3), round(s.end * sec, 3), round(float(s.score), 3)] for c, s in zip(word, sp)]
        score = float(np.mean([s.score for s in sp]))
        out.append({"start": chars[0][1], "end": chars[-1][2], "score": round(score, 3), "chars": chars})
    return out


def w2v_align(wave16: torch.Tensor, words: list[str]):
    """A second reading with another model: wav2vec2 large (LV-60k, 960 h) and the same forced alignment."""
    bundle = torchaudio.pipelines.WAV2VEC2_ASR_LARGE_LV60K_960H
    device = "cuda"
    model = bundle.get_model().to(device).eval()
    labels = bundle.get_labels()  # ('-', '|', 'E', 'T', ...): blank, the word boundary, the letters
    index = {c: i for i, c in enumerate(labels)}
    hop = 320
    piece, ctx = 20 * 16000, 4 * 16000
    ems = []
    n = wave16.shape[-1]
    with torch.inference_mode():
        for a in range(0, n, piece):
            lo, hi = max(0, a - ctx), min(n, a + piece + ctx)
            em, _ = model(wave16[None, lo:hi].to(device))
            em = torch.log_softmax(em[0], dim=-1).cpu()
            f0 = (a - lo) // hop
            f1 = f0 + (min(n, a + piece) - a) // hop
            ems.append(em[f0:f1])
    emission = torch.cat(ems)
    tokens, owner = [], []
    for wi, w in enumerate(words):
        if wi:
            tokens.append(index["|"])
            owner.append(-1)
        for c in w.upper():
            tokens.append(index[c])
            owner.append(wi)
    aligned, scores = AF.forced_align(emission[None], torch.tensor([tokens]), blank=0)
    aligned, scores = aligned[0], scores[0].exp()
    spans = AF.merge_tokens(aligned, scores)
    sec = hop / 16000
    out = [None] * len(words)
    for sp, wi in zip(spans, owner):
        if wi < 0:
            continue
        s, e = round(sp.start * sec, 3), round(sp.end * sec, 3)
        if out[wi] is None:
            out[wi] = [s, e]
        else:
            out[wi][1] = e
    return out


def heard_words():
    """The free transcription (transcribe.py), matched to the lyrics' words in order where the words agree."""
    f = AN / "transcript.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else []


def main():
    lines = lyric_lines()
    entries = []
    for li, line in enumerate(lines):
        for w in line.split():
            if norm(w):
                entries.append({"line": li, "word": w, "norm": norm(w)})
    audio, sr = sf.read(VOCALS, dtype="float32", always_2d=True)
    mono = torch.from_numpy(audio.mean(1))
    wave16 = AF.resample(mono, sr, 16000)
    names = [e["norm"] for e in entries]
    mms = mms_align(wave16, names)
    w2v = w2v_align(wave16, names)
    heard = heard_words()
    hi = 0
    for i, (e, m) in enumerate(zip(entries, mms)):
        e["mms"] = [m["start"], m["end"], m["score"]]
        e["chars"] = m["chars"]
        e["w2v"] = w2v[i]
        # the free transcription's word, if the same word turns up within the next few heard words
        for k in range(hi, min(hi + 6, len(heard))):
            if norm(heard[k]["word"]) == e["norm"]:
                e["heard"] = [heard[k]["start"], heard[k]["end"]]
                hi = k + 1
                break
    (AN / "align.json").write_text(json.dumps({"lines": lines, "words": entries}, indent=1), encoding="utf-8")
    last = -1
    for e in entries:
        if e["line"] != last:
            last = e["line"]
            print()
            print(f"-- {lines[last]}".encode("ascii", "replace").decode())
        v = e["w2v"]
        h = e.get("heard")
        d = e["mms"][0] - v[0]
        flag = "  <<<" if abs(d) > 0.15 else ""
        hs = f"heard {h[0]:7.2f}-{h[1]:7.2f}" if h else "heard    -      -   "
        word = e["word"].encode("ascii", "replace").decode()
        print(f"{word:<12} mms {e['mms'][0]:7.2f}-{e['mms'][1]:7.2f} ({e['mms'][2]:.2f})   w2v {v[0]:7.2f}-{v[1]:7.2f}   {hs}   d={d:+.2f}{flag}")


if __name__ == "__main__":
    main()
