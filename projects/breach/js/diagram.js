// Lesson diagrams. A lesson embeds one as a fenced block whose language is "diagram"
// and whose body is JSON:
//
//   { "type": "join", "kind": "inner" | "left" | "full", "on": "text of the ON rule",
//     "left":  { "name": "orders o",    "cols": ["order_id", "customer_id"], "key": 1, "rows": [[101, 1], …] },
//     "right": { "name": "customers c", "cols": ["customer_id", "last_name"], "key": 0, "rows": [[1, "Okafor"], …] },
//     "caption": "…" }
//   Draws both tables, a line for every pair of rows the rule matches, and the table the join returns.
//   Use null for a NULL cell. Keep it small: 2 columns and up to 5 rows a side reads well.
//   Optional: "label" replaces the "LEFT JOIN ON …" line (for merge(), $lookup, LATERAL…);
//   "using": true shows the key once in the result, as USING (k) and pandas on="k" do;
//   "perLeft": n keeps only the first n matches of each left row (a LATERAL … LIMIT n).
//
//   { "type": "chain", "nodes": ["customers", "orders", …], "links": ["one customer has many orders · customer_id", …], "caption": "…" }
//   Draws tables as a column of boxes with the relationship written on each connection.
//
//   { "type": "group", "name": "orders", "cols": […], "rows": […], "by": 1, "agg": { "fn": "COUNT"|"SUM"|"AVG"|"MIN"|"MAX", "col": 2 | null, "as": "total" }, "label": "GROUP BY status" }
//   Rows on the left, one line from each to its group's single result row on the right (computed).
//
//   { "type": "window", "cols": […], "rows": […in ORDER BY order…], "partition": 0 | null, "fn": "row_number"|"rank"|"running_sum"|"sum"|"avg"|"lag", "col": 2, "as": "rn", "label": "…OVER (…)" }
//   The same rows with one computed column added; partitions are coloured and ruled off.
//
//   { "type": "sequence", "actors": ["App", "Cache", "Database"], "steps": [ { "from": 0, "to": 1, "text": "GET product:7", "dashed": true, "tone": "bad" }, { "note": "5 minutes later", "at": 1 } ] }
//   Lifelines and arrows, top to bottom. A note with no "at" spans the width. Keep text under ~26 characters with 3 actors.
//
//   { "type": "tree", "root": [30, 60], "leaves": [[5, 12, 27], [30, 41, 55], [60, 72, 90]], "path": 1, "find": 41, "rowsLabel": "…" }
//   { "type": "points", "points": [{ "x": 0.2, "y": 0.8, "label": "tent" }], "query": { "x": 0.3, "y": 0.7, "label": "query" }, "k": 2, "axes": ["…", "…"] }
//   { "type": "stack", "top": "higher addresses", "rows": [{ "label": "return address", "size": "8 bytes", "note": "…", "tone": "bad", "mark": true }], "bottom": "…", "markLabel": "bytes written" }
//   { "type": "bytes", "strips": [{ "title": "…", "segments": [{ "label": "Ethernet", "value": "14 bytes", "sub": "offset 0", "w": 2, "tone": "accent" }] }] }
//   { "type": "tables", "items": [{ "name": "before", "cols": […], "rows": […], "hl": [1] }, { "arrow": "split into" }, { … }] }
//   Tones: "bad", "warn", "good", "accent", "dim".
//
//   Every diagram needs a "caption" that tells the reader what to notice. Don't put a double quote inside a
//   string value: lessons are JS template literals, so \" arrives as a bare quote and breaks the JSON.
//
// Everything is built with DOM calls (no HTML strings) and styled from css/diagram.css.
// This file and css/diagram.css are identical in Quarry and Breach: change both together.

const NS = "http://www.w3.org/2000/svg";
function s(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
}
function h(tag, cls, ...kids) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
}
const show = (v) => (v == null ? "NULL" : String(v));

