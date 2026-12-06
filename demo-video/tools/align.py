# align.py <narration.json> <clips dir (.wav)> <out.json>: word timings for each clip, from ElevenLabs forced alignment,
# so the recording can act on the word that describes each action. Key from the repo's .env.local, never printed.
import json, os, subprocess, sys
REPO = "/Users/mayaawwad/Desktop/Projects/WFA-Assurance-Website"
ENV = dict(os.environ)
for line in open(os.path.join(REPO, ".env.local"), encoding="utf-8"):
    k, _, v = line.strip().partition("=")
    if k == "ELEVENLABS_API_KEY": ENV[k] = v.strip().strip('"').strip("'")
spec = json.load(open(sys.argv[1], encoding="utf-8")); clips = os.path.abspath(sys.argv[2]); out = {}
for s in spec["scenes"]:
    r = subprocess.run(["npx", "-y", "@elevenlabs/cli@1.10.0", "forced-alignment", "create", "--file", os.path.join(clips, s["id"] + ".wav"),
                        "--text", s["text"], "--format", "json"], capture_output=True, text=True, cwd=REPO, env=ENV)
    try:
        d = json.loads(r.stdout)
        out[s["id"]] = [{"w": w["text"], "start": w["start"], "end": w["end"]} for w in d["words"] if w["text"].strip()]
        print(f'{s["id"]:22} {len(out[s["id"]]):3} words, last ends {out[s["id"]][-1]["end"]:.2f}s')
    except Exception:
        print(s["id"], "FAILED", (r.stdout or r.stderr)[:200])
json.dump(out, open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
