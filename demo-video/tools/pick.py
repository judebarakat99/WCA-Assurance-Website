# pick.py <narration.json> <takes dir with t1, t2, ...> <out dir>: for each line, keep the take closest to the group on
# pitch and pace, and not duller than the group (brightness and its dullest stretch). Copies the chosen MP3s to out dir.
import json, os, shutil, statistics, sys
sys.path.insert(0, os.path.dirname(__file__))
from analyse import measure
spec = json.load(open(sys.argv[1], encoding="utf-8")); base = sys.argv[2]; out = sys.argv[3]
os.makedirs(out, exist_ok=True)
takes = sorted(t for t in os.listdir(base) if os.path.isdir(os.path.join(base, t)) and t.startswith("t"))
res = {s["id"]: {t: measure(os.path.join(base, t, s["id"] + ".mp3"), s["text"]) for t in takes} for s in spec["scenes"]}
allm = [m for r in res.values() for m in r.values()]
M = {k: statistics.median(m[k] for m in allm) for k in ("pitch", "pace", "bright", "dull")}
def score(m):
    return (4 * abs(m["pitch"] - M["pitch"]) / M["pitch"] + 3 * abs(m["pace"] - M["pace"]) / M["pace"]
            + 0.15 * max(0, M["bright"] - m["bright"]) + 0.05 * abs(m["bright"] - M["bright"]) + 0.08 * max(0, M["dull"] - m["dull"]))
for i, r in res.items():
    best = min(r, key=lambda t: score(r[t]))
    shutil.copy(os.path.join(base, best, i + ".mp3"), os.path.join(out, i + ".mp3"))
    print(f"{i:22} → {best}  " + "  ".join(f"{t}:{score(r[t]):.2f}" for t in takes))
print("group median", {k: round(v, 1) for k, v in M.items()})