/** Which rows a join pairs up, and what it returns. Pure: also used by the tests. */
export function joinModel(spec) {
  const { left: L, right: R } = spec, kind = spec.kind || "inner";
  if (!L || !R || !["inner", "left", "full"].includes(kind)) throw new Error("join diagram needs left, right and kind inner|left|full");
  for (const t of [L, R]) if (!t.rows.every((r) => r.length === t.cols.length) || !(t.key >= 0 && t.key < t.cols.length)) throw new Error(`join diagram: bad table ${t.name}`);
  // With "using", the right table's key column is not repeated in the result.
  const keepR = R.cols.map((_, c) => !(spec.using && c === R.key)), rightPart = (rr) => rr.filter((_, c) => keepR[c]);
  const cols = [...L.cols, ...R.cols.filter((_, c) => keepR[c])];
  const groups = new Map();           // key value -> colour index
  const pairs = [], result = [], leftHit = new Set(), rightHit = new Set();
  L.rows.forEach((lr, i) => {
    const k = lr[L.key];
    let js = k == null ? [] : R.rows.map((rr, j) => (rr[R.key] === k ? j : -1)).filter((j) => j >= 0);
    if (spec.perLeft) js = js.slice(0, spec.perLeft);
    for (const j of js) {
      if (!groups.has(k)) groups.set(k, groups.size % 4);
      pairs.push({ l: i, r: j, g: groups.get(k) });
      result.push({ g: groups.get(k), cells: [...lr, ...rightPart(R.rows[j])] });
      leftHit.add(i); rightHit.add(j);
    }
    if (!js.length && kind !== "inner") result.push({ g: -1, cells: [...lr, ...rightPart(R.cols.map(() => null))] });
  });
  if (kind === "full") R.rows.forEach((rr, j) => {
    if (!rightHit.has(j)) result.push({ g: -1, cells: [...L.cols.map((_, c) => (spec.using && c === L.key ? rr[R.key] : null)), ...rightPart(rr)] });
  });
  return { kind, cols, pairs, result, leftHit, rightHit, leftGroup: (i) => pairs.find((p) => p.l === i)?.g ?? -1, rightGroup: (j) => pairs.find((p) => p.r === j)?.g ?? -1 };
}

const CH = 6.7, PAD = 8, ROW = 24;      // 11px mono character width, cell padding, row height
function widths(cols, rows, total) {
  const need = cols.map((c, i) => Math.max(String(c).length, ...rows.map((r) => show(r[i]).length)) * CH + PAD * 2);
  const sum = need.reduce((a, b) => a + b, 0);
  return need.map((w) => (w * total) / sum);
}
/** One table at (x, y). Returns the y of each row's middle. `rowClass(i)` and `cellClass(i, c)` add state. */
function table(g, x, y, width, cols, rows, { rowClass = () => "", keyCol = -1, keyClass = () => "", stripe = () => -1 } = {}) {
  const w = widths(cols, rows, width), xs = w.map((_, i) => x + w.slice(0, i).reduce((a, b) => a + b, 0));
  g.append(s("rect", { x, y, width, height: ROW, class: "dg-head" }));
  cols.forEach((c, i) => g.append(s("text", { x: xs[i] + PAD, y: y + 16, class: "dg-th" }, String(c))));
  const mids = rows.map((r, n) => {
    const ry = y + ROW * (n + 1);
    if (keyCol >= 0 && keyClass(n)) g.append(s("rect", { x: xs[keyCol], y: ry, width: w[keyCol], height: ROW, class: `dg-key ${keyClass(n)}` }));
    if (stripe(n) >= 0) g.append(s("rect", { x, y: ry, width: 3, height: ROW, class: `dg-stripe dg-c${stripe(n)}` }));
    r.forEach((v, i) => g.append(s("text", { x: xs[i] + PAD, y: ry + 16, class: `dg-td ${v == null ? "dg-null" : ""} ${rowClass(n)}` }, show(v))));
    g.append(s("line", { x1: x, x2: x + width, y1: ry, y2: ry, class: "dg-rule" }));
    return ry + ROW / 2;
  });
  g.append(s("rect", { x, y, width, height: ROW * (rows.length + 1), class: "dg-frame" }));
  return mids;
}

