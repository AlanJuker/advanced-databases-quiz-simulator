# Advanced Databases Quiz Simulator

A practice simulator for **Advanced Databases (MCAI 510)**: the **final exam** (Modules 5–9) plus a Final boss over all modules and the earlier midterm quizzes (Modules 1–4). Questions are never picked at random: every attempt continues through the bank, is scored, and comes with explanations.

**Live:** https://alanjuker.github.io/advanced-databases-quiz-simulator/ · **Study guide (Modules 1–9):** https://alanjuker.github.io/advanced-databases-quiz-simulator/study.html

## Final exam (Week 10)

| Quiz | What you get |
| --- | --- |
| **Final exam** | 12 multiple choice + 3 written responses from Modules 5–9, 30-minute countdown that submits by itself, 30 marks |
| **Quick quiz** | 6 multiple-choice questions from Modules 5–9, no timer |
| **Final: multiple choice** | 12 multiple-choice questions from Modules 5–9, no timer |
| **Quick open** | 3 written-response questions from Modules 5–9, no timer |
| **Multiple-choice marathon** | all 142 final multiple-choice questions in a random order; afterwards, retry only the ones you got wrong until the score reaches 100% |
| **Final boss** | every multiple-choice question from Modules 1–9 (330) in a random order, with the same retry rounds |
| **Written marathon** | all 21 written questions in a random order, graded with the 6-point checklist; retry the ones without full marks |

- **Path** (`path.html`): Modules 5 to 9, each split into three multiple-choice exams with no shared questions, 70% to pass. Every exam shows ✓ or ✗ for its latest try, a centered meter estimates your chance to pass (pass +6, fail −3, marathon +10), the multiple-choice marathon closes the path, and below it a mistakes quiz with every question whose latest answer was wrong. The tab is marked *New* until the first visit.
- **Options:** *Instant feedback* (on by default) shows right/wrong and the explanation as soon as you pick an answer, and a *Show model answer* button on written questions. *No time limit* turns the Final exam countdown into a clock that counts up.
- **Marathon retries:** the questions you got wrong (unanswered counts as wrong) are saved, the end screen offers a retry round with only those, and the Marathon score in *Your attempts* updates to the latest result. The start screen offers the retry again if you close the page.
- **Marks:** 1 per multiple-choice question and 6 per written question, 1 per checklist point, which adds up to the announced 30 marks. The 1/6 split is inferred from the professor's fast-grading checklists (1 mark per required element).
- **Written questions** use the professor's format: a scenario, a *Required response* and an *Answer format* (one SQL block or one to three sentences). Your first final exam includes the three sample questions shown in class (recovery with a checkpoint, GRANT/REVOKE for `data_analyst`, the four largest farmers_market purchases), marked *Professor's sample*.
- **Cascade "Test your knowledge":** every question from the Module 4–9 end-of-module quizzes is in the banks, marked with a *Cascade: Test your knowledge* badge.
- **Bank (`final-bank.js`):** 163 questions: 142 multiple choice and 21 written, from the Cascade readings and the Module 5, 6, 7 and 9 in-class activities.

| Module | Topics |
| --- | --- |
| 5 · SQL & relational algebra | SELECT/FROM/WHERE, LIKE, calculated columns, ROUND, aliases, INNER vs LEFT JOIN, Cartesian products, UNION vs UNION ALL, selection/projection/join/union |
| 6 · Query processing & optimization | GROUP BY, HAVING vs WHERE, NOT EXISTS, scanning/parsing/validation, heuristic rules 1–6, query trees, J1–J4 join costs, EXPLAIN, selectivity |
| 7 · Big data & streaming | 5 Vs, OLTP vs OLAP, ETL/ELT, pipeline stages, pre-aggregated tables, Hadoop/Spark, PySpark, Delta tables, partitioning, windows and watermarks, batch vs stream |
| 8 · Cloud, distributed & security | Transparency, fragmentation, replication, allocation, shared-nothing, two-phase commit, CIA, GRANT/REVOKE, RBAC, least privilege, RLS, Supabase vs MongoDB |
| 9 · Transactions & recovery | ACID, transaction states, anomalies, serializability, 2PL and strict 2PL, deadlock, MVCC, WAL, UNDO/REDO, checkpoints, deferred vs immediate update, UNLOGGED tables, main-memory databases |

## Midterm review (Modules 1–4)

