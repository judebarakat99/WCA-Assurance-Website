# level.py <narration.json> <indir> <outdir>: each clip → WAV with its silences trimmed, the same speech loudness
# (-20 dBFS) and gentle levelling within it. Prints each line's speaking rate so a slow or fast take stands out.
import array, json, math, os, re, statistics, subprocess, sys, wave
spec, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
R = 44100; TARGET = 10 ** (-20 / 20) * 32767
def load(mp3):
    caf = os.path.join(out, "_tmp.caf")
    subprocess.run(["afconvert", "-f", "caff", "-d", "LEI16@44100", "-c", "1", mp3, caf], check=True)
    b = open(caf, "rb").read(); i = b.find(b"data"); size = int.from_bytes(b[i + 4:i + 12], "big")
    a = array.array("h"); a.frombytes(b[i + 16:i + 12 + size][: (size - 4) // 2 * 2]); os.remove(caf); return a
def rms(a, s, e): n = max(1, e - s); return math.sqrt(sum(x * x for x in a[s:e]) / n)
rows = []
for s in json.load(open(spec, encoding="utf-8"))["scenes"]:
    a = load(os.path.join(src, s["id"] + ".mp3"))
    W = R // 50; fr = [rms(a, i, i + W) for i in range(0, len(a), W)]
    speech = [i for i, v in enumerate(fr) if v > 10 ** (-45 / 20) * 32767]
    s0 = max(0, speech[0] - 3) * W; e0 = min(len(a), (speech[-1] + 4) * W)
    a = a[s0:e0]; fr = fr[s0 // W: e0 // W + 1]
    act = [v for v in fr if v > 10 ** (-40 / 20) * 32767]
    level = math.sqrt(sum(v * v for v in act) / len(act)); base = TARGET / level
    L = int(R * 0.4); gains = []
    for i in range(0, len(a), L):
        w = rms(a, i, i + L) * base
        gains.append(1.0 if w < TARGET * 0.15 else min(1.35, max(0.8, (TARGET / w) ** 0.45)))
    o = array.array("h", bytes(2 * len(a)))
    for j, x in enumerate(a):
        k = j / L - 0.5; i0 = max(0, min(len(gains) - 1, int(math.floor(k)))); i1 = min(len(gains) - 1, i0 + 1)
        f = min(1, max(0, k - i0)); v = x * base * (gains[i0] * (1 - f) + gains[i1] * f)
        if abs(v) > 30000: v = math.copysign(30000 + (abs(v) - 30000) * 0.15, v)
        o[j] = int(max(-32767, min(32767, v)))
    with wave.open(os.path.join(out, s["id"] + ".wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes(o.tobytes())
    letters = len(re.sub(r"[ً-ْٰ\s\W]", "", s["text"]))
    rows.append((s["id"], len(a) / R, 20 * math.log10(level / 32767), letters / (len(a) / R)))
med = statistics.median(r[3] for r in rows)
for n, d, lv, rate in rows:
    flag = "  <-- slow" if rate < med * 0.88 else "  <-- fast" if rate > med * 1.12 else ""
    print(f"{n:22} {d:6.2f}s  was {lv:6.1f} dBFS  rate {rate:5.1f} letters/s{flag}")
print(f"median rate {med:.1f} letters/s")
