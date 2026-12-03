/* global QUESTIONS, FINAL, shuffle, buildQuiz, buildFinal, pathExams, passChance, markDone, suggestPoints, itemScore, grade */
// UI layer: renders the four screens (mode picker → quiz → self-grading → results) into #app.

const app = document.getElementById("app");
const HISTORY_KEY = "adbquiz.history";
const SEEN_KEY = "adbquiz.seen"; // question id → { n, at }: times completed and when, so quizzes walk the bank
const PASS_MARK = 70;
const INSTANT_KEY = "adbquiz.feedback"; // "Instant feedback" choice, on by default
const UNTIMED_KEY = "adbquiz.untimed"; // "No time limit" choice for the Final exam
// Each Marathon's still-wrong questions: { date, total, ids }. Retry rounds ask only these, and the
// Marathon's score becomes the latest one. A written question counts as fixed only with full marks.
const missedKey = (mode) => (mode === "marathon" ? "adbquiz.marathon.missed" : `adbquiz.${mode}.missed`);
const FINAL_MC = FINAL.filter((q) => q.type === "mc");
const FINAL_OPEN = FINAL.filter((q) => q.type === "open");
const ALL_MC = [...QUESTIONS.filter((q) => q.type === "mc"), ...FINAL_MC]; // Final boss: every module
const LETTERS = "ABCD";
const PATH_KEY = "adbquiz.path"; // path exam id → { percent, passed, date, tries }: latest result of each exam
const WRONG_KEY = "adbquiz.wrong"; // question id → { w: times wrong, n: times answered }, multiple choice only
const PATH_VISITED_KEY = "adbquiz.pathVisited"; // set on the first Path visit; until then the tab says "New"
const TOUR_KEY = "adbquiz.pathTour"; // set once the Path tour is finished or skipped
const PATH = pathExams(FINAL);
const BY_ID = new Map([...QUESTIONS, ...FINAL].map((q) => [q.id, q]));
const MODULE_NAMES = { 5: "SQL & relational algebra", 6: "Query processing & optimization", 7: "Big data & streaming", 8: "Distributed, cloud & security", 9: "Transactions & recovery" };
// The final exam (Week 10) is 12 multiple choice + 3 written-response questions, 30 minutes, 30 marks, mostly
// Modules 5-9 (Modules 1-4 only in the Final boss). The midterm modes (Modules 1-4) are kept but not shown on the setup screen.
const MODES = {
  final: { bank: "final", title: "Final exam", detail: "12 multiple choice + 3 written · 30 minutes · 30 marks, like the real one", mc: 12, open: 3, minutes: 30 },
  finalQuick: { bank: "final", title: "Quick quiz", detail: "6 multiple-choice questions from Modules 5–9, no timer", mc: 6, open: 0 },
  finalMc: { bank: "final", title: "Final: multiple choice", detail: "12 multiple-choice questions from Modules 5–9, no timer", mc: 12, open: 0 },
  finalWritten: { bank: "final", title: "Quick open", detail: "3 written-response questions from Modules 5–9, no timer", mc: 0, open: 3 },
  marathon: { bank: "final", title: "Multiple-choice marathon", detail: `All ${FINAL_MC.length} multiple-choice questions from Modules 5–9 in random order. Pass it (${PASS_MARK}%+) and you are ready for the final.`, marathon: FINAL_MC },
  marathonOpen: { bank: "final", title: "Written marathon", detail: `All ${FINAL_OPEN.length} written questions in random order, graded with the 6-point checklist. A question counts once it gets all 6 marks.`, marathon: FINAL_OPEN },
  boss: { bank: "final", title: "Final boss", detail: `All ${ALL_MC.length} multiple-choice questions from every module (1–9) in random order. The hardest test on the site.`, marathon: ALL_MC },
  real: { title: "Midterm quiz", detail: "12 multiple choice + 3 open questions from Modules 1–4", mc: 12, open: 3 },
  quick: { title: "Midterm quick quiz", detail: "6 multiple-choice questions from Modules 1–4", mc: 6, open: 0 },
  open: { title: "Midterm open quiz", detail: "3 open questions from Modules 1–4", mc: 0, open: 3 },
  mistakes: { bank: "final", title: "Most-missed questions", path: [] }, // filled in by renderPath
};
for (const e of PATH) MODES[e.id] = { bank: "final", title: `Module ${e.module} · Exam ${e.part}`, path: e.questions };

