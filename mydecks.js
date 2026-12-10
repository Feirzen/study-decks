/* ===================================================================
   mydecks.js: the PUBLIC copy of Study Decks (study-decks-public.…).
   - Shows a sample deck from public-sets/ instead of Naverog's own decks.
   - "Make your own deck": copy a prompt, paste it into any AI with your
     study guide, paste the JSON it gives back. Your decks save in this
     browser only (localStorage "sd.mydecks").
   Loaded right after core.js. Does nothing on the private app.
   =================================================================== */

const MYDECKS_KEY = "sd.mydecks";
const MY_CLASS_ID = "my-decks";

const DECK_PROMPT = `You are making a quiz deck for an app called Study Decks. I will give you my study guide, notes or slides. Turn them into multiple-choice questions that test real understanding, not trivia.

Reply with ONLY a JSON object, no other text, in exactly this shape:

{
  "title": "Short deck name, like Exam 2",
  "subtitle": "What it covers, one line",
  "categories": [
    {
      "category": "Topic name, like Ch. 5 - Lipids",
      "questions": [
        {
          "id": "q1",
          "type": "mc",
          "question": "The question?",
          "options": ["Choice A", "Choice B", "Choice C", "Choice D"],
          "answer": 1,
          "explanation": "Why the right answer is right, in one or two sentences."
        },
        {
          "id": "q2",
          "type": "multi",
          "question": "Select ALL that apply: ...",
          "options": ["Choice A", "Choice B", "Choice C", "Choice D"],
          "answer": [0, 2],
          "explanation": "Why."
        }
      ]
    }
  ]
}

Rules:
- "answer" counts from 0 (the first option is 0). Use one number for "mc" and a list of numbers for "multi".
- Give every question a unique "id".
- 4 options per question, all believable. Mix up which position the right answer is in.
- Group questions by topic or chapter, 5 to 20 per topic. Cover everything important in my material.
- Only use facts from my material, and keep the explanations short.

My study material:
`;

const MyDecks = {
  list() { try { return JSON.parse(localStorage.getItem(MYDECKS_KEY) || "[]"); } catch (e) { return []; } },
  save(list) { localStorage.setItem(MYDECKS_KEY, JSON.stringify(list)); },
  get(id) { return this.list().find(d => d.id === id) || null; },
  /* put "My decks" into the class list (always present on the public copy, even when empty) */
  attach(manifest) {
    if (!SD_PUBLIC) return;
    manifest.classes = (manifest.classes || []).filter(c => c.id !== MY_CLASS_ID);
    const mine = this.list();
    if (!mine.length) return;
    manifest.classes.unshift({
      id: MY_CLASS_ID, name: "My decks", color: "#14B8A6",
      sets: mine.map((d, i) => ({ id: d.id, title: d.title, subtitle: d.subtitle || "", color: DECK_PALETTE[i % DECK_PALETTE.length], file: "local:" + d.id })),
    });
  },
  /* check what the AI gave back and turn it into a deck, or explain what's wrong */
  parse(text) {
    let raw = String(text || "").trim();
    const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) raw = fence[1].trim();
    const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
    if (a < 0 || b < a) throw new Error("That doesn't look like the deck. Paste the whole reply, starting with { and ending with }.");
    let d;
    try { d = JSON.parse(raw.slice(a, b + 1)); } catch (e) { throw new Error("The reply isn't complete JSON. Ask your AI to send the whole deck again as JSON only."); }
    if (!d || !Array.isArray(d.categories) || !d.categories.length) throw new Error("No topics found. The deck needs a \"categories\" list.");
    let n = 0; const seen = new Set();
    d.categories.forEach((c, ci) => {
      if (!c || !Array.isArray(c.questions)) throw new Error(`Topic ${ci + 1} has no questions.`);
      c.category = String(c.category || "Topic " + (ci + 1));
      c.questions = c.questions.filter(q => q && q.question && Array.isArray(q.options) && q.options.length >= 2).map((q, qi) => {
        const multi = Array.isArray(q.answer) || q.type === "multi";
        let ans = multi ? [].concat(q.answer).map(Number).filter(x => x >= 0 && x < q.options.length) : Number(q.answer);
        if (multi ? !ans.length : !(ans >= 0 && ans < q.options.length)) throw new Error(`"${String(q.question).slice(0, 60)}" has an answer that doesn't match its options.`);
        let id = String(q.id || "q" + (n + 1)); while (seen.has(id)) id += "x"; seen.add(id); n++;
        return { id, type: multi ? "multi" : "mc", question: String(q.question), options: q.options.map(String), answer: ans, explanation: String(q.explanation || "") };
      });
    });
    d.categories = d.categories.filter(c => c.questions.length);
    if (!n) throw new Error("No usable questions found.");
    return { id: "my-" + Date.now().toString(36), class: "My decks", title: String(d.title || "My deck").slice(0, 60), subtitle: String(d.subtitle || "").slice(0, 90), categories: d.categories, _count: n };
  },
  add(deck) { const list = this.list(); list.push(deck); this.save(list); },
  remove(id) { this.save(this.list().filter(d => d.id !== id)); try { localStorage.removeItem(metaKey(id)); } catch (e) {} },
};

