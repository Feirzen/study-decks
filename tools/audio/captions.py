"""Make caption files for narrated tracks (no speech recognition needed).

gen.py builds each track from known text parts with exact digital silences
between them (0.4 s lead, 0.9 s after the first part, 0.45 s after the rest,
3 s for [PAUSE]). This finds those silences in each mp3, lines them up with the
parts from the same script, then splits every part into short lines timed by
length. A track is skipped if its silences don't line up with its text (the
lesson changed after the audio was made), so captions are never off.

Run from this folder: python3 captions.py
Writes audio/<...>/<id>.cc.json next to each mp3 and the list captions.json
(in the site root, so it is fetched fresh, not from the offline audio cache).
"""
import importlib, json, os, re, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
JOBS = [  # (script module, SET env or None, deck json)
    ("scripts", None, "sets/exsc-362/midterm.json"),
    ("final", None, "sets/exsc-362/final.json"),
    ("chem", "sets/chem-481/exam-2.json", "sets/chem-481/exam-2.json"),
    ("chem", "sets/chem-481/exam-3.json", "sets/chem-481/exam-3.json"),
    ("chem", "sets/chem-481/exam-4.json", "sets/chem-481/exam-4.json"),
    ("aaprep", "sets/aa-prep/drug-basics.json", "sets/aa-prep/drug-basics.json"),
    ("aaprep", "sets/aa-prep/math.json", "sets/aa-prep/math.json"),
    ("aaprep", "sets/aa-prep/gas-physics.json", "sets/aa-prep/gas-physics.json"),
    ("aaprep", "sets/aa-prep/airway-terms.json", "sets/aa-prep/airway-terms.json"),
    ("aaprep", "sets/aa-prep/heart-lungs.json", "sets/aa-prep/heart-lungs.json"),
]

def silences(mp3):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", mp3, "-af", "silencedetect=noise=-62dB:d=0.38", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r)]
    en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r)]
    dur = float(re.search(r"Duration: (\d+):(\d+):([\d.]+)", r).groups()[2]) + 60 * int(re.search(r"Duration: (\d+):(\d+)", r).group(2)) + 3600 * int(re.search(r"Duration: (\d+)", r).group(1))
    if len(en) < len(st): en.append(dur)
    return list(zip(st, en)), dur

def lines(text, maxc=64):
    """Sentences, with long ones cut into even pieces at a comma or space."""
    out = []
    for s in re.split(r"(?<=[.!?])\s+", text.strip()):
        k = -(-len(s) // maxc)
        while k > 1:
            goal = len(s) / k
            cands = [m.end() for m in re.finditer(r"[,;:]\s|\s", s)]
            cut = min(cands, key=lambda c: abs(c - goal) - (6 if s[c - 2] in ",;:" else 0), default=0)
            if not cut: break
            out.append(s[:cut].strip()); s = s[cut:].strip(); k -= 1
        if s: out.append(s)
    return out

def align(parts, mp3):
    sil, dur = silences(mp3)
    spans, t = [], 0.0   # speech spans = the stretches between silences
    for a, b in sil:
        if a - t > 0.15: spans.append((t, a))
        t = b
    if dur - t > 0.15: spans.append((t, dur))
    speech = [p for p in parts if p != "[PAUSE]"]
    n, m = len(spans), len(speech)
    if n < m or not m: return None
    # Kokoro also breathes inside a long part, so group neighbouring spans into
    # parts (dynamic programming) so each part's length best fits its text.
    cps = sum(len(p) for p in speech) / sum(b - a for a, b in spans)
    INF = float("inf")
    best = [[INF] * (n + 1) for _ in range(m + 1)]; back = [[0] * (n + 1) for _ in range(m + 1)]
    best[0][0] = 0
    for j in range(1, m + 1):
        want = len(speech[j - 1]) / cps
        for i in range(j, n - (m - j) + 1):
            for k in range(j - 1, i):
                if best[j - 1][k] == INF: continue
                got = sum(b - a for a, b in spans[k:i])
                c = best[j - 1][k] + (got - want) ** 2 / (want + 1)
                if c < best[j][i]: best[j][i], back[j][i] = c, k
    if best[m][n] == INF: return None
    groups, i = [], n
    for j in range(m, 0, -1):
        k = back[j][i]; groups.append(spans[k:i]); i = k
    groups.reverse()
    cues = []
    for g, p in zip(groups, speech):
        talk = sum(b - a for a, b in g)
        ratio = talk / (len(p) / cps)
        if not 0.6 <= ratio <= 1.6: return None   # text and audio don't match: skip the track
        def at(x):   # seconds of talking -> clock time, hopping over the breaths
            for a, b in g:
                if x <= b - a: return a + x
                x -= b - a
            return g[-1][1]
        ls = lines(p); tot = sum(len(x) for x in ls) or 1; done = 0.0
        for x in ls:
            s0 = at(done); done += talk * len(x) / tot
            cues.append([round(s0, 2), round(at(done), 2), x])
    return cues

made, skipped = [], []
os.chdir(os.path.dirname(os.path.abspath(__file__)))
for mod, setp, deck in JOBS:
    if setp: os.environ["SET"] = os.path.join(ROOT, setp)
    sys.modules.pop(mod, None); sys.modules.pop("scripts", None) if mod != "scripts" else None
    m = importlib.import_module(mod)
    d, T = m.tracks(); T = T + getattr(m, "OVERVIEW", [])
    deckd = json.load(open(os.path.join(ROOT, deck), encoding="utf-8"))
    files = {}
    for c in deckd.get("categories", []):
        for l in c.get("lessons", []):
            if l.get("audio"): files[l["id"]] = l["audio"]
    for o in deckd.get("audio", []): files[o["id"]] = o["file"]
    for t in T:
        f = files.get(t["id"])
        if not f or not os.path.exists(os.path.join(ROOT, f)): continue
        cues = align(t["parts"], os.path.join(ROOT, f))
        if not cues: skipped.append(f); continue
        json.dump(cues, open(os.path.join(ROOT, f[:-4] + ".cc.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        made.append(f)
json.dump(sorted(set(made)), open(os.path.join(ROOT, "captions.json"), "w"), indent=0)
print("captions:", len(made), "skipped:", len(skipped)); print("\n".join("  skip " + s for s in skipped))