let state = null; // { screen, mode, instant, items, index, startedAt, deadline, finishedAt, timerId, saved, retry, marathon }

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
const isAnswered = (it) => (it.q.type === "mc" ? it.choice !== null : it.text.trim() !== "");

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private mode); history and progress are conveniences, so ignore.
  }
}

// ───────────── Mode picker ─────────────
function renderSetup() {
  state = null;
  const history = load(HISTORY_KEY, []).filter((h) => MODES[h.mode]?.bank === "final"); // midterm attempts hidden
  const seen = load(SEEN_KEY, {});
  const coverage = (bank) => {
    const n = bank.filter((q) => seen[q.id]).length;
    const pct = Math.round((n / bank.length) * 100);
    return `<div class="bar-row" style="margin-top: 16px"><span>Seen ${n} / ${bank.length}</span>
      <div class="bar"><span style="width: ${pct}%"></span></div><span class="small">${pct}%</span></div>`;
  };
  // Only six choices are shown: three quizzes, then the three marathons. finalMc and the midterm modes stay
  // defined so old attempts still have a title.
  const buttons = (keys) => keys.map((k) => [k, MODES[k]]).map(([k, m]) => `
    <button class="mode ${k === "finalQuick" ? "featured" : ""} ${m.marathon && k !== "boss" ? "best" : ""} ${k === "boss" ? "boss" : ""}" data-mode="${k}">
      <strong>${m.title}${k === "finalQuick" ? ' <span class="pill">Default</span>' : ""}${m.marathon && k !== "boss" ? ' <span class="pill good">Exam-ready check</span>' : ""}${k === "boss" ? ' <span class="pill bad">Hardest</span>' : ""}</strong><span class="muted small">${m.detail}</span>
    </button>`).join("");
  const retryCards = Object.keys(MODES).filter((k) => MODES[k].marathon).map((k) => {
    const missed = load(missedKey(k), { ids: [] });
    return missed.ids.length ? `<div class="retry-card"><strong>Your last ${MODES[k].title.toLowerCase()}: ${missed.ids.length} question${missed.ids.length > 1 ? "s" : ""} still wrong</strong>
      <span class="muted small">Score so far ${marathonPercent(missed)}%. Retry only those; your score updates as you fix them.</span>
      <button data-act="retry-missed" data-marathon="${k}">Retry the ${missed.ids.length} I got wrong</button></div>` : "";
  }).join("");
  app.innerHTML = `
    <section class="card">
      <h2>Final exam practice · Modules 5–9</h2>
      <p class="muted">Start with the <strong>Quick quiz</strong>. The <strong>Final exam</strong> is like the real one: 12 multiple
      choice + 3 written, 30 minutes, 30 marks. Nothing repeats until you have done the whole bank.</p>
      <div class="modes">${buttons(["finalQuick", "finalWritten", "final"])}</div>
      <h3>Marathons</h3>
      <div class="modes">${buttons(["marathon", "marathonOpen", "boss"])}</div>
      <details class="personalize">
        <summary>Personalization</summary>
        <div class="toggles">
          <label><input type="checkbox" id="instant" ${load(INSTANT_KEY, true) ? "checked" : ""}>
            <span><strong>Instant feedback</strong><br><span class="muted small">See if each answer is right, with the explanation, as soon as you pick it. Written questions get a "Show model answer" button.</span></span></label>
          <label><input type="checkbox" id="untimed" ${load(UNTIMED_KEY, false) ? "checked" : ""}>
            <span><strong>No time limit</strong><br><span class="muted small">The Final exam clock counts up and never submits for you.</span></span></label>
        </div>
      </details>
      ${retryCards}
      ${coverage(FINAL)}
    </section>
    ${history.length ? `
    <section class="card">
      <div class="row spread"><h2>Your attempts</h2><button class="link" data-act="clear-history">Clear</button></div>
      <table>
        <thead><tr><th>Date</th><th>Quiz</th><th class="num">Questions</th><th class="num">Score</th></tr></thead>
        <tbody>${history.map((h) => `
          <tr><td>${esc(new Date(h.date).toLocaleString())}</td><td>${esc(MODES[h.mode]?.title ?? "")}</td>
          <td class="num">${h.count ?? h.total}</td><td class="num">${h.percent}%</td></tr>`).join("")}
        </tbody>
      </table>
    </section>` : ""}`;
}

// ───────────── Path (path.html): G1-style exams per module, then the marathon ─────────────
const onPath = app.dataset.page === "path";
// Next stop on the path after the current exam: the following exam, then the marathon, then back to the path page.
const nextStep = () => {
  const i = PATH.findIndex((e) => e.id === state.mode);
  return i < 0 ? null : PATH[i + 1]?.id ?? "marathon";
};
const home = () => (onPath ? renderPath() : renderSetup());

