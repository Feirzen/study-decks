"""EXSC 362 Final narration: angular, fluid, EMG and tissue notation on top of scripts.say.
Use:  python3 final.py > transcripts.txt   then   SCRIPTS=final OUT=... python3 gen.py
"""
import json, os, re
import scripts

SET = os.environ.get("SET", "/home/claude/study-decks/sets/exsc-362/final.json")

FORM = {
 "T = Fd": "T equals F times d", "MA = EA/RA": "mechanical advantage equals effort arm over resistance arm",
 "CM_x = X_Prox + L%(X_Dist − X_Prox)": "C M x equals X proximal, plus L percent times the quantity X distal minus X proximal",
 "CM_Body = Σ(CM_seg m_seg) / m_total": "C M body equals the sum of each segment's C M times its mass, divided by total mass",
 "ω = Δθ/Δt": "omega equals change in theta over change in time", "α = Δω/Δt": "alpha equals change in omega over change in time",
 "v = ωr": "v equals omega r", "a_T = αr": "a T equals alpha r", "a_r = ω²r": "a r equals omega squared r",
 "I = mk²": "I equals m k squared", "I = mk² + mr²": "I equals m k squared plus m r squared",
 "H = Iω": "H equals I omega", "T = Iα": "T equals I alpha", "TΔt = Δ(Iω)": "T delta t equals the change in I omega",
 "σ = F/A": "sigma equals F over A", "ε = (l_new − l_old)/l_old": "epsilon equals new length minus old length, over old length",
 "E = σ/ε": "Young's modulus equals sigma over epsilon", "ρ = m/V": "rho equals m over V",
 "F_Drag = ½C_DρAv²": "F drag equals one half C D rho A v squared", "F_Lift = ½C_LρAv²": "F lift equals one half C L rho A v squared",
 "v = √(−2mg sin(θ) / C_DρA)": "v equals the square root of negative two m g sine theta, over C D rho A",
}
SUBS = [
 (" (ACh)", ""), (" (Na+)", ""), (" (Ca2+)", ""),
 ("cm to m", "centimeters to meters"), ("deg to rad", "degrees to radians"), ("IΔω", "I times change in omega"), ("mk²", "m k squared"), ("mr²", "m r squared"),
 ("Fosbury Flop", "Fosbury flop"), ("Alter-G", "Alter G"), ("1-2-3 = F-R-E", "one two three equals F, R, E"),
 ("Σ", "the sum of "), ("C_D", "C D"), ("C_L", "C L"), ("a_T", "a T"), ("a_r", "a r"), ("CM_x", "C M x"), ("CM_y", "C M y"),
 ("CM_Body", "C M body"), ("X_Prox", "X proximal"), ("X_Dist", "X distal"), ("l_new", "new length"), ("l_old", "old length"),
 ("kgm²/s", "kilogram meters squared per second"), ("kgm²", "kilogram meters squared"), ("kg/m³", "kilograms per cubic meter"),
 ("rad/s/s", "radians per second squared"), ("rad/s", "radians per second"), ("deg/s", "degrees per second"),
 ("min/mi", "minute per mile"), ("N/m²", "newtons per square meter"), ("cm²", "square centimeters"), ("m²", "square meters"),
 ("10⁻⁵", "ten to the negative fifth"), ("10⁻²", "ten to the negative second"),
 ("MPa", "megapascals"), ("GPa", "gigapascals"), ("Nm", "newton meters"), ("mV", "millivolts"), ("Hz", "hertz"), ("rpm", "R P M"),
 ("Na+", "sodium"), ("Ca2+", "calcium"), ("ACh", "acetylcholine"), ("ATP", "A T P"),
 ("EMG", "E M G"), ("RMS", "R M S"), ("FFT", "F F T"), ("MVC", "M V C"), ("ATFL", "A T F L"), ("ACL", "A C L"), ("PCSA", "P C S A"),
 ("IIa", "two A"), ("IIx", "two X"), ("IIb", "two B"), ("Type I ", "Type one "), ("| I |", ""),
 ("π/180", "pi over 180"), ("180/π", "180 over pi"), ("2π", "2 pi"), ("π", "pi"),
 ("ω²", "omega squared"), ("ω", "omega"), ("α", "alpha"), ("ρ", "rho"), ("σ", "sigma"), ("ε", "epsilon"),
 ("−", "-"), ("1½", "one and a half"), ("1¼", "one and a quarter"), ("2½", "two and a half"), ("2¼", "two and a quarter"),
 ("L%", "L percent"), ("%", " percent"), ("x 10", "times 10"), ("cm", "centimeters"), 
 ("EA/RA", "effort arm over resistance arm"), ("MA ", "M A "), ("MA,", "M A,"), ("MA.", "M A."), ("MA)", "M A)"),
 ("CM ", "center of mass "), ("CM.", "center of mass."), ("CM,", "center of mass,"),
 ("e.g.", "for example"), ("&", "and"),
]