function join(spec) {
  const m = joinModel(spec), { left: L, right: R } = spec;
  const W = 480, TW = 194, top = 20;
  const tablesH = top + ROW * (1 + Math.max(L.rows.length, R.rows.length));
  const resY = tablesH + 62, H = resY + ROW * (1 + m.result.length) + 2;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "dg-svg", role: "img", "aria-label": spec.caption || `${m.kind} join of ${L.name} and ${R.name}` });
  svg.append(s("text", { x: 0, y: 12, class: "dg-name" }, L.name), s("text", { x: W - TW, y: 12, class: "dg-name" }, R.name));
  const dimL = (i) => (m.leftHit.has(i) || m.kind !== "inner" ? "" : "dg-dim"), dimR = (j) => (m.rightHit.has(j) || m.kind === "full" ? "" : "dg-dim");
  const yl = table(svg, 0, top, TW, L.cols, L.rows, { rowClass: dimL, keyCol: L.key, keyClass: (i) => (m.leftHit.has(i) ? `dg-c${m.leftGroup(i)}` : ""), stripe: (i) => m.leftGroup(i) });
  const yr = table(svg, W - TW, top, TW, R.cols, R.rows, { rowClass: dimR, keyCol: R.key, keyClass: (j) => (m.rightHit.has(j) ? `dg-c${m.rightGroup(j)}` : ""), stripe: (j) => m.rightGroup(j) });
  for (const p of m.pairs) svg.append(s("path", { d: `M${TW} ${yl[p.l]} C ${TW + 46} ${yl[p.l]}, ${W - TW - 46} ${yr[p.r]}, ${W - TW} ${yr[p.r]}`, class: `dg-link dg-c${p.g}` }));
  L.rows.forEach((_, i) => { if (!m.leftHit.has(i)) svg.append(s("line", { x1: TW, x2: TW + 14, y1: yl[i], y2: yl[i], class: "dg-stub" }), s("text", { x: TW + 18, y: yl[i] + 4, class: "dg-note" }, "no match")); });
  // Unmatched right rows are only dimmed: a label there would sit under the lines.

  // The rule, an arrow, and what comes back.
  svg.append(s("text", { x: W / 2, y: tablesH + 22, class: "dg-on", "text-anchor": "middle" }, spec.label || `${{ inner: "INNER JOIN", left: "LEFT JOIN", full: "FULL JOIN" }[m.kind]}${spec.on ? "  ON " + spec.on : ""}`));
  svg.append(s("path", { d: `M${W / 2} ${tablesH + 30} V ${tablesH + 42} m -5 -6 l 5 6 l 5 -6`, class: "dg-arrow" }));
  svg.append(s("text", { x: 0, y: resY - 6, class: "dg-name" }, `result: ${m.result.length} row${m.result.length === 1 ? "" : "s"}`));
  table(svg, 0, resY, W, m.cols, m.result.map((r) => r.cells), { stripe: (n) => m.result[n].g });
  return svg;
}

function chain(spec) {
  const box = h("div", "dg-chain");
  spec.nodes.forEach((n, i) => {
    box.append(h("div", "dg-node", String(n)));
    if (i < spec.nodes.length - 1) box.append(h("div", "dg-edge", h("span", "dg-edge-line"), h("span", "dg-edge-text", String(spec.links?.[i] ?? ""))));
  });
  return box;
}