function renderPath() {
  state = null;
  save(PATH_VISITED_KEY, true);
  const results = load(PATH_KEY, {});
  const mar = load(missedKey("marathon"), null);
  const marathon = mar?.total ? { percent: marathonPercent(mar), passed: marathonPercent(mar) >= PASS_MARK } : null;
  const chance = passChance(results, PATH.map((e) => e.id), marathon);
  const passed = PATH.filter((e) => results[e.id]?.passed).length;
  const failed = PATH.filter((e) => results[e.id] && !results[e.id].passed).length;
  const tone = chance >= 70 ? "good" : chance >= 40 ? "warn" : "bad";
  const tile = (mode, label, sub, r) => `
    <button class="path-exam ${r ? (r.passed ? "pass" : "fail") : ""}" data-mode="${mode}"
      aria-label="${label}, ${r ? `${r.passed ? "passed" : "failed"} with ${r.percent}%` : "not taken"}">
      <span class="path-mark" aria-hidden="true">${r ? (r.passed ? "✓" : "✗") : ""}</span>
      <span><strong>${label}</strong><br><span class="muted small">${sub}${r ? ` · last ${r.percent}%` : ""}</span></span>
    </button>`;
  const wrong = load(WRONG_KEY, {});
  const top = Object.entries(wrong).filter(([id, v]) => v.w > 0 && BY_ID.has(id))
    .sort(([, a], [, b]) => b.w - a.w || b.w / b.n - a.w / a.n).slice(0, 10)
    .map(([id, v]) => ({ q: BY_ID.get(id), ...v }));
  MODES.mistakes.path = top.map((x) => x.q);
  app.innerHTML = `
    <section class="card path-hero">
      <h2>Your path to the final</h2>
      <p class="muted">Work through Modules 5 to 9: three short multiple-choice exams each, ${PASS_MARK}% to pass. A pass
      raises your chance, a fail lowers it, and the marathon at the end checks everything at once.</p>
      <div class="chance ${tone}" style="--p: ${chance}" role="img" aria-label="Chance to pass: ${chance}%">
        <div><span class="chance-num">${chance}%</span><span class="small muted">chance to pass</span></div>
      </div>
      <p class="small muted">${passed} passed · ${failed} failed · ${PATH.length - passed - failed} to go<br>
      Each pass +6, each fail −3 (latest try counts), marathon +10. An estimate to guide you, not a prediction.<br>
      <button class="link" data-act="tour">Show me around</button></p>
    </section>
    <ol class="path">
      ${[...new Set(PATH.map((e) => e.module))].map((mod) => {
        const exams = PATH.filter((e) => e.module === mod);
        const done = exams.every((e) => results[e.id]?.passed);
        return `<li class="path-step">
          <span class="step-num ${done ? "done" : ""}">${done ? "✓" : mod}</span>
          <h3>Module ${mod} · ${esc(MODULE_NAMES[mod])}</h3>
          <div class="path-exams">${exams.map((e) => tile(e.id, `Exam ${e.part}`, `${e.questions.length} questions`, results[e.id])).join("")}</div>
        </li>`;
      }).join("")}
      <li class="path-step">
        <span class="step-num ${marathon?.passed ? "done" : ""}">★</span>
        <h3>Final marathon · all modules 5–9</h3>
        <div class="path-exams">${tile("marathon", "Multiple-choice marathon", `${FINAL_MC.length} questions`, marathon)}</div>
        ${mar?.ids?.length ? `<button class="link" data-act="retry-missed" data-marathon="marathon">Retry the ${mar.ids.length} marathon questions I got wrong</button>` : ""}
      </li>
    </ol>
    <section class="card" id="missed">
      <div class="row spread"><h2>Your most-missed questions</h2>
        ${top.length ? `<button class="primary" data-mode="mistakes">Practice these ${top.length}</button>` : ""}</div>
      ${top.length ? top.map((x) => `
        <details class="missed">
          <summary><span class="pill bad">✗ ${x.w}×</span> ${esc(x.q.prompt)} <span class="muted small">(Module ${x.q.module} · wrong ${x.w} of ${x.n})</span></summary>
          ${x.q.code ? `<pre><code>${esc(x.q.code)}</code></pre>` : ""}
          <div class="answer-line good">Correct answer: ${esc(x.q.options[x.q.answer])}</div>
          <p class="explanation">${esc(x.q.explanation)}</p>
        </details>`).join("")
      : '<p class="muted">Nothing yet. Questions you get wrong in any quiz show up here, most-missed first.</p>'}
    </section>`;
  if (!load(TOUR_KEY, false)) startTour();
}