| Quiz | What you get |
| --- | --- |
| **Midterm quiz** | 12 multiple choice + 3 open questions |
| **Midterm quick quiz** | 6 multiple-choice questions only |
| **Midterm open quiz** | 3 open questions only |

| Module | Topics |
| --- | --- |
| 1 · Concepts & architectures | Database vs DBMS vs database system, metadata and catalog, DBMS characteristics, data models, schema vs instance, three-schema architecture, data independence, DDL/DML, interfaces, centralized/two-tier/three-tier/distributed/cloud, database types |
| 2 · Storage, buffers & indexing | Storage hierarchy, blocks and disk access cost, buffer pool, pin-count and dirty bit, LRU/FIFO/clock, records and file headers, heap/sorted/hashed files, primary/clustering/secondary indexes, RAID, NAS/SAN, storage tiering |
| 3 · Specialized data models | Hierarchical, active (triggers, ECA), temporal (valid/transaction time, bitemporal), spatial (range, nearest-neighbour, spatial join), multimedia, deductive (Datalog), plus the Module 3 in-class activities |
| 4 · Schema design & integrity | Relations, domains, atomic values, NULL meanings, superkeys/candidate/primary keys, constraint types, entity and referential integrity, restrict/cascade/set NULL, transactions, design-to-storage alignment, plus the Module 4 in-class activities |

## Study guide

`study.html` summarises all nine modules in plain English (Modules 5–9 end with a final-exam review and model written answers): the idea in one sentence, the key terms in tables, worked examples from the in-class activities, exam traps, self-check questions, a last-minute review of pairs that are easy to mix up, and model answers for likely open questions.

## How a quiz works

- **Style:** the questions test understanding, not memorisation. You identify the concept, pick the right model or design, or spot which rule a scenario breaks, and there are no calculations. Open questions ask one thing each and can be answered in 2–3 sentences.
- **Always different, never random:** each quiz takes the questions you have completed the fewest times, then the ones done longest ago, following a fixed walk through the bank that rotates through Modules 1–4. Nothing repeats until you have done every question, and two quizzes in a row never share a question.
- **Unfinished quizzes come back:** a quiz counts only once you submit it, so if you leave one unfinished, the next start gives you the same questions.
- **Order:** theory questions first, then scenario questions (a schema, some rows, a buffer state, a rule to interpret), then the open questions.
- **During the quiz:** a question navigator, flags, an elapsed-time clock, and keyboard shortcuts (`1`–`4` / `A`–`D` to answer, `←` `→` to move, `F` to flag).
- **Open answers:** after you submit, you see the model answer and a rubric. Points are pre-ticked by keyword matching, and you confirm or correct them. Each open answer earns partial credit.
- **Results:** your score against a 70% pass mark, a breakdown by module and question type, and a full review with explanations. Past attempts and which questions you have seen are saved in your browser, and the start screen shows how much of the bank you have covered.

Multiple-choice options are shuffled on every attempt, and a test checks that the correct option is never noticeably longer than the others.

## Run locally

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```bash
npm start          # python3 -m http.server 8000 → http://localhost:8000
```

## Tests

```bash
npm test           # node --test (Node 20+)
```

The tests check that the question bank is well formed, that each quiz type has the right number and order of questions, that selection is deterministic and an unfinished quiz repeats, that repeated quizzes walk through the whole bank and never repeat the previous quiz, that grading still matches after the options are shuffled, and that open answers get the right partial credit. CI runs them on every push.

## Project structure

```
index.html        quiz page
study.html        study guide
styles.css        light/dark theme, responsive layout
questions.js      Modules 1-4 question bank
final-bank.js     Modules 5-9 final exam bank
quiz.js           pure logic: selection, shuffling, scoring
app.js            UI: quiz picker → quiz → self-grading → results
test/             node:test suite
```

### Adding a question

Append an object to `QUESTIONS` in `questions.js`:

```js
{
  id: "m4-35", module: 4, type: "mc", kind: "theory",   // kind: "theory" | "code" (scenario to interpret)
  prompt: "…", code: "optional schema, rows or rule",
  options: ["correct", "distractor", "distractor", "distractor"],
  answer: 0,                                            // index into options
  explanation: "Why the answer is correct.",
}
```

Open questions use `type: "open"` with `modelAnswer` and `keyPoints: [{ text, keywords: [] }]`. Run `npm test` to validate the bank.

## Disclaimer

This is an unofficial study aid. The questions are written from the Cascade readings and in-class activities; apart from the three marked samples the professor showed in class, they are not the professor's actual exam.

## License

[MIT](LICENSE)
