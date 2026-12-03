// Pure quiz logic: selection, shuffling and scoring. No DOM access, so it runs in Node tests too.

const CODE_SHARE = 0.2; // about 1 in 5 multiple-choice questions is a scenario to interpret ("code" kind)

function shuffle(items, rand = Math.random) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Fixed walk through the bank: round-robin across groups (modules) in bank order, so consecutive questions
// mix the groups evenly.
function walk(questions, group = (q) => q.module) {
  const lists = new Map();
  for (const q of questions) lists.set(group(q), [...(lists.get(group(q)) || []), q]);
  const out = [];
  for (let i = 0; out.length < questions.length; i++) for (const list of lists.values()) if (list[i]) out.push(list[i]);
  return out;
}

// No randomness in selection: questions completed the fewest times come first, then the ones completed longest
// ago, then the fixed walk order. So each attempt continues through the bank, nothing repeats until every
// question has been done, and the previous attempt's questions come last.
// `seen` maps id → { n: times completed, at: when last completed } (older saves stored only the count).
const timesDone = (seen, id) => (typeof seen[id] === "number" ? seen[id] : seen[id]?.n || 0);
const lastDone = (seen, id) => (typeof seen[id] === "object" && seen[id] ? seen[id].at : 0);
const nextUp = (questions, seen, group) =>
  walk(questions, group).map((q, i) => [q, i])
    .sort(([a, i], [b, j]) => timesDone(seen, a.id) - timesDone(seen, b.id) || lastDone(seen, a.id) - lastDone(seen, b.id) || i - j)
    .map(([q]) => q);

// Records a submitted attempt. Unfinished attempts are never recorded, so they come back with the same questions.
function markDone(seen, ids, at = Date.now()) {
  const out = { ...seen };
  for (const id of ids) out[id] = { n: timesDone(seen, id) + 1, at };
  return out;
}

// Picks n questions of one type, aiming for CODE_SHARE code questions and topping up from
// whatever is left if a bucket runs short. Questions come in nextUp order, never at random.
function pickType(pool, n, seen) {
  const code = nextUp(pool.filter((q) => q.kind === "code"), seen);
  const theory = nextUp(pool.filter((q) => q.kind !== "code"), seen);
  const nCode = Math.min(code.length, Math.round(n * CODE_SHARE));
  const picked = [...code.slice(0, nCode), ...theory.slice(0, n - nCode)];
  const rest = [...theory.slice(n - nCode), ...code.slice(nCode)];
  return [...picked, ...rest.slice(0, n - picked.length)];
}

// Theory before code; sort is stable, so the selection order within each kind is kept.
const theoryFirst = (a, b) => (a.kind === "code") - (b.kind === "code");

// Returns quiz items in exam order: theory MC, scenario MC, then open questions. The questions are chosen
// without randomness (see nextUp); only the MC options are shuffled, so the answer is not always in the same
// place. An item's `order` maps display index → original index.
function buildQuiz(bank, { mcCount, openCount, seen = {} }, rand = Math.random) {
  const mc = bank.filter((q) => q.type === "mc");
  const open = bank.filter((q) => q.type === "open");
  const nMc = Math.min(mc.length, mcCount);
  const nOpen = Math.min(open.length, openCount);
  return [
    ...pickType(mc, nMc, seen).sort(theoryFirst).map((q) => ({ q, order: shuffle([0, 1, 2, 3], rand), choice: null, flagged: false })),
    ...pickType(open, nOpen, seen).sort(theoryFirst).map((q) => ({ q, text: "", points: q.keyPoints.map(() => false), flagged: false })),
  ];
}

// Final exam: MC from Modules 5-9 (reviewCount adds Modules 1-4 questions, unused now), then written questions in the
// bank's walk order (the professor's samples come first). Marks follow the exam: 1 per MC question, 1 per
// rubric point on a written question (6 each), so 12 MC + 3 written = 30 marks.
function buildFinal(finalBank, reviewBank, { mcCount, reviewCount = 0, openCount, seen = {} }, rand = Math.random) {
  const mc = (bank, n) => pickType(bank.filter((q) => q.type === "mc"), n, seen);
  const written = nextUp(finalBank.filter((q) => q.type === "open"), seen).slice(0, openCount);
  return [
    ...[...mc(finalBank, mcCount - reviewCount), ...mc(reviewBank, reviewCount)].sort(theoryFirst)
      .map((q) => ({ q, order: shuffle([0, 1, 2, 3], rand), choice: null, flagged: false, marks: 1 })),
    ...written.map((q) => ({ q, text: "", points: q.keyPoints.map(() => false), flagged: false, marks: q.keyPoints.length })),
  ];
}

// Path: each module's multiple-choice questions split into 3 exams in bank order, so the exams never share a
// question. Sizes differ by at most one (e.g. 26 → 9, 9, 8).
const PATH_MODULES = [5, 6, 7, 8, 9];
function pathExams(bank) {
  return PATH_MODULES.flatMap((module) => {
    const mc = bank.filter((q) => q.module === module && q.type === "mc");
    return [0, 1, 2].map((part) => ({
      id: `path-${module}-${part + 1}`,
      module,
      part: part + 1,
      questions: mc.slice(Math.round((mc.length * part) / 3), Math.round((mc.length * (part + 1)) / 3)),
    }));
  });
}

// Chance to pass, G1-style: every exam's latest result moves it. A pass adds 6 points, a fail takes away 3; the
// final marathon is worth 10 (minus 5 if failed). 15 exams × 6 + 10 = 100. Clamped to 0–100.
// ponytail: a points heuristic, not a statistical model.
function passChance(results, examIds, marathon) {
  let p = 0;
  for (const id of examIds) if (results[id]) p += results[id].passed ? 6 : -3;
  if (marathon) p += marathon.passed ? 10 : -5;
  return Math.max(0, Math.min(100, p));
}

// Pre-ticks the key points whose keywords appear in the answer; the student reviews and adjusts.
function suggestPoints(question, text) {
  const t = ` ${text.toLowerCase()} `;
  return question.keyPoints.map((p) => p.keywords.some((k) => t.includes(k.toLowerCase())));
}

// Score of one item in [0, 1]. Open questions earn partial credit per key point.
function itemScore(item) {
  if (item.q.type === "mc") return item.choice !== null && item.order[item.choice] === item.q.answer ? 1 : 0;
  if (!item.text.trim()) return 0;
  return item.points.filter(Boolean).length / item.points.length;
}

function grade(items) {
  const groups = {};
  // Each item is worth `marks` (default 1), so a final-exam written question counts 6 times an MC question.
  const add = (key, s, w) => {
    groups[key] ??= { earned: 0, total: 0 };
    groups[key].earned += s * w;
    groups[key].total += w;
  };
  let earned = 0;
  let total = 0;
  for (const it of items) {
    const s = itemScore(it);
    const w = it.marks ?? 1;
    earned += s * w;
    total += w;
    add(`Module ${it.q.module}`, s, w);
    add(it.q.type === "mc" ? "Multiple choice" : "Open question", s, w);
    add(it.q.kind === "code" ? "Scenario" : "Theory", s, w);
  }
  return { earned, total, percent: total ? Math.round((earned / total) * 100) : 0, groups };
}

if (typeof module !== "undefined") module.exports = { shuffle, buildQuiz, buildFinal, pathExams, passChance, nextUp, markDone, timesDone, suggestPoints, itemScore, grade, CODE_SHARE };