// ───────────── Path tour: dims the page and spotlights one part at a time, like a Moodle user tour ─────────────
const TOUR = [
  [".chance", "Your chance to pass", "This is your estimated chance to pass the final. It starts at 0% and moves with every exam you take."],
  [".path-step", "Three exams per module", "Each module from 5 to 9 has 3 short multiple-choice exams with different questions. You need 70% to pass each one."],
  [".path-exam", "Start here", "Click an exam to begin. A green ✓ means you passed it, a red ✗ means you failed it. Retake any exam whenever you want: the latest try counts."],
  [".path-step:last-child", "The final marathon", "After the modules, the marathon asks all 132 questions at once. Passing it adds the last 10%."],
  ["#missed", "Your weak spots", "Every question you get wrong, in any quiz, is collected here, most-missed first, so you can practice them."],
];

function startTour(step = 0) {
  endTour(false);
  const [sel, title, text] = TOUR[step];
  const target = document.querySelector(sel);
  if (!target) return endTour();
  document.documentElement.classList.add("touring");
  window.scrollTo(0, scrollY + target.getBoundingClientRect().top - 24); // target near the top, room for the box below
  const r = target.getBoundingClientRect();
  const pad = 8;
  const layer = document.createElement("div");
  layer.className = "tour";
  layer.innerHTML = `
    <div class="tour-spot" style="top:${r.top - pad}px; left:${r.left - pad}px; width:${r.width + 2 * pad}px; height:${r.height + 2 * pad}px"></div>
    <div class="tour-tip" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <p class="muted small">Step ${step + 1} of ${TOUR.length}</p>
      <h3 id="tour-title">${title}</h3>
      <p>${text}</p>
      <div class="row spread">
        <button class="link" data-tour="skip">Skip tour</button>
        <div class="row">
          ${step ? `<button data-tour="${step - 1}">Back</button>` : ""}
          <button class="primary" data-tour="${step + 1 < TOUR.length ? step + 1 : "done"}">${step + 1 < TOUR.length ? "Next" : "Got it"}</button>
        </div>
      </div>
    </div>`;
  document.body.append(layer);
  // Below the spotlight if it fits, else above, else pinned to the bottom of the screen (very tall targets).
  const tip = layer.querySelector(".tour-tip");
  const below = r.bottom + pad + 12;
  const above = r.top - pad - 12 - tip.offsetHeight;
  tip.style.top = `${below + tip.offsetHeight <= innerHeight - 12 ? below : above >= 12 ? above : innerHeight - tip.offsetHeight - 12}px`;
  tip.style.left = `${Math.min(Math.max(16, r.left), innerWidth - tip.offsetWidth - 16)}px`;
  layer.dataset.step = step;
  tip.querySelector(".primary").focus();
}

function endTour(finished = true) {
  document.querySelector(".tour")?.remove();
  if (!finished) return;
  document.documentElement.classList.remove("touring");
  save(TOUR_KEY, true);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-tour]");
  if (!b) return;
  const v = b.dataset.tour;
  if (v === "skip" || v === "done") endTour();
  else startTour(Number(v));
});

document.addEventListener("keydown", (e) => {
  const layer = document.querySelector(".tour");
  if (!layer) return;
  const step = Number(layer.dataset.step);
  if (e.key === "Escape") endTour();
  else if (e.key === "ArrowRight") step + 1 < TOUR.length ? startTour(step + 1) : endTour();
  else if (e.key === "ArrowLeft" && step) startTour(step - 1);
});

window.addEventListener("resize", () => {
  const layer = document.querySelector(".tour");
  if (layer) startTour(Number(layer.dataset.step));
});

const toItem = (q) => (q.type === "mc"
  ? { q, order: shuffle([0, 1, 2, 3]), choice: null, flagged: false }
  : { q, text: "", points: q.keyPoints.map(() => false), flagged: false, marks: q.keyPoints.length });
const marathonPercent = (m) => Math.round(((m.total - m.ids.length) / m.total) * 100);

// Reads the toggles when they are on screen (setup) and remembers them; otherwise reuses the saved choice.
function options() {
  const pick = (id, key, fallback) => {
    const el = document.getElementById(id);
    if (el) save(key, el.checked);
    return el ? el.checked : load(key, fallback);
  };
  return { instant: pick("instant", INSTANT_KEY, true), untimed: pick("untimed", UNTIMED_KEY, false) };
}

