# Splits the song into stems with Demucs, for the analysis only (the stems are never published and
# never heard in the piece): the voice for the lyrics' timing, drums / bass / piano / the rest for the
# moments the picture answers.
#
#   .venv/Scripts/python tools/analysis/separate.py
#
# Reads resources/Slow Light.wav; writes local-only/temp/analysis/stems/<model>/<stem>.wav (44.1 kHz).
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as AF
from demucs.apply import apply_model
from demucs.pretrained import get_model

ROOT = Path(__file__).resolve().parents[2]
WAV = ROOT / "resources" / "Slow Light.wav"
OUT = ROOT / "local-only" / "temp" / "analysis" / "stems"


def separate(name: str, shifts: int = 2) -> None:
    out = OUT / name
    out.mkdir(parents=True, exist_ok=True)
    model = get_model(name)
    model.eval()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    audio, sr = sf.read(WAV, dtype="float32", always_2d=True)  # (T, C)
    wav = torch.from_numpy(audio.T.copy())  # (C, T)
    if sr != model.samplerate:
        wav = AF.resample(wav, sr, model.samplerate)
    ref = wav.mean(0)
    mean, std = ref.mean(), ref.std()
    wav = (wav - mean) / std
    with torch.no_grad():
        sources = apply_model(model, wav[None], device=device, shifts=shifts, split=True, overlap=0.25, progress=True)[0]
    sources = sources * std + mean
    for stem, src in zip(model.sources, sources):
        data = src.cpu().numpy().T
        sf.write(out / f"{stem}.wav", data, model.samplerate, subtype="PCM_16")
        print(f"{name}/{stem}.wav  peak {np.abs(data).max():.3f}  rms {np.sqrt((data ** 2).mean()):.4f}")


if __name__ == "__main__":
    for model_name in sys.argv[1:] or ["htdemucs_ft", "htdemucs_6s"]:
        separate(model_name)