/* ── group: rows collapsing into one row per group ── */
const AGG = {
  COUNT: (v) => v.length, SUM: (v) => v.reduce((a, b) => a + b, 0), MIN: (v) => Math.min(...v), MAX: (v) => Math.max(...v),
  AVG: (v) => Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100,
};
/** Pure. { groupOf: [group index per row], result: [[by value, aggregate], …], cols } */
export function groupModel(spec) {
  const fn = AGG[spec.agg?.fn];
  if (!fn || !(spec.by >= 0 && spec.by < spec.cols.length) || !spec.rows.every((r) => r.length === spec.cols.length)) throw new Error("group diagram needs cols, rows, by and agg.fn");
  const keys = [], groupOf = spec.rows.map((r) => { let g = keys.indexOf(r[spec.by]); if (g < 0) g = keys.push(r[spec.by]) - 1; return g; });
  const result = keys.map((k, g) => {
    const vals = spec.rows.filter((_, n) => groupOf[n] === g).map((r) => (spec.agg.col == null ? 1 : r[spec.agg.col])).filter((v) => v != null);
    return [k, Math.round(fn(vals) * 100) / 100];
  });
  return { groupOf, result, cols: [spec.cols[spec.by], spec.agg.as || spec.agg.fn.toLowerCase()] };
}
function group(spec) {
  const m = groupModel(spec), W = 480, LW = 250, RW = 160, top = 20;
  const H = top + ROW * (1 + spec.rows.length) + 30;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "dg-svg", role: "img", "aria-label": spec.caption || "grouping rows" });
  svg.append(s("text", { x: 0, y: 12, class: "dg-name" }, spec.name || "rows"), s("text", { x: W - RW, y: 12, class: "dg-name" }, "one row per group"));
  const yl = table(svg, 0, top, LW, spec.cols, spec.rows, { stripe: (n) => m.groupOf[n] % 4, keyCol: spec.by, keyClass: (n) => `dg-c${m.groupOf[n] % 4}` });
  const yr = table(svg, W - RW, top, RW, m.cols, m.result, { stripe: (n) => n % 4 });
  spec.rows.forEach((_, n) => svg.append(s("path", { d: `M${LW} ${yl[n]} C ${LW + 34} ${yl[n]}, ${W - RW - 34} ${yr[m.groupOf[n]]}, ${W - RW} ${yr[m.groupOf[n]]}`, class: `dg-link dg-c${m.groupOf[n] % 4}` })));
  svg.append(s("text", { x: W / 2, y: H - 8, class: "dg-on", "text-anchor": "middle" }, spec.label || `GROUP BY ${spec.cols[spec.by]}`));
  return svg;
}

/* ── window: every row kept, one computed column added ── */
/** Pure. The value of the new column for each row; rows must already be in ORDER BY order. */
export function windowModel(spec) {
  const part = (r) => (spec.partition == null ? "" : r[spec.partition]), seen = new Map(), out = [];
  if (!["row_number", "rank", "running_sum", "sum", "avg", "lag"].includes(spec.fn) || !spec.rows.every((r) => r.length === spec.cols.length)) throw new Error("window diagram needs cols, rows and fn");
  spec.rows.forEach((r, n) => {
    const p = part(r), st = seen.get(p) || { n: 0, sum: 0, rank: 0, last: undefined, prev: null }, v = spec.col == null ? null : r[spec.col];
    st.n++; st.sum += Number(v) || 0;
    if (v !== st.last) { st.rank = st.n; }
    const all = spec.rows.filter((x) => part(x) === p).map((x) => Number(x[spec.col]) || 0), total = all.reduce((a, b) => a + b, 0);
    out[n] = { row_number: st.n, rank: st.rank, running_sum: Math.round(st.sum * 100) / 100, sum: Math.round(total * 100) / 100, avg: Math.round((total / all.length) * 100) / 100, lag: st.prev }[spec.fn];
    st.last = v; st.prev = v; seen.set(p, st);
  });
  return out;
}
function windowFn(spec) {
  const vals = windowModel(spec), W = 480, top = 22, parts = [];
  const pOf = spec.rows.map((r) => { const k = spec.partition == null ? "" : r[spec.partition]; let g = parts.indexOf(k); if (g < 0) g = parts.push(k) - 1; return g; });
  const H = top + ROW * (1 + spec.rows.length) + 2, cols = [...spec.cols, spec.as || spec.fn];
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "dg-svg", role: "img", "aria-label": spec.caption || "window function" });
  svg.append(s("text", { x: 0, y: 13, class: "dg-on" }, spec.label || `${spec.fn}() OVER (…)`));
  table(svg, 0, top, W, cols, spec.rows.map((r, n) => [...r, vals[n]]), { stripe: (n) => pOf[n] % 4, keyCol: cols.length - 1, keyClass: (n) => `dg-c${pOf[n] % 4}` });
  spec.rows.forEach((_, n) => { if (n && pOf[n] !== pOf[n - 1]) svg.append(s("line", { x1: 0, x2: W, y1: top + ROW * (n + 1), y2: top + ROW * (n + 1), class: "dg-part" })); });
  return svg;
}