function startQuiz(mode, retry = null) {
  const m = MODES[mode];
  const seen = load(SEEN_KEY, {});
  const { instant, untimed } = options();
  // A Marathon holds its whole pool, so a random order is safe; a retry round asks only the missed ones.
  const items = m.path ? shuffle(m.path).map(toItem)
    : m.marathon ? shuffle(m.marathon.filter((q) => !retry || retry.ids.includes(q.id))).map(toItem)
    : m.bank === "final" ? buildFinal(FINAL, QUESTIONS, { mcCount: m.mc, reviewCount: m.review, openCount: m.open, seen })
    : buildQuiz(QUESTIONS, { mcCount: m.mc, openCount: m.open, seen });
  state = {
    screen: "quiz",
    mode,
    instant,
    items,
    index: 0,
    startedAt: Date.now(),
    deadline: m.minutes && !untimed ? Date.now() + m.minutes * 60000 : null,
    saved: false,
    retry,
  };
  state.timerId = setInterval(tick, 1000);
  renderQuestion();
}

// ───────────── Quiz ─────────────
const secondsLeft = () => Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
const timerText = () => (state.deadline
  ? `⏱ ${fmt(secondsLeft())} left`
  : `⏱ ${fmt(Math.floor((Date.now() - state.startedAt) / 1000))}`);

function tick() {
  if (state.deadline && secondsLeft() === 0) return submit(true); // time is up: submit as it stands, like the real exam
  const el = document.getElementById("timer");
  if (!el) return;
  el.textContent = timerText();
  el.classList.toggle("low", Boolean(state.deadline) && secondsLeft() <= 300);
}

function navClass(it, i) {
  return [isAnswered(it) && "answered", it.flagged && "flagged", i === state.index && "current"].filter(Boolean).join(" ");
}

function updateProgress() {
  const { items } = state;
  document.querySelector(".progress > span").style.width = `${(items.filter(isAnswered).length / items.length) * 100}%`;
  const btn = document.querySelector(`[data-goto="${state.index}"]`); // no navigator in the Marathon
  if (btn) btn.className = navClass(items[state.index], state.index);
}

function renderQuestion() {
  const { items, index } = state;
  const it = items[index];
  const q = it.q;
  const last = index === items.length - 1;
  const long = items.length > 15 || Boolean(MODES[state.mode].path); // Marathon and Path: a plain counter, no navigator
  const feedback = state.instant && q.type === "mc" && it.choice !== null; // instant mode: answer locked, verdict shown
  app.innerHTML = `
    <div class="topbar">
      <strong>Question ${index + 1} of ${items.length}</strong>
      <span class="timer ${state.deadline && secondsLeft() <= 300 ? "low" : ""}" id="timer" role="timer">${timerText()}</span>
    </div>
    <div class="progress" aria-hidden="true"><span style="width: ${(items.filter(isAnswered).length / items.length) * 100}%"></span></div>
    ${long ? "" : `<nav class="nav" aria-label="Question navigator">
      ${items.map((x, i) => `<button type="button" data-goto="${i}" class="${navClass(x, i)}"
        aria-label="Question ${i + 1}${isAnswered(x) ? ", answered" : ""}${x.flagged ? ", flagged" : ""}">${i + 1}</button>`).join("")}
    </nav>`}
    <section class="card">
      <div class="badges">
        <span class="badge">Module ${q.module}</span>
        <span class="badge">${q.type === "mc" ? "Multiple choice" : it.marks ? `Written response · ${it.marks} marks` : "Open question"}</span>
        ${q.kind === "code" ? '<span class="badge code">Scenario</span>' : ""}
        ${q.sample ? '<span class="badge sample">Professor\'s sample</span>' : ""}
      </div>
      <p class="prompt" id="prompt">${esc(q.prompt)}</p>
      ${q.code ? `<pre><code>${esc(q.code)}</code></pre>` : ""}
      ${q.type === "mc"
        ? `<div class="options" role="radiogroup" aria-labelledby="prompt">
            ${it.order.map((orig, i) => `
              <label class="option ${feedback ? (orig === q.answer ? "right" : it.choice === i ? "wrong" : "") : ""}">
              <input type="radio" name="opt" value="${i}" ${it.choice === i ? "checked" : ""} ${feedback ? "disabled" : ""}>
              <span class="letter">${LETTERS[i]}</span><span>${esc(q.options[orig])}</span></label>`).join("")}
          </div>
          ${feedback ? `<div class="feedback ${it.order[it.choice] === q.answer ? "right" : "wrong"}" role="status">
            <strong>${it.order[it.choice] === q.answer ? "✓ Correct" : `✗ Not quite. The answer is ${LETTERS[it.order.indexOf(q.answer)]}.`}</strong>
            <p>${esc(q.explanation)}</p></div>` : ""}`
        : `<textarea id="open-answer" aria-labelledby="prompt" spellcheck="false" placeholder="Write your answer as you would in the exam…">${esc(it.text)}</textarea>
          ${state.instant ? `<details class="feedback"><summary>Show model answer</summary>
            <p class="model-answer">${esc(q.modelAnswer)}</p>
            <ul>${q.keyPoints.map((p) => `<li>${esc(p.text)}</li>`).join("")}</ul></details>` : ""}`}
    </section>
    <div class="row spread">
      <div class="row">
        <button data-act="prev" ${index === 0 ? "disabled" : ""}>← Previous</button>
        ${long ? "" : `<button data-act="flag">${it.flagged ? "Unflag" : "Flag for review"}</button>`}
      </div>
      <div class="row">
        ${last ? "" : '<button class="primary" data-act="next">Next →</button>'}
        <button data-act="submit" class="${last ? "primary" : ""}">Submit quiz</button>
      </div>
    </div>
    <p class="muted small kbd-hint">Shortcuts: 1–4 or A–D to answer · ← → to move${long ? "" : " · F to flag"}</p>`;
}

