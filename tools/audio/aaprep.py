"""Narration for the AA School Prep decks (first: Heart and lungs). Run: SCRIPTS=aaprep OUT=.../audio/aa-prep/heart-lungs python3 gen.py"""
import json, os, re
SET = os.environ.get("SET", "/home/claude/study-decks/sets/aa-prep/heart-lungs.json")
SAY = [("A 400 mL breath", "A 400 milliliter breath"), ("mL per cmH₂O", "milliliters per centimeter of water"), ("cmH₂O", "centimeters of water"), ("PaCO₂", "P A C O 2"), ("PaO₂", "P A O 2"), ("HCO₃", "bicarb"), ("CO₂", "C O 2"), ("2,3-BPG", "two three B P G"),
       ("V/Q", "V Q"), ("**pH**", "P H"), ("pH", "P H"), ("SVR", "S V R"), ("CVP", "C V P"), ("FRC", "F R C"), ("PEEP", "peep"), ("MAP", "M A P"),
       (" mL", " milliliters"), (" x ", " times "), (" = ", " equals "), (" + ", " plus "), ("90/60", "90 over 60"), ("7.35 to 7.45", "7.35 to 7.45"), ("**", "")]
RX = [(r"\b1:([\d,]+)", r"1 to \1"), (r"4-2-1", "four two one"), (r"\bmcg\b", "micrograms"), (r"\bmg\b", "milligrams"), (r"\bmL\b", "milliliters"), (r"\bkg\b", "kilograms"), (r"\blb\b", "pounds"),
      (r"\bpsi\b", "P S I"), (r"\bmmHg\b", "millimeters of mercury"), (r"°C\b", " degrees Celsius"), (r"\bGABA\b", "gabba"), (r"\bNMDA\b", "N M D A"), (r"\bMAC\b", "mack"), (r"\bIVs\b", "I Vs"), (r"\bIV\b", "I V"),
      (r"(?<![\w])-(?=[a-z])", ""), (r"\b(per|each) (microgram|milligram|milliliter|kilogram|pound)s\b", r"\1 \2"), (r"\b1 (microgram|milligram|milliliter|kilogram|pound)s\b", r"1 \1"), (r"\bper min\b", "per minute"), (r"\bevery kilograms\b", "every kilogram"), (r"\b(A \d+) (kilogram)s\b", r"\1 \2"), (r"blood:gas", "blood gas"), (r"Blood:gas", "Blood gas")]
NEW = not os.path.basename(SET).startswith("heart-lungs")   # the first deck was recorded before these rules
def say(s):
    for a, b in SAY: s = s.replace(a, b)
    if NEW:
        for a, b in RX: s = re.sub(a, b, s)
    return re.sub(r"\s+", " ", s).strip()
def text(cat, l):
    out = [f"{cat}. {l['title']}."]; W = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"]
    for b in l["blocks"]:
        if "h" in b: out.append(b["h"].rstrip(".") + ".")
        elif "p" in b:
            if not b["p"].startswith("**Sources"): out.append(b["p"])
        elif "list" in b: out += [x if x.endswith(".") else x + "." for x in b["list"]]
        elif "steps" in b: out += [f"{W[i]}. {x}" for i, x in enumerate(b["steps"])]
        elif "tip" in b: out.append("Heads up. " + b["tip"])
        elif "key" in b: out.append("Here's the takeaway. " + b["key"])
        elif "table" in b:
            hd = b["table"]["head"]
            for row in b["table"]["rows"]: out.append(f"{row[0].strip('*').rstrip('?')}. " + " ".join(f"{hd[i]}: {row[i]}." for i in range(1, len(row))))
        elif "example" in b: out += ["Try this one. " + b["example"]["q"], "[PAUSE]", "Here's how it works out. " + b["example"]["a"]]
    return [x if x == "[PAUSE]" else say(x) for x in out]
def tracks():
    d = json.load(open(SET, encoding="utf-8"))
    return d, [{"id": l["id"], "title": l["title"], "parts": text(c["category"], l)} for c in d["categories"] for l in c["lessons"]]
OVERVIEW = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "aaprep-overviews.json"), encoding="utf-8"))[os.path.basename(SET)[:-5]]
if __name__ == "__main__":
    for t in tracks()[1] + OVERVIEW: print("=====", t["id"], t["title"]); print("\n".join(t["parts"]))
