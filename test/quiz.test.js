const test = require("node:test");
const assert = require("node:assert/strict");
const QUESTIONS = require("../questions.js");
const FINAL = require("../final-bank.js");
const { buildQuiz, buildFinal, pathExams, passChance, suggestPoints, itemScore, grade, markDone, timesDone } = require("../quiz.js");

test("question banks are well formed", () => {
  const ids = new Set();
  for (const q of [...QUESTIONS, ...FINAL]) {
    assert.ok(!ids.has(q.id), `duplicate id ${q.id}`);
    ids.add(q.id);
    assert.ok((QUESTIONS.includes(q) ? [1, 2, 3, 4] : [5, 6, 7, 8, 9]).includes(q.module), q.id);
    assert.ok(["theory", "code"].includes(q.kind), q.id);
    assert.ok(q.prompt.length > 10, q.id);
    if (q.kind === "code") assert.ok(q.code, `${q.id} is a scenario question without a scenario`);
    if (q.type === "mc") {
      assert.equal(q.options.length, 4, q.id);
      assert.equal(new Set(q.options).size, 4, `${q.id} has duplicate options`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, q.id);
      assert.ok(q.explanation, q.id);
      assert.ok(!/(all|none) of the above/i.test(q.options.join(" ")), `${q.id} breaks under option shuffling`);
      const longestWrong = Math.max(...q.options.filter((_, i) => i !== q.answer).map((o) => o.length));
      assert.ok(q.options[q.answer].length <= Math.max(30, longestWrong * 1.2), `${q.id}: correct option is a giveaway by length`);
    } else {
      assert.equal(q.type, "open", q.id);
      assert.ok(q.modelAnswer && q.keyPoints.length >= 2, q.id);
      for (const p of q.keyPoints) assert.ok(p.text && p.keywords.length, q.id);
    }
  }
});

test("real quiz: 12 multiple choice + 3 open, theory before scenarios before open", () => {
  const quiz = buildQuiz(QUESTIONS, { mcCount: 12, openCount: 3 });
  assert.equal(new Set(quiz.map((it) => it.q.id)).size, 15, "no repeated questions");
  assert.deepEqual(quiz.map((it) => `${it.q.type}-${it.q.kind}`), [
    ...Array(10).fill("mc-theory"), ...Array(2).fill("mc-code"), ...Array(3).fill("open-theory"),
  ]);
});

test("quick quiz is only multiple choice and open quiz is only open questions", () => {
  const quick = buildQuiz(QUESTIONS, { mcCount: 6, openCount: 0 });
  assert.equal(quick.length, 6);
  assert.ok(quick.every((it) => it.q.type === "mc"));
  const open = buildQuiz(QUESTIONS, { mcCount: 0, openCount: 3 });
  assert.equal(open.length, 3);
  assert.ok(open.every((it) => it.q.type === "open"));
});

test("selection is not random, and an unfinished quiz gives the same questions again", () => {
  const ids = (seen) => buildQuiz(QUESTIONS, { mcCount: 12, openCount: 3, seen }).map((it) => it.q.id);
  assert.deepEqual(ids({}), ids({}), "same history, same questions");
  const first = ids({});
  assert.deepEqual(ids({}), first, "nothing recorded (unfinished), so the next start is identical");
  assert.ok(!ids(markDone({}, first, 1)).some((id) => first.includes(id)), "after submitting, all new questions");
});

test("two quizzes in a row never share a question, even when mixing quiz types", () => {
  const sizes = [{ mcCount: 12, openCount: 3 }, { mcCount: 10, openCount: 0 }, { mcCount: 0, openCount: 3 }];
  for (let trial = 0; trial < 20; trial++) {
    let seen = {};
    let prev = [];
    for (let i = 0; i < 30; i++) {
      const ids = buildQuiz(QUESTIONS, { ...sizes[Math.floor(Math.random() * sizes.length)], seen }).map((it) => it.q.id);
      assert.ok(!ids.some((id) => prev.includes(id)), `quiz ${i + 1} repeats the previous one`);
      seen = markDone(seen, ids, i + 1);
      prev = ids;
    }
  }
});

