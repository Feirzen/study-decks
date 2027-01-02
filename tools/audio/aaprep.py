"""Narration for the AA School Prep decks (first: Heart and lungs). Run: SCRIPTS=aaprep OUT=.../audio/aa-prep/heart-lungs python3 gen.py"""
import json, os, re
SET = os.environ.get("SET", "/home/claude/study-decks/sets/aa-prep/heart-lungs.json")
SAY = [("A 400 mL breath", "A 400 milliliter breath"), ("mL per cmH₂O", "milliliters per centimeter of water"), ("cmH₂O", "centimeters of water"), ("PaCO₂", "P A C O 2"), ("PaO₂", "P A O 2"), ("HCO₃", "bicarb"), ("CO₂", "C O 2"), ("2,3-BPG", "two three B P G"),
       ("V/Q", "V Q"), ("**pH**", "P H"), ("pH", "P H"), ("SVR", "S V R"), ("CVP", "C V P"), ("FRC", "F R C"), ("PEEP", "peep"), ("MAP", "M A P"),
       (" mL", " milliliters"), (" x ", " times "), (" = ", " equals "), (" + ", " plus "), ("90/60", "90 over 60"), ("7.35 to 7.45", "7.35 to 7.45"), ("**", "")]
def say(s):
    for a, b in SAY: s = s.replace(a, b)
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
OVERVIEW = [{"id": "aa-ov-1", "title": "The big picture: one trip around the loop", "parts": [
 "Heart and lungs. The big picture.",
 "Everything in this deck is one delivery route. Oxygen gets into the lungs, crosses into blood, rides on hemoglobin, and the heart pushes it out to the tissue. Carbon dioxide makes the trip home. When something goes wrong, you're just asking where the route broke.",
 "Start with the lungs. What's left after a normal breath out is the functional residual capacity, and that's the oxygen tank. Lying flat shrinks it. Anesthesia shrinks it. So do obesity and pregnancy. That's why patients breathe oxygen before going to sleep. You're filling the tank.",
 "Next, air and blood have to meet. Blood with no air is shunt, and you see low oxygen. Air with no blood is dead space, and you see trouble clearing carbon dioxide.",
 "Then the ride. Nearly all the oxygen is on hemoglobin. The curve is flat up top and steep below a saturation of about ninety. Working tissue is warm and acidic, and that makes hemoglobin let go.",
 "Now the pump. Cardiac output is rate times stroke volume, and stroke volume comes from preload, afterload and contractility. Multiply output by resistance and you've got blood pressure. So when pressure drops, run that list.",
 "Last, acid and base. The lungs set carbon dioxide in minutes. The kidneys set bicarb over days. Look at the P H, then ask which one started it.",
 "That's the whole loop. None of this is new to you. You're just dusting it off, so that when it shows up in the first few weeks, it already feels familiar."]}]
if __name__ == "__main__":
    for t in tracks()[1] + OVERVIEW: print("=====", t["id"], t["title"]); print("\n".join(t["parts"]))
