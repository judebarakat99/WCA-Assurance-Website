# place.py <marks.json> <clips dir> <video seconds> <out.wav>: one narration track with each clip at its cue's video time
import json, sys, wave, numpy as np, os
m = json.load(open(sys.argv[1])); clips = sys.argv[2]; total = float(sys.argv[3])
cut = lambda t: sum(max(0, min(b, t) - a) for a, b in m["cuts"])
rate = None; parts = []
for c in m["cues"]:
    w = wave.open(os.path.join(clips, c["id"] + ".wav")); rate = rate or w.getframerate(); assert w.getsampwidth() == 2
    x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()).mean(1)
    at = c["t"] - m["t0"] - cut(c["t"]); parts.append((at, x, c["id"]))
out = np.zeros(int(total * rate) + 1)
prev = 0
for at, x, i in parts:
    s = int(at * rate); out[s:s + len(x)] += x[: len(out) - s]
    print(f"{i:22} {at:7.2f}–{at + len(x) / rate:7.2f}  gap {at - prev:5.2f}"); prev = at + len(x) / rate
o = wave.open(sys.argv[4], "w"); o.setnchannels(1); o.setsampwidth(2); o.setframerate(rate)
o.writeframes(np.clip(out, -32768, 32767).astype(np.int16).tobytes())