_base = scripts.say

def pre(s):
    for code in re.findall(r"`([^`]+)`", s):
        s = s.replace(f"`{code}`", FORM.get(code.strip(), code))
    for k in sorted(FORM, key=len, reverse=True):
        s = s.replace(k, FORM[k])
    for a, b in SUBS:
        s = s.replace(a, b)
    s = re.sub(r"\brad\b", "radians", s)
    s = re.sub(r"\bType I\b", "Type one", s)
    s = re.sub(r"\bPa\b", "pascals", s)
    s = re.sub(r"\bCM\b", "center of mass", s)
    s = re.sub(r"(\d)x(\d)", r"\1 times \2", s)
    s = re.sub(r"([A-Za-z]{3,}) ?/ ?([A-Za-z]{2,})", r"\1 or \2", s)
    s = s.replace("1 m from", "1 meter from").replace("**1 m ", "**1 meter ")
    return s

def say(s):
    out = _base(pre(s))
    out = re.sub(r"\b(emg|rms|fft|acl|atfl|mvc)\b", lambda m: " ".join(m.group(1).upper()), out)
    return out

_orig = scripts.say
def lesson_text(cat, l):
    scripts.say = say
    try:
        return scripts.lesson_text(cat, l)
    finally:
        scripts.say = _orig

def tracks():
    d = json.load(open(SET, encoding="utf-8"))
    T = []
    for c in d["categories"]:
        for l in c["lessons"]:
            if l["id"] == "L-t-0":
                parts = [say("Chapter 6. Your equation sheet."),
                         say("This page shows the actual equation sheet you get on the final, as a picture, so open it on your screen while you listen. Everything below the End of Midterm line is new for this exam."),
                         say("There are five sections down there. Angular kinematics is chapter 8: angular velocity, angular acceleration, v equals omega r, and the tangential and centripetal accelerations. Center of mass is chapter 6: where one segment's center of mass is, and the weighted average for a whole limb or body. Angular kinetics covers chapter 9, plus torque and mechanical advantage from chapter 6. Stress and strain is chapter 14. Fluid mechanics is chapter 10: pressure, density, drag, lift, and terminal velocity. And the conversions box sits at the very bottom."),
                         say("Two things the sheet does not give you. Converting degrees to radians, which is multiplying by pi over 180, or just remember that 180 degrees is 3.14 radians. And gravity, negative 9.8 meters per second squared. Memorize both."),
                         say("Here's the exam takeaway. Torque and mechanical advantage live under angular kinetics on the sheet, even though you use them in chapter 6. There's no section called torques, so don't go hunting for one.")]
            else:
                parts = lesson_text(c["category"].replace("Ch ", "Chapter "), l)
            T.append({"id": l["id"], "title": l["title"], "parts": parts})
    return d, T