/* ── sequence: who sends what to whom, top to bottom ── */
function sequence(spec) {
  const W = 480, n = spec.actors.length, x = (i) => (W * (i + 0.5)) / n, bw = Math.min(130, W / n - 14), STEP = 34, top = 44;
  const H = top + STEP * spec.steps.length + 4;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "dg-svg", role: "img", "aria-label": spec.caption || "sequence of messages" });
  spec.actors.forEach((a, i) => svg.append(s("line", { x1: x(i), x2: x(i), y1: 24, y2: H, class: "dg-life" }), s("rect", { x: x(i) - bw / 2, y: 0, width: bw, height: 24, rx: 6, class: "dg-actor" }), s("text", { x: x(i), y: 16, class: "dg-th", "text-anchor": "middle" }, String(a))));
  spec.steps.forEach((st, k) => {
    const y = top + STEP * k + 14, tone = st.tone ? ` dg-t-${st.tone}` : "";
    if (st.note != null || st.from === st.to) {
      const at = st.at ?? st.from, text = st.note ?? st.text, w = at == null ? W : Math.min(W, Math.max(60, String(text).length * 6.4 + 18)), cx = at == null ? W / 2 : Math.min(W - w / 2, Math.max(w / 2, x(at)));
      svg.append(s("rect", { x: cx - w / 2, y: y - 15, width: w, height: 22, rx: 5, class: `dg-seq-note${tone}` }), s("text", { x: cx, y, class: `dg-seq-text${tone}`, "text-anchor": "middle" }, String(text)));
      return;
    }
    const a = x(st.from), b = x(st.to), d = b > a ? 1 : -1;
    svg.append(s("text", { x: (a + b) / 2, y: y - 7, class: `dg-seq-text${tone}`, "text-anchor": "middle" }, String(st.text)));
    svg.append(s("path", { d: `M${a} ${y} H ${b} m ${-7 * d} -4 l ${7 * d} 4 l ${-7 * d} 4`, class: `dg-msg${st.dashed ? " dg-dashed" : ""}${tone}` }));
  });
  return svg;
}

/* ── tree: an index, as a root that points at sorted leaves ── */
function tree(spec) {
  const W = 480, n = spec.leaves.length, gap = 10, lw = (W - gap * (n - 1)) / n, rw = Math.max(90, spec.root.length * 52), H = 112 + (spec.rowsLabel ? 22 : 0);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "dg-svg", role: "img", "aria-label": spec.caption || "index tree" });
  const rx = (W - rw) / 2;
  spec.leaves.forEach((leaf, i) => {
    const lx = i * (lw + gap), on = i === spec.path;
    svg.append(s("path", { d: `M${rx + (rw * (i + 0.5)) / n} 26 C ${rx + (rw * (i + 0.5)) / n} 52, ${lx + lw / 2} 46, ${lx + lw / 2} 72`, class: `dg-link ${on ? "dg-c0" : "dg-off"}` }));
    svg.append(s("rect", { x: lx, y: 72, width: lw, height: 26, rx: 5, class: `dg-leaf${on ? " dg-on-leaf" : ""}` }));
    leaf.forEach((k, j) => {
      const kx = lx + (lw * (j + 0.5)) / leaf.length;
      if (on && k === spec.find) svg.append(s("rect", { x: kx - 16, y: 76, width: 32, height: 18, rx: 4, class: "dg-key dg-c0 dg-found" }));
      svg.append(s("text", { x: kx, y: 89, class: `dg-td${on ? "" : " dg-dim"}`, "text-anchor": "middle" }, String(k)));
    });
  });
  svg.append(s("rect", { x: rx, y: 0, width: rw, height: 26, rx: 5, class: "dg-leaf dg-on-leaf" }));
  spec.root.forEach((k, j) => svg.append(s("text", { x: rx + (rw * (j + 0.5)) / spec.root.length, y: 17, class: "dg-th", "text-anchor": "middle" }, String(k))));
  if (spec.rowsLabel) svg.append(s("text", { x: W / 2, y: H - 4, class: "dg-note", "text-anchor": "middle" }, String(spec.rowsLabel)));
  return svg;
}

