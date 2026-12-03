// Animated join demo for the study guide (Module 6.5). The same two tiny tables are joined with J1-J4, one step
// at a time, so the amount of work each method does is visible. Each algorithm is turned into a list of
// snapshots; the player just renders snapshot i.
(() => {
  const root = document.getElementById("join-demo");
  if (!root) return;

  const P = [4, 1, 3, 4, 2, 5].map((c, i) => ({ id: `P${i + 1}`, c })); // purchases (outer), by customer_id
  const C = [3, 1, 5, 2, 4].map((c) => ({ id: `C${c}`, c })); // customers (inner), stored unsorted
  const byC = (a, b) => a.c - b.c || a.id.localeCompare(b.id);

  const ALGOS = {
    J1: {
      name: "Nested-loop",
      idea: "For every purchase, read through the whole customer table looking for its partner.",
      steps() {
        const s = [{ cap: "Start: take the first purchase (outer table) and scan every customer (inner table)." }];
        for (const p of P) for (const c of C) s.push({ o: p.id, n: c.id, cell: [p.id, c.id], m: p.c === c.c, cmp: 1,
          cap: `${p.id} wants customer ${p.c}. Compare with ${c.id}: ${p.c === c.c ? "match ✓" : "no"}` });
        s.push({ cap: `Done. ${P.length} purchases × ${C.length} customers = ${P.length * C.length} comparisons: every cell of the grid. On big tables this is the slowest method (30,500 block accesses in the course example).` });
        return s;
      },
    },
    J2: {
      name: "Index nested-loop",
      idea: "An index on customer_id works like a book's index: look the value up and jump straight to the row.",
      steps() {
        const s = [{ cap: "The customer table has an index on customer_id (middle). It is sorted and points to each row." }];
        for (const p of P) {
          const c = C.find((x) => x.c === p.c);
          s.push({ o: p.id, key: p.c, cap: `${p.id} wants customer ${p.c}. Look up ${p.c} in the index…` });
          s.push({ o: p.id, n: c.id, key: p.c, m: true, cmp: 1, cap: `…the index points straight to ${c.id}. Match ✓ with no scan.` });
        }
        s.push({ cap: `Done. ${P.length} index lookups instead of ${P.length * C.length} comparisons. Needs an index on the inner table's join column.` });
        return s;
      },
    },
    J3: {
      name: "Sort-merge",
      idea: "Sort both tables by customer_id, then walk down both lists together like merging two sorted piles.",
      steps() {
        const s = [{ cap: "Tables as stored: not in customer_id order." }, { sorted: true, cap: "Step 1: sort both tables by customer_id (costly if they are not sorted already)." }];
        const sp = [...P].sort(byC);
        const sc = [...C].sort(byC);
        let a = 0;
        let b = 0;
        while (a < sp.length && b < sc.length) {
          const p = sp[a];
          const c = sc[b];
          const m = p.c === c.c;
          s.push({ sorted: true, o: p.id, n: c.id, cell: [p.id, c.id], m, cmp: 1,
            cap: m ? `${p.id} (${p.c}) = ${c.id} (${c.c}): match ✓. Move down the purchases.`
              : p.c < c.c ? `${p.id} (${p.c}) < ${c.id} (${c.c}): move down the purchases.` : `${p.id} (${p.c}) > ${c.id} (${c.c}): move down the customers.` });
          if (m || p.c < c.c) a++;
          else b++;
        }
        s.push({ sorted: true, cap: "Done. Each list was walked once, never backwards: few comparisons, but only after paying for the sort." });
        return s;
      },
    },
    J4: {
      name: "Partition-hash",
      idea: "Put every row into a bucket with the same hash function (customer_id mod 3), then compare only rows in the same bucket.",
      steps() {
        const s = [{ buckets: [[], [], []], cap: "Hash function: customer_id mod 3. Matching values always land in the same bucket." }];
        const bk = [[], [], []];
        for (const r of [...P, ...C]) {
          bk[r.c % 3].push(r.id);
          s.push({ buckets: bk.map((x) => [...x]), [r.id[0] === "P" ? "o" : "n"]: r.id,
            cap: `${r.id}: customer ${r.c} mod 3 = ${r.c % 3} → bucket ${r.c % 3}` });
        }
        for (let b = 0; b < 3; b++) {
          for (const p of P.filter((x) => x.c % 3 === b)) for (const c of C.filter((x) => x.c % 3 === b)) {
            s.push({ buckets: bk, bucket: b, o: p.id, n: c.id, cell: [p.id, c.id], m: p.c === c.c, cmp: 1,
              cap: `Bucket ${b} only: ${p.id} (${p.c}) vs ${c.id} (${c.c}): ${p.c === c.c ? "match ✓" : "no"}` });
          }
        }
        s.push({ buckets: bk, cap: "Done. Rows were never compared across buckets, so most of the grid stayed empty. Best for large unsorted tables (8,539 block accesses vs 30,500 for J1)." });
        return s;
      },
    },
  };

  let algo = "J1";
  let steps = [];
  let i = 0;
  let timer = null;

  const chip = (r, st, extra = "") => `<span class="jd-chip ${r.id[0] === "P" ? "p" : "c"} ${st.o === r.id || st.n === r.id ? (st.m ? "match" : "active") : ""} ${extra}">${r.id}<small>${r.id[0] === "P" ? ` · cust ${r.c}` : ""}</small></span>`;

  function center(st, upto) {
    if (algo === "J2") {
      return `<div class="jd-index"><h4>Index on customer_id</h4>${[...C].sort(byC).map((c) =>
        `<div class="${st.key === c.c ? "hit" : ""}"><b>${c.c}</b> → ${c.id}</div>`).join("")}</div>`;
    }
    if (algo === "J4" && st.buckets) {
      return `<div class="jd-buckets">${st.buckets.map((ids, b) => `
        <div class="jd-bucket ${st.bucket === b ? "on" : ""}"><h4>Bucket ${b}</h4>
          ${ids.map((id) => chip([...P, ...C].find((r) => r.id === id), st)).join("")}</div>`).join("")}</div>${grid(upto)}`;
    }
    return grid(upto);
  }

  // Comparison grid: one cell per (purchase, customer) pair; filled = compared, green = match.
  function grid(upto) {
    const done = new Map();
    for (const st of steps.slice(0, upto + 1)) if (st.cell) done.set(st.cell.join(), st.m ? "m" : "x");
    const cur = steps[upto].cell?.join();
    return `<div class="jd-grid" style="--cols: ${C.length}" aria-label="Comparison grid">
      <span></span>${C.map((c) => `<span class="h">${c.id}</span>`).join("")}
      ${P.map((p) => `<span class="h">${p.id}</span>${C.map((c) => {
        const k = [p.id, c.id].join();
        return `<span class="cell ${done.get(k) || ""} ${k === cur ? "cur" : ""}"></span>`;
      }).join("")}`).join("")}
    </div><p class="jd-legend"><span class="cell x"></span> compared <span class="cell m"></span> match <span class="cell"></span> never compared</p>`;
  }

  function render() {
    const st = steps[i];
    const cmp = steps.slice(0, i + 1).reduce((n, x) => n + (x.cmp || 0), 0);
    const matches = steps.slice(0, i + 1).filter((x) => x.m).map((x) => `${x.o}↔${x.n}`);
    const outer = st.sorted ? [...P].sort(byC) : P;
    const inner = st.sorted ? [...C].sort(byC) : C;
    root.querySelector(".jd-stage").innerHTML = `
      <div class="jd-col"><h4>Purchases (outer)</h4>${outer.map((r) => chip(r, st)).join("")}</div>
      <div class="jd-mid">${center(st, i)}</div>
      <div class="jd-col"><h4>Customers (inner)</h4>${inner.map((r) => chip(r, st)).join("")}</div>`;
    root.querySelector(".jd-cap").textContent = st.cap;
    root.querySelector(".jd-count").innerHTML = `Step ${i + 1} / ${steps.length} · <strong>${cmp}</strong> ${algo === "J2" ? "lookups" : "comparisons"}`;
    root.querySelector(".jd-matches").textContent = matches.length ? `Matches: ${matches.join("  ")}` : "Matches: none yet";
    root.querySelector('[data-j="prev"]').disabled = i === 0;
    root.querySelector('[data-j="next"]').disabled = i === steps.length - 1;
    root.querySelector('[data-j="play"]').textContent = timer ? "⏸ Pause" : i === steps.length - 1 ? "↺ Replay" : "▶ Play";
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  function pick(k) {
    stop();
    algo = k;
    steps = ALGOS[k].steps();
    i = 0;
    root.querySelectorAll("[data-algo]").forEach((b) => b.setAttribute("aria-selected", b.dataset.algo === k));
    root.querySelector(".jd-idea").innerHTML = `<strong>${k} · ${ALGOS[k].name}:</strong> ${ALGOS[k].idea}`;
    render();
  }

  root.innerHTML = `
    <div class="jd-tabs" role="tablist">${Object.keys(ALGOS).map((k) =>
      `<button type="button" role="tab" data-algo="${k}">${k} · ${ALGOS[k].name}</button>`).join("")}</div>
    <p class="jd-idea"></p>
    <div class="jd-stage"></div>
    <p class="jd-cap" aria-live="polite"></p>
    <div class="jd-controls">
      <button type="button" data-j="prev">◀ Back</button>
      <button type="button" class="primary" data-j="play">▶ Play</button>
      <button type="button" data-j="next">Next ▶</button>
      <span class="jd-count muted small"></span>
    </div>
    <p class="jd-matches small"></p>`;

  root.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.algo) return pick(t.dataset.algo);
    const a = t.dataset.j;
    if (a === "prev" || a === "next") {
      stop();
      i = Math.max(0, Math.min(steps.length - 1, i + (a === "next" ? 1 : -1)));
    } else if (a === "play") {
      if (timer) stop();
      else {
        if (i === steps.length - 1) i = 0;
        timer = setInterval(() => {
          if (i < steps.length - 1) i++;
          if (i === steps.length - 1) stop();
          render();
        }, 900);
      }
    }
    render();
  });

  pick("J1");
})();