/* deck files: "local:<id>" decks come from this browser, everything else from the server */
function loadSetFile(file) {
  if (String(file).startsWith("local:")) {
    const d = MyDecks.get(file.slice(6));
    return d ? Promise.resolve(JSON.parse(JSON.stringify(d))) : Promise.reject(new Error("That deck isn't on this device anymore."));
  }
  return fetch(file, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error("deck " + r.status); return r.json(); });
}

let MK = { msg: "", err: false, draft: "" };
function viewMake() {
  const mine = MyDecks.list();
  return `<div class="wrap">
    <div style="display:flex;align-items:center;gap:12px;margin:22px 0 20px">
      <button class="backbtn" data-act="home" aria-label="Back">${I.chevL}</button>
      <div><div class="eyebrow" style="color:var(--accent)">Your own decks</div><div style="font-size:24px;font-weight:bold">Make a deck</div></div>
    </div>
    <div class="card mk-step"><b>1. Copy the prompt</b>
      <p class="muted" style="margin:6px 0 10px">It tells any AI (Claude, ChatGPT, Gemini) exactly how to build a deck for this app.</p>
      <button class="ghost" data-act="mkCopy" style="width:100%">Copy the prompt</button></div>
    <div class="card mk-step"><b>2. Paste it into your AI</b>
      <p class="muted" style="margin:6px 0 0">Add your study guide, notes or slides right after it (paste the text or attach the file) and send.</p></div>
    <div class="card mk-step"><b>3. Paste what it sends back</b>
      <textarea id="mkText" class="mk-text" placeholder="Paste the AI's reply here" spellcheck="false">${esc(MK.draft)}</textarea>
      ${MK.msg ? `<p class="${MK.err ? "mk-err" : "mk-ok"}">${esc(MK.msg)}</p>` : ""}
      <button class="primary" data-act="mkAdd" style="margin-top:10px;background:var(--accent)">Add deck</button></div>
    ${mine.length ? `<div class="eyebrow" style="margin:22px 0 8px">On this device</div>
      ${mine.map(d => `<div class="card mk-row"><div style="flex:1;min-width:0"><b>${esc(d.title)}</b><div class="muted" style="font-size:12px">${esc(d.subtitle || "")}${d._count ? " · " + d._count + " questions" : ""}</div></div>
        <button class="ghost mk-del" data-act="mkDel" data-id="${esc(d.id)}" aria-label="Delete ${esc(d.title)}">Delete</button></div>`).join("")}` : ""}
    <p class="muted" style="font-size:12px;margin-top:18px">Your decks and progress save in this browser only. Use Transfer in the settings to move progress to another device.</p>
  </div>`;
}

function mkCopy() {
  const done = () => { MK.msg = "Prompt copied. Paste it into your AI, then add your study material."; MK.err = false; render(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(DECK_PROMPT).then(done, () => mkShowPrompt());
  else mkShowPrompt();
}
function mkShowPrompt() { MK.draft = DECK_PROMPT; MK.msg = "Copy didn't work here, so the prompt is in the box: select it all and copy it, then clear the box."; MK.err = true; render(); const t = document.getElementById("mkText"); if (t) { t.focus(); t.select(); } }
function mkAdd() {
  const el = document.getElementById("mkText"); MK.draft = el ? el.value : MK.draft;
  try {
    const deck = MyDecks.parse(MK.draft);
    MyDecks.add(deck); MyDecks.attach(S.manifest);
    MK = { msg: `Added "${deck.title}" with ${deck._count} questions. Find it under My decks.`, err: false, draft: "" };
    try { sfx.select(); } catch (e) {}
  } catch (e) { MK.msg = e.message; MK.err = true; }
  render();
}
function mkDel(id) {
  const d = MyDecks.get(id); if (!d) return;
  if (!confirm(`Delete "${d.title}" and its progress on this device?`)) return;
  MyDecks.remove(id); MyDecks.attach(S.manifest); MK.msg = ""; render();
}

(function () {
  if (!SD_PUBLIC) return;
  const st = document.createElement("style");
  st.textContent = `.mk-step{display:block;margin-bottom:12px;padding:16px}
.mk-text{width:100%;min-height:130px;margin-top:10px;border-radius:12px;border:1.5px solid var(--border);background:var(--surface);color:var(--text);font:13px/1.4 ui-monospace,Menlo,monospace;padding:10px;resize:vertical;box-sizing:border-box}
.mk-err{color:#ef4444;font-size:13px;margin:8px 0 0}.mk-ok{color:var(--accent);font-size:13px;margin:8px 0 0}
.mk-row{display:flex;align-items:center;gap:10px;margin-bottom:8px;padding:12px 14px}
.mk-del{flex:none;padding:8px 12px;font-size:13px}
.mk-cta{display:flex;align-items:center;gap:12px;width:100%;text-align:left;margin:4px 0 14px;padding:16px}
.mk-cta .mk-plus{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:24px;font-weight:bold;color:#fff;background:var(--accent);flex:none}`;
  document.head.appendChild(st);
})();
