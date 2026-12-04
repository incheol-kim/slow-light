# Pictures of the song for reading its shape by eye (I cannot listen): the loudness of each stem over
# the whole song with the lyric lines marked, and close-ups of the voice (spectrogram + loudness) with
# the aligned words.
#
#   .venv/Scripts/python tools/analysis/overview.py [<from>-<to> ...]
#
# Writes local-only/temp/analysis/plots/overview.png and, for each range given, voice_<from>_<to>.png.
import json
import sys
from pathlib import Path

import librosa
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
AN = ROOT / "local-only" / "temp" / "analysis"
PLOTS = AN / "plots"
PLOTS.mkdir(parents=True, exist_ok=True)


def load(model: str, stem: str):
    y, sr = sf.read(AN / "stems" / model / f"{stem}.wav", dtype="float32", always_2d=True)
    return y.mean(1), sr


def rms_db(y, sr, hop=0.02, win=0.05):
    h, w = int(sr * hop), int(sr * win)
    r = librosa.feature.rms(y=y, frame_length=w, hop_length=h, center=True)[0]
    return np.arange(len(r)) * hop, 20 * np.log10(np.maximum(r, 1e-6))


def words():
    return json.loads((AN / "align.json").read_text(encoding="utf-8"))


def overview():
    al = words()
    rows = [("htdemucs_ft", "vocals"), ("htdemucs_6s", "piano"), ("htdemucs_6s", "other"), ("htdemucs_ft", "bass"), ("htdemucs_ft", "drums")]
    fig, axes = plt.subplots(len(rows), 1, figsize=(26, 13), sharex=True)
    for ax, (model, stem) in zip(axes, rows):
        y, sr = load(model, stem)
        t, db = rms_db(y, sr, hop=0.05, win=0.2)
        ax.fill_between(t, -70, db, color="#335", lw=0)
        ax.set_ylim(-70, -5)
        ax.set_ylabel(f"{stem}\n({model[9:]})")
        ax.set_xticks(np.arange(0, 230, 5))
        ax.grid(axis="x", alpha=0.3)
    ax = axes[0]
    by_line = {}
    for w in al["words"]:
        by_line.setdefault(w["line"], []).append(w)
    for li, ws in by_line.items():
        a = ws[0]["mms"][0]
        ax.axvline(a, color="r", lw=0.6)
        ax.text(a, -8 - 9 * (li % 3), al["lines"][li][:30].encode("ascii", "replace").decode(), fontsize=7, color="r", va="top")
    axes[-1].set_xlabel("s")
    fig.tight_layout()
    fig.savefig(PLOTS / "overview.png", dpi=80)
    plt.close(fig)
    print("overview.png")


def closeup(a: float, b: float):
    al = words()
    y, sr = load("htdemucs_ft", "vocals")
    seg = y[int(a * sr) : int(b * sr)]
    hop = 256
    S = librosa.feature.melspectrogram(y=seg, sr=sr, n_fft=2048, hop_length=hop, n_mels=128, fmin=80, fmax=8000)
    D = librosa.power_to_db(S, ref=np.max(S) if S.size else 1.0)
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(26, 9), sharex=True, gridspec_kw={"height_ratios": [3, 1]})
    ax1.imshow(D, origin="lower", aspect="auto", extent=[a, b, 0, 128], cmap="magma", vmin=-70, vmax=0)
    t, db = rms_db(seg, sr, hop=0.01, win=0.03)
    ax2.plot(t + a, db, color="k", lw=0.8)
    ax2.set_ylim(-70, -5)
    ax2.grid(alpha=0.3)
    ax2.set_xticks(np.arange(np.floor(a), np.ceil(b) + 0.01, 0.5))
    ax2.tick_params(axis="x", labelsize=7)
    for w in al["words"]:
        s, e, _ = w["mms"]
        if e < a or s > b:
            continue
        word = w["word"].encode("ascii", "replace").decode()
        for ax in (ax1, ax2):
            ax.axvline(s, color="cyan" if ax is ax1 else "b", lw=0.8)
        ax1.text(s, 122, word, color="w", fontsize=9, va="top")
        for c, cs, ce, sc in w["chars"]:
            ax1.text(cs, 104, c, color="#9f9", fontsize=7, va="top")
            ax1.axvline(cs, color="#9f9", lw=0.3, ymin=0.74, ymax=0.82)
        h = w.get("heard")
        if h:
            ax2.axvline(h[0], color="orange", lw=0.8, ls="--")
        ax2.axvline(w["w2v"][0], color="g", lw=0.6, ls=":")
    fig.tight_layout()
    name = f"voice_{a:06.2f}_{b:06.2f}.png"
    fig.savefig(PLOTS / name, dpi=80)
    plt.close(fig)
    print(name)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        for r in sys.argv[1:]:
            lo, hi = r.split("-")
            closeup(float(lo), float(hi))
    else:
        overview()