OVERVIEW = [
 {"id": "fin-ov-1", "title": "The big picture: how lessons 6 through 14 connect", "parts": [
  "Biomechanics final. The big picture.",
  "The first half of this class was about things moving in straight lines. The second half takes those same ideas and makes them spin, puts them in air and water, and then goes inside the body to the muscles and tissues doing the work.",
  "Chapter six is the bridge. A torque is the turning version of a force: force times the perpendicular distance from the axis. Your joints are levers, and since muscles attach so close to the joints, most of them have a mechanical advantage less than one. That means the body is built for speed and range of motion, not strength. The same torque idea also finds your center of mass, one segment at a time, and once you leave the ground that center of mass follows a path you can't change.",
  "Chapter seven gives you the vocabulary. Three planes, three axes, and the joint actions that go with each pair. Sagittal plane with the transverse axis for flexing and extending. Frontal plane with the front to back axis for side to side moves. Transverse plane with the long axis for twisting.",
  "Chapter eight is spinning kinematics. Angular velocity and acceleration work just like linear ones, as long as you're in radians. The key link is v equals omega r: spin faster or use a longer radius and the end of the club goes faster. And anything spinning needs a pull toward the axis, the centripetal acceleration, omega squared r, which is why doubling the spin quadruples the force a hammer thrower has to hold.",
  "Chapter nine is spinning kinetics, the causes. Moment of inertia is the spinning version of mass, and it depends on where the mass sits. Angular momentum is I times omega, and with no outside torque it stays the same, so pulling in makes you spin faster. Torque equals I alpha is Newton's second law for rotation, and angular impulse, torque times time, changes angular momentum.",
  "Chapter ten puts you in a fluid. Buoyancy pushes up. Drag fights your motion and grows with velocity squared, so speed matters most. Lift pushes sideways to your motion, thanks to Bernoulli: faster air means lower pressure. Spin a ball and the Magnus effect bends it. And when drag finally matches gravity, you hit terminal velocity.",
  "Chapters eleven and twelve go inside the muscle. Thicker muscles are stronger, longer fibers are faster, eccentric contractions are strongest, and recruiting more motor units makes more force. E M G lets you see that activity: sodium in, the signal spreads, and you read its size and frequency. When a muscle fatigues, the frequency drops and the amplitude climbs to keep the force up.",
  "Chapter thirteen puts it all to work: break a movement into joints, actions, muscles, and contraction types, then pick exercises that match. And when coaching, fix anything that risks injury first.",
  "Chapter fourteen is what happens when the loads get too big. Stress is force over area, strain is how much the tissue stretches, and Young's modulus is the stiffness. Tissues adapt to the stress they usually get, and injuries happen when the stress, or the frequency, outruns that adaptation.",
  "On the test, the practice problems are the compass. Most of the points come from the same kinds of problems you already did: door torques, center of mass coordinates, degrees to radians, moment of inertia, drag and terminal velocity, and stress and strain. Get those setups automatic and the concept questions are the bonus. You've got this."]},
 {"id": "fin-ov-2", "title": "Final exam traps: the ones to watch", "parts": [
  "Biomechanics final. The traps.",
  "This track is every spot where the problem sets, the assignments, or the answer choices try to catch you.",
  "Trap one. Door problems. Compare torques, not forces. Multiply each force by its distance from the hinge, and the bigger torque wins. A smaller force far from the hinge can beat a bigger force close in.",
  "Trap two. The body's levers are designed for speed and range of motion, not strength. Mechanical advantage is effort arm over resistance arm, and for most joints it's less than one.",
  "Trap three. Center of mass of a segment always starts from the proximal end. Start at the elbow, not the wrist. Start at the hip, not the knee. Go the length percent of the way toward the distal end. Measuring from the wrong end gives you the mirror image answer.",
  "Trap four. Radians. Every angular equation wants radians. Multiply degrees by pi over 180 before you plug into v equals omega r or omega squared r. If a question asks for degrees per second, find radians per second first, then multiply by 180 over pi.",
  "Trap five. Centripetal acceleration squares omega, not r. Double omega and you get four times the acceleration.",
  "Trap six. Moment of inertia. Only k is squared, not m. And if the thing isn't spinning around its own center, like a bat or a club, add m r squared. Convert centimeters to meters before squaring.",
  "Trap seven. A diver who under rotates needs more spin. The wrong advice is tuck looser. A diver who over rotates needs less spin, so the wrong advice there is tuck tighter.",
  "Trap eight. Lift uses total surface area. Drag uses frontal area. The problem set answer of top area was wrong.",
  "Trap nine. Square centimeters to square meters means dividing by ten thousand, not a hundred. That shows up in drag on a golf ball and in every stress problem.",
  "Trap ten. Terminal velocity has a square root at the end, and on a slope it needs sine of the angle. Falling straight down, sine is one.",
  "Trap eleven. Backspin speeds up the air over the top of the ball, so lower pressure on top, so it lifts. Topspin is the opposite and dives. Lower air density, like high altitude, cuts both drag and lift. A headwind raises both.",
  "Trap twelve. The E M G fatigue question. Frequency goes down, amplitude goes up, because the force has to stay the same. The wrong answer says frequency rises and amplitude drops.",
  "Trap thirteen. In the loading phase of a jump, the joints flex, but the muscles doing the work are the extensors, working eccentrically. The flexors aren't doing it, gravity is.",
  "Trap fourteen. Strain divides by the original length, and Young's modulus needs strain as a decimal. Thirteen percent is point one three, not thirteen.",
  "Trap fifteen. For stress, force from body weights is mass times 9.8 times the number of body weights. Forgetting the 9.8 gives an answer ten times too small. Then compare to the failure value to answer whether it breaks.",
  "Last thing. When answers come as ranges, sanity check. A clubhead going two thousand meters per second, or a tendon area in the thousands of square meters, means a missed conversion. Go back and look for one of these traps. That's it. Go get it."]},
]
for o in OVERVIEW:
    o["parts"] = [say(p) for p in o["parts"]]

if __name__ == "__main__":
    d, T = tracks()
    for t in T + OVERVIEW:
        print("=====", t["id"], t["title"])
        print("\n".join(t["parts"]))
