# analyse.py <narration.json> <dir> [--json out.json]: per clip, voice pitch (median F0), pace (letters per second of
# speech) and brightness (energy 4-9 kHz against 0.3-3 kHz, dB), plus its dullest 1.5 s stretch. Flags any clip that
# stands out from the median, so an odd-sounding, rushed or muffled take can be retaken.
import json, os, re, subprocess, sys, statistics
import numpy as np
R = 22050
def load(p):
    caf = "/tmp/_an.caf"
    subprocess.run(["afconvert", "-f", "caff", "-d", f"LEI16@{R}", "-c", "1", p, caf], check=True)
    b = open(caf, "rb").read(); i = b.find(b"data"); size = int.from_bytes(b[i + 4:i + 12], "big")
    return np.frombuffer(b[i + 16:i + 12 + size][: (size - 4) // 2 * 2], dtype="<i2").astype(np.float32) / 32768
def measure(path, text):
    x = load(path); n = 1024; hop = 512
    fr = np.stack([x[j:j + n] for j in range(0, len(x) - n, hop)])
    e = np.sqrt((fr ** 2).mean(1)); sp = e > 10 ** (-38 / 20)
    S = np.abs(np.fft.rfft(fr[sp] * np.hanning(n), axis=1)) ** 2; f = np.fft.rfftfreq(n, 1 / R)
    hi = S[:, (f >= 4000) & (f < 9000)].sum(1); lo = S[:, (f >= 300) & (f < 3000)].sum(1) + 1e-12
    bright = 10 * np.log10(hi.sum() / lo.sum())
    win = max(1, int(1.5 * R / hop))
    loc = [10 * np.log10(hi[j:j + win].sum() / lo[j:j + win].sum()) for j in range(0, max(1, len(hi) - win + 1), 4)]
    w = np.hanning(n); pitches = []
    for fr1 in fr[sp][::2]:
        g = (fr1 - fr1.mean()) * w
        ac = np.fft.irfft(np.abs(np.fft.rfft(g, 2 * n)) ** 2)[:n]
        a, b = int(R / 300), int(R / 70); k = a + int(np.argmax(ac[a:b]))
        if ac[0] > 0 and ac[k] / ac[0] > 0.45: pitches.append(R / k)
    idx = np.where(sp)[0]; dur = (idx[-1] - idx[0] + 2) * hop / R
    letters = len(re.sub(r"[ً-ْٰ\s\W]", "", text))
    return {"pitch": statistics.median(pitches) if pitches else 0, "pace": letters / dur, "bright": float(bright), "dull": float(min(loc))}
if __name__ == "__main__":
    spec = json.load(open(sys.argv[1], encoding="utf-8")); d = sys.argv[2]
    res = {s["id"]: measure(os.path.join(d, s["id"] + ".mp3"), s["text"]) for s in spec["scenes"]}
    M = {k: statistics.median(r[k] for r in res.values()) for k in ("pitch", "pace", "bright", "dull")}
    for i, r in res.items():
        fl = []
        if abs(r["pitch"] - M["pitch"]) > M["pitch"] * 0.06: fl.append("pitch")
        if abs(r["pace"] - M["pace"]) > M["pace"] * 0.10: fl.append("pace")
        if r["bright"] < M["bright"] - 2.5 or r["dull"] < M["dull"] - 4: fl.append("muffled")
        print(f"{i:22} pitch {r['pitch']:6.1f}  pace {r['pace']:4.1f}  bright {r['bright']:6.1f} dB  dullest {r['dull']:6.1f} dB  {' '.join(fl)}")
    print("median", {k: round(v, 1) for k, v in M.items()})
    if "--json" in sys.argv: json.dump({"median": M, "clips": res}, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