function go(i) {
  if (i < 0 || i >= state.items.length) return;
  state.index = i;
  renderQuestion();
}

function submit(timeUp = false) {
  const missing = state.items.filter((it) => !isAnswered(it)).length;
  if (!timeUp && missing && !confirm(`You have ${missing} unanswered question${missing > 1 ? "s" : ""}. Submit anyway?`)) return;
  clearInterval(state.timerId);
  state.finishedAt = Date.now();
  state.timeUp = timeUp;
  // Recorded only on submit, so an unfinished quiz comes back with the same questions.
  save(SEEN_KEY, markDone(load(SEEN_KEY, {}), state.items.map((it) => it.q.id)));
  const open = state.items.filter((it) => it.q.type === "open" && it.text.trim());
  open.forEach((it) => (it.points = suggestPoints(it.q, it.text)));
  if (open.length) renderSelfGrade();
  else renderResults();
}

// ───────────── Self-grading of open answers ─────────────
function renderSelfGrade() {
  state.screen = "grade";
  const blocks = state.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => it.q.type === "open" && it.text.trim())
    .map(({ it, i }) => `
      <section class="card">
        <div class="badges"><span class="badge">Question ${i + 1}</span><span class="badge">Module ${it.q.module}</span></div>
        <p class="prompt">${esc(it.q.prompt)}</p>
        ${it.q.code ? `<pre><code>${esc(it.q.code)}</code></pre>` : ""}
        <h3>Your answer</h3>
        <p class="user-answer">${esc(it.text)}</p>
        <h3>Model answer</h3>
        <p class="model-answer">${esc(it.q.modelAnswer)}</p>
        <h3>Rubric: tick each point your answer covers</h3>
        <ul class="checklist">
          ${it.q.keyPoints.map((p, j) => `
            <li><label><input type="checkbox" data-item="${i}" data-point="${j}" ${it.points[j] ? "checked" : ""}> ${esc(p.text)}</label></li>`).join("")}
        </ul>
      </section>`)
    .join("");
  app.innerHTML = `
    <section class="card">
      <h2>Grade your ${state.items.some((it) => it.marks) ? "written" : "open"} answers</h2>
      ${state.timeUp ? '<p class="verdict fail">Time is up: your answers were submitted as they stood.</p>' : ""}
      <p class="muted">${state.items.some((it) => it.marks) ? "Each checklist point is worth 1 mark, like the professor's fast-grading checklist. " : ""}Points were pre-ticked by keyword matching. Be honest: untick anything you did not really explain, and tick anything you covered in other words.</p>
    </section>
    ${blocks}
    <div class="row"><button class="primary" data-act="results">See my results</button></div>`;
  window.scrollTo(0, 0);
}