test("repeated quizzes work through the whole bank before repeating a question", () => {
  let seen = {};
  let at = 0;
  const take = (opts) => (seen = markDone(seen, buildQuiz(QUESTIONS, { ...opts, seen }).map((it) => it.q.id), ++at));
  const open = QUESTIONS.filter((q) => q.type === "open");
  for (let i = 0; i < open.length / 3; i++) take({ mcCount: 0, openCount: 3 });
  assert.ok(open.every((q) => timesDone(seen, q.id) === 1), "every open question once, none twice");
  for (let i = 0; i < 40; i++) take({ mcCount: 12, openCount: 3 });
  for (const type of ["mc", "open"]) {
    for (const kind of ["theory", "code"]) {
      const counts = QUESTIONS.filter((q) => q.type === type && q.kind === kind).map((q) => timesDone(seen, q.id));
      if (counts.length) assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${type}-${kind} counts stay even`);
    }
  }
});

test("shuffled options still grade against the original answer", () => {
  for (let run = 0; run < 50; run++) {
    const [item] = buildQuiz(QUESTIONS, { mcCount: 1, openCount: 0 });
    assert.deepEqual([...item.order].sort(), [0, 1, 2, 3]);
    item.choice = item.order.indexOf(item.q.answer);
    assert.equal(itemScore(item), 1);
    item.choice = (item.choice + 1) % 4;
    assert.equal(itemScore(item), 0);
  }
});

test("open answers earn partial credit from the rubric", () => {
  const q = QUESTIONS.find((x) => x.id === "m4-o1");
  const text = "Entity integrity means the primary key can't be NULL.";
  const item = { q, text, points: suggestPoints(q, text) };
  assert.deepEqual(item.points, [true, false, false]);
  assert.equal(itemScore(item), 1 / 3);
  assert.equal(itemScore({ ...item, text: "  " }), 0, "blank answers score zero even if ticked");
});

test("grade aggregates totals and groups", () => {
  const mcQ = QUESTIONS.find((x) => x.type === "mc" && x.module === 1);
  const openQ = QUESTIONS.find((x) => x.type === "open" && x.module === 2);
  const items = [
    { q: mcQ, order: [0, 1, 2, 3], choice: mcQ.answer },
    { q: openQ, text: "x", points: openQ.keyPoints.map((_, i) => i === 0) },
  ];
  const g = grade(items);
  assert.equal(g.total, 2);
  assert.equal(g.groups["Module 1"].earned, 1);
  assert.equal(g.groups["Open question"].earned, 1 / openQ.keyPoints.length);
  assert.equal(g.percent, Math.round(((1 + 1 / openQ.keyPoints.length) / 2) * 100));
});

test("final bank: every written question is worth 6 marks and each module 5-9 is covered", () => {
  for (const q of FINAL.filter((x) => x.type === "open")) assert.equal(q.keyPoints.length, 6, q.id);
  for (const m of [5, 6, 7, 8, 9]) {
    assert.ok(FINAL.filter((q) => q.module === m && q.type === "mc").length >= 20, `module ${m} MC`);
    assert.ok(FINAL.filter((q) => q.module === m && q.type === "open").length >= 3, `module ${m} written`);
  }
});

const FINAL_EXAM = { mcCount: 12, openCount: 3 };

test("final exam: 12 MC from Modules 5-9 + 3 written = 30 marks", () => {
  const quiz = buildFinal(FINAL, QUESTIONS, FINAL_EXAM);
  assert.equal(new Set(quiz.map((it) => it.q.id)).size, 15);
  const mc = quiz.filter((it) => it.q.type === "mc");
  assert.equal(mc.length, 12);
  assert.ok(mc.every((it) => it.q.module >= 5));
  assert.ok(quiz.slice(12).every((it) => it.q.type === "open" && it.q.module >= 5));
  assert.equal(quiz.reduce((s, it) => s + it.marks, 0), 30);
});

test("the first final exam includes the professor's three sample questions", () => {
  const written = buildFinal(FINAL, QUESTIONS, FINAL_EXAM).slice(12).map((it) => it.q);
  assert.deepEqual(written.map((q) => q.sample), [true, true, true]);
});

test("final exams walk the bank without repeating and an unfinished one comes back", () => {
  const ids = (seen) => buildFinal(FINAL, QUESTIONS, { ...FINAL_EXAM, seen }).map((it) => it.q.id);
  assert.deepEqual(ids({}), ids({}));
  let seen = {};
  let prev = [];
  for (let i = 0; i < 6; i++) {
    const now = ids(seen);
    assert.ok(!now.some((id) => prev.includes(id)), `exam ${i + 1} repeats the previous one`);
    seen = markDone(seen, now, i + 1);
    prev = now;
  }
});

test("grade weighs items by marks", () => {
  const [w] = buildFinal(FINAL, QUESTIONS, { mcCount: 0, openCount: 1 });
  const [m] = buildFinal(FINAL, QUESTIONS, { mcCount: 1, openCount: 0 });
  w.text = "answer";
  w.points = [true, true, true, false, false, false];
  m.choice = m.order.indexOf(m.q.answer);
  const g = grade([m, w]);
  assert.equal(g.total, 7);
  assert.equal(g.earned, 4);
});

test("path: 3 exams per module 5-9 that split every MC question once", () => {
  const exams = pathExams(FINAL);
  assert.equal(exams.length, 15);
  const ids = exams.flatMap((e) => e.questions.map((q) => q.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, FINAL.filter((q) => q.type === "mc").length);
  for (const e of exams) assert.ok(e.questions.length >= 6 && e.questions.every((q) => q.module === e.module), e.id);
});

test("pass chance: passes add, fails subtract, clamped to 0-100", () => {
  const ids = pathExams(FINAL).map((e) => e.id);
  assert.equal(passChance({}, ids, null), 0);
  assert.equal(passChance({ [ids[0]]: { passed: true }, [ids[1]]: { passed: true }, [ids[2]]: { passed: false } }, ids, null), 9);
  assert.equal(passChance({ [ids[0]]: { passed: false } }, ids, null), 0);
  const all = Object.fromEntries(ids.map((id) => [id, { passed: true }]));
  assert.equal(passChance(all, ids, { passed: true }), 100);
});

test("every Cascade 'Test your knowledge' question is in a bank (54 unique, Modules 4-9)", () => {
  const tyk = [...QUESTIONS, ...FINAL].filter((q) => q.tyk);
  assert.ok(tyk.length >= 54);
  for (const m of [4, 5, 6, 7, 8, 9]) assert.ok(tyk.filter((q) => q.module === m).length >= 8, `module ${m}`);
});
