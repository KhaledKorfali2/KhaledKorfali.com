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
// Everything is built with DOM calls (no HTML strings) and styled from css/app.css (.dg…).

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

/** Build the diagram for one fenced block. Throws on a malformed spec (the caller shows the text instead). */
export function diagram(source) {
  const spec = JSON.parse(source);
  const body = spec.type === "join" ? join(spec) : spec.type === "chain" ? chain(spec) : null;
  if (!body) throw new Error(`unknown diagram type "${spec.type}"`);
  return h("figure", "dg", body, spec.caption ? h("figcaption", "", String(spec.caption)) : null);
}
