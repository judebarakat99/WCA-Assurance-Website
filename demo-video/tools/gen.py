# gen.py <narration.json> <outdir> [id ...]: each line as MP3 with the ElevenLabs CLI (key from the repo's .env.local).
# Every line uses the same voice, model, speed and settings; neighbouring lines are passed for continuous delivery.
import json, os, subprocess, sys
spec = json.load(open(sys.argv[1], encoding="utf-8")); out = sys.argv[2]; only = set(sys.argv[3:])
SPEED = "1.1"
# v3 takes 0.0 (creative), 0.5 (natural) or 1.0 (robust): robust keeps the voice the same from take to take.
STABILITY = "1.0" if spec["model"] == "eleven_v3" else "0.6"
REPO = "/Users/mayaawwad/Desktop/Projects/WFA-Assurance-Website"
# The ElevenLabs key comes from the repo's .env.local (git-ignored) and goes to the CLI as ELEVENLABS_API_KEY; it is never printed.
ENV = dict(os.environ)
for line in open(os.path.join(REPO, ".env.local"), encoding="utf-8"):
    k, _, v = line.strip().partition("=")
    if k == "ELEVENLABS_API_KEY": ENV[k] = v.strip().strip('"').strip("'")
if "ELEVENLABS_API_KEY" not in ENV: sys.exit("No ELEVENLABS_API_KEY in .env.local")
sc = spec["scenes"]
for i, s in enumerate(sc):
    if only and s["id"] not in only: continue
    cmd = ["npx", "-y", "@elevenlabs/cli@1.10.0", "text-to-speech", "convert", "--voice-id", spec["voice"], "--model-id", spec["model"],
           "--text", s["text"], "--output-format", "mp3_44100_128", "--voice-settings.stability", STABILITY,
           "--voice-settings.similarity-boost", "0.75", "--voice-settings.style", "0", "--voice-settings.speed", str(s.get("speed", SPEED)), "--format", "raw"]
    # Neighbouring lines help v2 keep its delivery continuous; v3 does not take them.
    if spec["model"] != "eleven_v3":
        if i > 0: cmd += ["--previous-text", sc[i - 1]["text"]]
        if i + 1 < len(sc): cmd += ["--next-text", sc[i + 1]["text"]]
    path = os.path.join(out, s["id"] + ".mp3")
    with open(path, "wb") as f: r = subprocess.run(cmd, stdout=f, stderr=subprocess.PIPE, cwd=REPO, env=ENV)
    head = open(path, "rb").read(200)
    ok = r.returncode == 0 and not head.startswith(b"{")
    dur = next((l.split()[2] for l in subprocess.run(["afinfo", path], capture_output=True, text=True).stdout.splitlines() if "estimated duration" in l), "?")
    print(f'{s["id"]:22} {dur:>10}s  {"" if ok else "ERROR " + head.decode(errors="ignore")[:160]}')