// ───────────── Results ─────────────
function renderResults() {
  state.screen = "results";
  const g = grade(state.items);
  const seconds = Math.round((state.finishedAt - state.startedAt) / 1000);
  if (!state.saved) {
    const wrong = load(WRONG_KEY, {});
    for (const it of state.items.filter((x) => x.q.type === "mc")) {
      const w = wrong[it.q.id] ?? { w: 0, n: 0 };
      wrong[it.q.id] = { w: w.w + (itemScore(it) < 1 ? 1 : 0), n: w.n + 1 };
    }
    save(WRONG_KEY, wrong);
    if (state.mode.startsWith("path-")) {
      const results = load(PATH_KEY, {});
      results[state.mode] = { percent: g.percent, passed: g.percent >= PASS_MARK, date: new Date().toISOString(), tries: (results[state.mode]?.tries ?? 0) + 1 };
      save(PATH_KEY, results);
    }
    const history = load(HISTORY_KEY, []);
    if (MODES[state.mode].marathon) {
      // Save what is still wrong. A retry round keeps the Marathon's date and total, so its score is the latest one.
      const ids = state.items.filter((it) => itemScore(it) < 1).map((it) => it.q.id);
      state.marathon = state.retry ? { ...state.retry, ids } : { date: new Date().toISOString(), total: state.items.length, ids };
      save(missedKey(state.mode), state.marathon);
      const entry = { date: state.marathon.date, mode: state.mode, count: state.marathon.total, percent: marathonPercent(state.marathon) };
      const i = history.findIndex((h) => h.date === entry.date);
      if (i >= 0) history[i] = entry;
      else history.unshift(entry);
    } else {
      history.unshift({ date: new Date().toISOString(), mode: state.mode, count: state.items.length, percent: g.percent });
    }
    save(HISTORY_KEY, history.slice(0, 20));
    state.saved = true;
  }
  const m = state.marathon;
  const percent = m ? marathonPercent(m) : g.percent;
  const pass = percent >= PASS_MARK;
  app.innerHTML = `
    <section class="card">
      <div class="row spread">
        <div>
          <div class="score">${percent}%</div>
          <div class="verdict ${pass ? "pass" : "fail"}">${pass ? "Pass" : "Below the pass mark"} (${PASS_MARK}%)</div>
        </div>
        <div class="muted small">
          ${MODES[state.mode].title}${state.retry ? " · retry round" : ""}<br>
          ${m ? `${m.total - m.ids.length} / ${m.total} ${state.mode === "marathonOpen" ? "with full marks" : "correct"}` : `${Math.round(g.earned * 10) / 10} / ${g.total} ${state.items.some((it) => it.marks) ? "marks" : "points"}`}<br>
          Time used: ${fmt(seconds)}${state.timeUp ? " (time ran out)" : ""}
        </div>
      </div>
      ${state.retry ? `<p>This round you fixed <strong>${state.items.length - m.ids.length} of ${state.items.length}</strong>. Your Marathon score is now ${percent}%.</p>` : ""}
      ${m && !onPath ? (m.ids.length
        ? `<div class="retry-card"><strong>${m.ids.length} question${m.ids.length > 1 ? "s" : ""} still wrong. Give them another go?</strong>
            <span class="muted small">Only those questions, in a new order. Your Marathon score updates with what you fix.</span>
            <button class="primary" data-act="retry-missed" data-marathon="${state.mode}">Retry the ${m.ids.length} I got wrong</button></div>`
        : '<div class="retry-card"><strong>Every Marathon question is now correct. 🎉</strong></div>') : ""}
      <h3>Breakdown</h3>
      <div class="bars">
        ${Object.entries(g.groups).sort().map(([k, v]) => {
          const pct = Math.round((v.earned / v.total) * 100);
          return `<div class="bar-row"><span>${esc(k)}</span><div class="bar"><span style="width: ${pct}%"></span></div><span class="small">${pct}%</span></div>`;
        }).join("")}
      </div>
      <div class="row" style="margin-top: 18px">
        ${onPath ? `<button class="primary" data-act="continue">Continue${nextStep() ? ` · ${esc(MODES[nextStep()].title)}` : ""}</button>` // Path: on to the next exam
          : `<button class="primary" data-act="retake">New ${esc(MODES[state.mode].title.toLowerCase())}</button>
        <button data-act="setup">Choose another quiz</button>`}
      </div>
    </section>
    <div class="row spread">
      <h2>Review</h2>
      <label class="small"><input type="checkbox" id="only-mistakes"> Only show mistakes</label>
    </div>
    <div id="review">${state.items.map(reviewItem).join("")}</div>`;
  window.scrollTo(0, 0);
}

