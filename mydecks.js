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

/* Every deck that didn't come with the app (pasted, shared by link, or from an account) goes through here:
   only the fields a quiz needs, as plain text and numbers, so a shared deck can never carry code.
   Also fills in "answers", which the quiz screens use to grade select-all questions. */
function cleanMyDeck(d) {
  const s = v => String(v == null ? "" : v), safeId = v => s(v).replace(/[<>"]/g, "");
  let n = 0;
  const categories = ((d && Array.isArray(d.categories)) ? d.categories : []).filter(c => c && Array.isArray(c.questions)).map(c => {
    const out = { category: s(c.category), questions: c.questions.filter(q => q && Array.isArray(q.options) && q.options.length >= 2).map(q => {
      const multi = q.type !== "mc" && (q.type === "multi" || Array.isArray(q.answer)), id = safeId(q.id) || "q" + (n + 1); n++;
      const list = [].concat(Array.isArray(q.answers) ? q.answers : q.answer).map(Number).filter(x => x >= 0 && x < q.options.length);
      const o = { id, type: multi ? "multi" : "mc", question: s(q.question), options: q.options.map(s), answer: multi ? list : Number(q.answer) || 0, explanation: s(q.explanation) };
      if (multi) o.answers = list;
      return o;
    }) };
    if (/^#[0-9a-f]{3,8}$/i.test(c.color || "")) out.color = c.color;
    return out;
  }).filter(c => c.questions.length);
  return { id: safeId(d && d.id), class: "My decks", title: s((d && d.title) || "My deck").slice(0, 60), subtitle: s(d && d.subtitle).slice(0, 90), categories, _count: n };
}

const MyDecks = {
  /* every deck on this device. _owner = the account it belongs to (none = made without signing in) */
  all() { try { return JSON.parse(localStorage.getItem(MYDECKS_KEY) || "[]"); } catch (e) { return []; } },
  /* on a shared device, a signed-in person sees their own decks and ones nobody has claimed */
  mine(d) { return !Acct.user || !d._owner || d._owner === Acct.user.id; },
  list() { return this.all().filter(d => this.mine(d)); },
  save(list) { const others = this.all().filter(d => !this.mine(d)); localStorage.setItem(MYDECKS_KEY, JSON.stringify(others.concat(list))); },
  /* a deck's progress goes with it: answers, exam, adventures, highlights, counts */
  wipe(id) { ["fc:", "fc:exam:", "fc:adv:", "fc:hl:", "fc:meta:"].forEach(k => { try { localStorage.removeItem(k + id); } catch (e) {} }); },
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
  add(deck) { const list = this.list(); if (Acct.user) deck._owner = Acct.user.id; list.push(deck); this.save(list); if (Acct.user) Acct.push(deck).catch(e => Acct.note(e.message)); },
  remove(id) { this.save(this.list().filter(d => d.id !== id)); this.wipe(id); if (Acct.user) Acct.call("DELETE", "decks/" + id).catch(e => Acct.note(e.message)); },
};

/* ---------- accounts (public copy only): decks follow you to every device, and can be shared by link ---------- */
const Acct = {
  user: null, ready: false, msg: "", err: false, busy: "", recovery: "", form: "login",
  async call(method, path, data) {
    let r;
    try { r = await fetch("/api/" + path, { method, credentials: "same-origin", headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined }); }
    catch (e) { throw new Error("Can't reach the server. Check your connection."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || "Something went wrong (" + r.status + ")."), { status: r.status });
    return j;
  },
  note(m, isErr = true) { this.msg = m; this.err = isErr; if (S.screen === "make") render(); },
  push(deck) { const { id, ...rest } = deck; return this.call("PUT", "decks/" + id, { deck: deck }); },
  /* after sign-in: decks from the account join this device's decks, and this device's decks go up to the account */
  async merge() {
    const j = await this.call("GET", "decks");
    const gone = new Set(j.deleted || []), all = MyDecks.list();
    all.filter(d => gone.has(d.id)).forEach(d => MyDecks.wipe(d.id));         // deleted on another device
    const local = all.filter(d => !gone.has(d.id)), byId = {}, me = this.user && this.user.id;
    local.forEach(d => byId[d.id] = d);
    (j.decks || []).forEach(d => { byId[d.id] = cleanMyDeck(d); });
    const up = local.filter(d => !(j.decks || []).some(x => x.id === d.id));   // list() already leaves out other people's decks
    Object.values(byId).forEach(d => { d._owner = me; });
    MyDecks.save(Object.values(byId));
    for (const d of up) await this.push(d);
    MyDecks.attach(S.manifest);
  },
  async boot() {
    if (!SD_PUBLIC) return;
    try { this.user = (await this.call("GET", "me")).user; if (this.user) await this.merge(); } catch (e) { /* offline or no server: local decks still work */ }
    this.ready = true;
    const code = new URLSearchParams(location.search).get("deck");
    if (code) openShared(code);
    else if (S.screen === "home" || S.screen === "make") render();
  },
};

async function acctSubmit(kind) {
  const val = {}; ["acU", "acC", "acP"].forEach(id => { const el = document.getElementById(id); val[id] = el ? el.value : ""; });
  const v = id => val[id] || "";
  Acct.u = v("acU"); Acct.busy = kind; Acct.msg = ""; render();
  try {
    let j;
    if (kind === "signup") j = await Acct.call("POST", "signup", { username: v("acU").trim(), password: v("acP") });
    if (kind === "login") j = await Acct.call("POST", "login", { username: v("acU").trim(), password: v("acP") });
    if (kind === "recover") j = await Acct.call("POST", "recover", { username: v("acU").trim(), code: v("acC"), password: v("acP") });
    Acct.user = j.user; Acct.recovery = j.recovery || "";
    await Acct.merge();
    Acct.msg = kind === "signup" ? "Account made. Your decks now follow you to any device." : "Signed in. Your decks are synced."; Acct.err = false;
    try { sfx.select(); } catch (e) {}
  } catch (e) { Acct.msg = e.message; Acct.err = true; }
  Acct.busy = ""; render();
}
async function acctLogout() {
  Acct.busy = "logout"; render();
  try { await Acct.call("POST", "logout"); Acct.user = null; Acct.recovery = ""; Acct.msg = "Signed out. Decks already on this device stay here."; Acct.err = false; }
  catch (e) { Acct.msg = e.message; Acct.err = true; }
  Acct.busy = ""; render();
}
async function mkShare(id) {
  const d = MyDecks.get(id); if (!d) return;
  Acct.busy = "share:" + id; render();
  try {
    await Acct.push(d);
    const { code } = await Acct.call("POST", "share/" + id);
    const link = location.origin + "/?deck=" + code;
    if (navigator.share) { try { await navigator.share({ title: d.title, text: "Study this deck with me on Study Decks:", url: link }); Acct.msg = "Shared."; } catch (e) { Acct.msg = "Share link: " + link; } }
    else if (navigator.clipboard) { await navigator.clipboard.writeText(link); Acct.msg = "Link copied: " + link; }
    else Acct.msg = "Share link: " + link;
    Acct.err = false;
  } catch (e) { Acct.msg = e.message; Acct.err = true; }
  Acct.busy = ""; render();
}
async function openShared(code) {
  history.replaceState(null, "", location.pathname);
  try {
    const { deck } = await Acct.call("GET", "shared/" + encodeURIComponent(code));
    const copy = Object.assign(cleanMyDeck(deck), { id: "my-" + Date.now().toString(36) });
    S.shared = copy; goto("make");
  } catch (e) { Acct.msg = e.message; Acct.err = true; goto("make"); }
}
function sharedAdd(yes) {
  const d = S.shared; S.shared = null;
  if (yes && d) { MyDecks.add(d); MyDecks.attach(S.manifest); MK.msg = `Added "${d.title}". Find it under My decks.`; MK.err = false; }
  render();
}

function acctCard() {
  const b = Acct.busy, dis = b ? "disabled" : "";
  const msg = Acct.msg ? `<p class="${Acct.err ? "mk-err" : "mk-ok"}" role="status">${esc(Acct.msg)}</p>` : "";
  if (Acct.user) return `<div class="card mk-step"><b>Signed in as ${esc(Acct.user.username)}</b>
      <p class="muted" style="margin:6px 0 10px">Your decks save to your account, so they show up on any device you sign in on. Share any deck with a link.</p>
      ${Acct.recovery ? `<div class="mk-rec"><b>Your recovery code</b><code>${esc(Acct.recovery)}</code><span class="muted">Write it down or screenshot it. It's the only way back in if you forget your password, and you'll only see it now.</span><button class="ghost" data-act="acRecDone">I saved it</button></div>` : ""}
      ${msg}<button class="ghost" data-act="acLogout" ${dis} style="width:100%">${b === "logout" ? "Signing out…" : "Sign out"}</button></div>`;
  if (!Acct.ready) return `<div class="card mk-step"><b>Account</b><p class="muted" style="margin:6px 0 0">Checking…</p></div>`;
  const f = Acct.form;
  const tabs = `<div class="mk-tabs"><button class="${f === "login" ? "on" : ""}" data-act="acForm" data-f="login">Sign in</button><button class="${f === "signup" ? "on" : ""}" data-act="acForm" data-f="signup">New account</button><button class="${f === "recover" ? "on" : ""}" data-act="acForm" data-f="recover">Forgot password</button></div>`;
  const label = { login: ["Sign in", "Signing in…"], signup: ["Make my account", "Making it…"], recover: ["Set new password", "Saving…"] }[f];
  return `<div class="card mk-step"><b>Keep your decks everywhere</b>
    <p class="muted" style="margin:6px 0 10px">Optional. With a free account your decks follow you to any device and you can share them with a link. No email needed.</p>
    ${tabs}
    <input id="acU" class="mk-in" value="${esc(Acct.u || "")}" placeholder="Username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24">
    ${f === "recover" ? `<input id="acC" class="mk-in" placeholder="Recovery code (like amber-river-...)" autocapitalize="none" spellcheck="false">` : ""}
    <input id="acP" class="mk-in" type="password" placeholder="${f === "login" ? "Password" : "New password (8+ characters)"}" autocomplete="${f === "login" ? "current-password" : "new-password"}">
    ${msg}<button class="primary" data-act="acGo" ${dis} style="margin-top:10px;background:var(--accent)">${b ? label[1] : label[0]}</button></div>`;
}

/* deck files: "local:<id>" decks come from this browser, everything else from the server */
function loadSetFile(file) {
  if (String(file).startsWith("local:")) {
    const d = MyDecks.get(file.slice(6));
    return d ? Promise.resolve(cleanMyDeck(d)) : Promise.reject(new Error("That deck isn't on this device anymore."));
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
    ${S.shared ? `<div class="card mk-step mk-shared"><b>Someone shared a deck with you</b><p style="margin:6px 0 2px;font-size:17px;font-weight:bold">${esc(S.shared.title)}</p><p class="muted" style="margin:0 0 10px">${esc(S.shared.subtitle || "")}${S.shared._count ? " · " + S.shared._count + " questions" : ""}</p>
      <div class="btns" style="display:flex;gap:8px"><button class="primary" data-act="shAdd" style="background:var(--accent)">Add to My decks</button><button class="ghost" data-act="shNo">No thanks</button></div></div>` : ""}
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
        ${Acct.user ? `<button class="ghost mk-del" data-act="mkShare" data-id="${esc(d.id)}" ${Acct.busy ? "disabled" : ""} aria-label="Share ${esc(d.title)}">${Acct.busy === "share:" + d.id ? "…" : "Share"}</button>` : ""}
        <button class="ghost mk-del" data-act="mkDel" data-id="${esc(d.id)}" aria-label="Delete ${esc(d.title)}">Delete</button></div>`).join("")}` : ""}
    <div class="eyebrow" style="margin:22px 0 8px">Account</div>
    ${acctCard()}
    <p class="muted" style="font-size:12px;margin-top:14px">${Acct.user ? "Your decks sync to your account. Quiz progress stays on each device (use Transfer in the settings to move it)." : "Without an account, your decks and progress save in this browser only."}</p>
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
.mk-in{display:block;width:100%;box-sizing:border-box;margin-top:8px;height:46px;border-radius:12px;border:1.5px solid var(--border);background:var(--surface);color:var(--text);font-family:inherit;font-size:16px;padding:0 12px}
.mk-tabs{display:flex;gap:4px;background:var(--surface);border-radius:12px;padding:4px}
.mk-tabs button{flex:1;border:0;background:none;color:var(--muted);font-family:inherit;font-weight:bold;font-size:13px;padding:9px 4px;border-radius:9px;cursor:pointer}
.mk-tabs button.on{background:var(--bg);color:var(--text)}
.mk-rec{display:grid;gap:8px;padding:12px;border-radius:12px;border:1.5px dashed var(--accent);margin-bottom:10px}
.mk-rec code{font-size:16px;font-weight:bold;letter-spacing:.5px;word-break:break-all;color:var(--accent)}
.mk-shared{border-color:var(--accent)}
.primary:disabled,.ghost:disabled{opacity:.6}
.mk-cta{display:flex;align-items:center;gap:12px;width:100%;text-align:left;margin:4px 0 14px;padding:16px}
.mk-cta .mk-plus{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:24px;font-weight:bold;color:#fff;background:var(--accent);flex:none}`;
  document.head.appendChild(st);
})();