/* ── points: vectors as dots, with the query's nearest neighbours joined to it ── */
export function nearest(spec) {
  const d = (p) => Math.hypot(p.x - spec.query.x, p.y - spec.query.y);
  return spec.points.map((p, i) => [d(p), i]).sort((a, b) => a[0] - b[0]).slice(0, spec.k || 1).map((p) => p[1]);
}
function points(spec) {
  const W = 480, H = 250, m = 26, px = (v) => m + v * (W - 2 * m), py = (v) => H - m - v * (H - 2 * m), near = new Set(nearest(spec));
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "dg-svg", role: "img", "aria-label": spec.caption || "points in a vector space" });
  svg.append(s("rect", { x: 0.5, y: 0.5, width: W - 1, height: H - 1, class: "dg-frame" }));
  if (spec.axes) svg.append(s("text", { x: W - 8, y: H - 8, class: "dg-note", "text-anchor": "end" }, `${spec.axes[0]} →`), s("text", { x: 8, y: 14, class: "dg-note" }, `↑ ${spec.axes[1]}`));
  spec.points.forEach((p, i) => { if (near.has(i)) svg.append(s("line", { x1: px(spec.query.x), y1: py(spec.query.y), x2: px(p.x), y2: py(p.y), class: "dg-ray" })); });
  spec.points.forEach((p, i) => svg.append(s("circle", { cx: px(p.x), cy: py(p.y), r: 5, class: near.has(i) ? "dg-pt dg-near" : "dg-pt" }), s("text", { x: px(p.x) + 9, y: py(p.y) + 4, class: near.has(i) ? "dg-td" : "dg-td dg-dim" }, String(p.label))));
  svg.append(s("circle", { cx: px(spec.query.x), cy: py(spec.query.y), r: 6.5, class: "dg-pt dg-query" }), s("text", { x: px(spec.query.x) + 11, y: py(spec.query.y) + 4, class: "dg-on" }, String(spec.query.label || "query")));
  return svg;
}

/* ── HTML diagrams: memory layout, byte strips, before/after tables ── */
function stack(spec) {
  const box = h("div", "dg-stack");
  if (spec.top) box.append(h("div", "dg-stack-end", String(spec.top)));
  for (const r of spec.rows) box.append(h("div", `dg-cell${r.tone ? " dg-t-" + r.tone : ""}${r.mark ? " dg-mark" : ""}`, h("span", "dg-cell-label", String(r.label)), r.note ? h("span", "dg-cell-note", String(r.note)) : null, r.size != null ? h("span", "dg-cell-size", String(r.size)) : null));
  if (spec.bottom) box.append(h("div", "dg-stack-end", String(spec.bottom)));
  if (spec.markLabel) box.append(h("div", "dg-mark-key", h("i", ""), String(spec.markLabel)));
  return box;
}
function bytes(spec) {
  const box = h("div", "dg-strips");
  for (const st of spec.strips) {
    const row = h("div", "dg-strip");
    for (const g of st.segments) {
      const seg = h("div", `dg-seg${g.tone ? " dg-t-" + g.tone : ""}`, g.label != null ? h("span", "dg-seg-label", String(g.label)) : null, g.value != null ? h("span", "dg-seg-value", String(g.value)) : null, g.sub != null ? h("span", "dg-seg-sub", String(g.sub)) : null);
      seg.style.flexGrow = String(g.w || 1);
      row.append(seg);
    }
    box.append(h("div", "dg-strip-wrap", st.title ? h("div", "dg-strip-title", String(st.title)) : null, row));
  }
  return box;
}
function tables(spec) {
  const box = h("div", "dg-tables");
  for (const it of spec.items) {
    if (it.arrow != null) { box.append(h("div", "dg-then", String(it.arrow))); continue; }
    const t = h("table", "dg-table"), hl = new Set(it.hl || []);
    t.append(h("tr", "", it.cols.map((c, i) => h("th", hl.has(i) ? "dg-hl" : "", String(c)))));
    for (const r of it.rows) t.append(h("tr", "", r.map((v, i) => h("td", `${hl.has(i) ? "dg-hl" : ""}${v == null ? " dg-null" : ""}`, show(v)))));
    box.append(h("div", "dg-table-wrap", it.name ? h("div", "dg-strip-title", String(it.name)) : null, h("div", "dg-table-scroll", t)));
  }
  return box;
}