function reviewItem(it, i) {
  const q = it.q;
  const s = itemScore(it);
  const status = s === 1 ? "correct" : s === 0 ? "wrong" : "partial";
  const head = `
    <div class="badges">
      <span class="badge">Q${i + 1}</span><span class="badge">Module ${q.module}</span>
      ${q.kind === "code" ? '<span class="badge code">Scenario</span>' : ""}
      ${q.sample ? '<span class="badge sample">Professor\'s sample</span>' : ""}
      <span class="badge">${q.type === "mc" ? `${s} / 1` : it.marks ? `${Math.round(s * it.marks * 10) / 10} / ${it.marks} marks` : `${Math.round(s * 100)}%`}</span>
    </div>
    <p class="prompt">${esc(q.prompt)}</p>
    ${q.code ? `<pre><code>${esc(q.code)}</code></pre>` : ""}`;
  if (q.type === "mc") {
    const picked = it.choice === null ? null : it.order[it.choice];
    return `<section class="card review-item ${status}">${head}
      ${picked === null ? '<div class="answer-line bad">You did not answer.</div>'
        : picked !== q.answer ? `<div class="answer-line bad">Your answer: ${esc(q.options[picked])}</div>` : ""}
      <div class="answer-line good">Correct answer: ${esc(q.options[q.answer])}</div>
      <p class="explanation">${esc(q.explanation)}</p>
    </section>`;
  }
  return `<section class="card review-item ${status}">${head}
    <h3>Your answer</h3>
    <p class="user-answer">${it.text.trim() ? esc(it.text) : '<span class="muted">No answer.</span>'}</p>
    <h3>Model answer</h3>
    <p class="model-answer">${esc(q.modelAnswer)}</p>
    <ul class="checklist">${q.keyPoints.map((p, j) => `<li>${it.text.trim() && it.points[j] ? "✅" : "❌"} ${esc(p.text)}</li>`).join("")}</ul>
  </section>`;
}

// ───────────── Events ─────────────
app.addEventListener("click", (e) => {
  const mode = e.target.closest("[data-mode]");
  if (mode) return startQuiz(mode.dataset.mode);
  const goto = e.target.closest("[data-goto]");
  if (goto) return go(Number(goto.dataset.goto));
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "prev") go(state.index - 1);
  else if (act === "next") go(state.index + 1);
  else if (act === "flag") {
    state.items[state.index].flagged = !state.items[state.index].flagged;
    renderQuestion();
  } else if (act === "submit") submit();
  else if (act === "results") renderResults();
  else if (act === "retake") startQuiz(state.mode);
  else if (act === "retry-missed") {
    const k = e.target.closest("[data-marathon]").dataset.marathon;
    startQuiz(k, load(missedKey(k), { ids: [] }));
  }
  else if (act === "setup") home();
  else if (act === "tour") startTour();
  else if (act === "continue") (nextStep() ? startQuiz(nextStep()) : home());
  else if (act === "clear-history" && confirm("Delete all saved attempts?")) {
    save(HISTORY_KEY, []);
    renderSetup();
  }
});

app.addEventListener("change", (e) => {
  const t = e.target;
  if (t.name === "opt") {
    state.items[state.index].choice = Number(t.value);
    if (state.instant) renderQuestion(); // show the verdict and explanation
    else updateProgress();
  } else if (t.dataset.point !== undefined) {
    state.items[Number(t.dataset.item)].points[Number(t.dataset.point)] = t.checked;
  } else if (t.id === "only-mistakes") {
    document.querySelectorAll("#review .review-item.correct").forEach((el) => (el.hidden = t.checked));
  }
});

app.addEventListener("input", (e) => {
  if (e.target.id !== "open-answer") return;
  state.items[state.index].text = e.target.value;
  updateProgress();
});

document.addEventListener("keydown", (e) => {
  if (state?.screen !== "quiz" || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === "TEXTAREA") return;
  const it = state.items[state.index];
  const key = e.key.toLowerCase();
  const opt = "1234".indexOf(key) >= 0 ? "1234".indexOf(key) : "abcd".indexOf(key);
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    go(state.index + (e.key === "ArrowRight" ? 1 : -1));
  } else if (key === "f") {
    it.flagged = !it.flagged;
    renderQuestion();
  } else if (it.q.type === "mc" && opt >= 0 && !(state.instant && it.choice !== null)) {
    it.choice = opt;
    renderQuestion();
  }
});

window.addEventListener("beforeunload", (e) => {
  if (state?.screen === "quiz") e.preventDefault();
});

home();