const TYPES = { join, chain, group, window: windowFn, sequence, tree, points, stack, bytes, tables };
const need = (ok, msg) => { if (!ok) throw new Error(msg); };
/** Structural check of a spec. Pure: this is what the tests run on every diagram in the lessons. */
export function validate(spec) {
  need(spec && TYPES[spec.type], `unknown diagram type "${spec && spec.type}"`);
  need(typeof spec.caption === "string" && spec.caption.length > 20, "every diagram needs a caption that says what to notice");
  const t = spec.type, arr = Array.isArray;
  if (t === "join") need(joinModel(spec).result.length, "join returns nothing");
  if (t === "chain") need(arr(spec.nodes) && spec.nodes.length > 1 && arr(spec.links) && spec.links.length === spec.nodes.length - 1, "chain needs n nodes and n-1 links");
  if (t === "group") need(groupModel(spec).result.length > 1, "group needs at least two groups");
  if (t === "window") need(windowModel(spec).length === spec.rows.length, "window needs rows");
  if (t === "sequence") { need(arr(spec.actors) && spec.actors.length >= 2 && spec.actors.length <= 4 && arr(spec.steps) && spec.steps.length, "sequence needs 2-4 actors and steps"); for (const st of spec.steps) { need(String(st.note ?? st.text).length <= 70, `sequence text too long to fit: "${st.note ?? st.text}"`); need(st.note != null || (st.from >= 0 && st.from < spec.actors.length && st.to >= 0 && st.to < spec.actors.length && st.text), "sequence step needs from, to, text (or note)"); } }
  if (t === "tree") need(arr(spec.root) && arr(spec.leaves) && spec.leaves.length >= 2 && spec.leaves.length <= 4 && spec.path >= 0 && spec.path < spec.leaves.length, "tree needs root, 2-4 leaves and path");
  if (t === "points") need(arr(spec.points) && spec.points.length > 1 && spec.query && [...spec.points, spec.query].every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1), "points need x and y between 0 and 1, and a query");
  if (t === "stack") need(arr(spec.rows) && spec.rows.length > 1 && spec.rows.every((r) => r.label), "stack needs labelled rows");
  if (t === "bytes") need(arr(spec.strips) && spec.strips.length && spec.strips.every((st) => arr(st.segments) && st.segments.length), "bytes needs strips with segments");
  if (t === "tables") need(arr(spec.items) && spec.items.some((it) => it.cols) && spec.items.every((it) => it.arrow != null || (arr(it.cols) && it.rows.every((r) => r.length === it.cols.length))), "tables needs items with cols and rows");
  return spec;
}

/** Build the diagram for one fenced block. Throws on a malformed spec (the caller shows the text instead). */
export function diagram(source) {
  const spec = validate(JSON.parse(source));
  const body = TYPES[spec.type](spec);
  // Drawings sit in a box that scrolls sideways on a phone, where shrinking them to fit would make the text unreadable.
  return h("figure", "dg", body.tagName === "svg" ? h("div", "dg-scroll", body) : body, h("figcaption", "", spec.caption));
}
