// Browser smoke test for Practice. To run: copy index.html to e2e.html, add
//   <script type="module" src="test/e2e.js"></script>  after main.js, serve the repo and open it
// (headless: chrome --headless=new --virtual-time-budget=240000 --dump-dom URL). Delete e2e.html after.
// It checks the locked state, marks the covered lessons solved, then solves every practice problem
// through the real page and exercises the Practice page's tabs, filters and search. Report: <pre id="e2e">.
import { ALL } from "../js/challenges/index.js";
import { PRACTICE } from "../js/practice/index.js";
import { makeCtx } from "../js/flags.js";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(20); } return null; };
const log = [], errors = [];
const check = (name, cond) => log.push(`${cond ? "ok  " : "FAIL"} ${name}`);
window.addEventListener("error", (e) => errors.push(e.message));
window.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
const one = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const go = async (h) => { location.hash = h; await sleep(250); };
const stage = sessionStorage.getItem("e2e") || "0";

if (stage === "0") {
  localStorage.clear(); sessionStorage.setItem("e2e", "1"); location.reload(); await sleep(60000);
}
if (stage === "1") {
  await go("#/practice");
  check("opens on one track", all(".pnode").length < PRACTICE.length && all(".pnode").length > 0);
  one('.ptab[data-track="all"]').click();
  check("page lists every problem, all locked at first", all(".pnode").length === PRACTICE.length && all(".pnode.is-locked").length === PRACTICE.length);
  await go(`#/p/${PRACTICE[0].id}`);
  check("a locked problem doesn't open", !one(".answer") && /opens once you've solved/.test(one("main").textContent));
  // Mark the lessons solved (they have their own play-through) and reload so the store picks it up.
  const s = JSON.parse(localStorage.getItem("breach.v1"));
  for (const id of new Set(PRACTICE.map((p) => p.after))) s.solved[id] = { t: Date.now() };
  localStorage.setItem("breach.v1", JSON.stringify(s));
  sessionStorage.setItem("e2e", "2"); sessionStorage.setItem("e2e-log", JSON.stringify(log)); location.reload(); await sleep(60000);
}
log.push(...JSON.parse(sessionStorage.getItem("e2e-log") || "[]"));
const seed = JSON.parse(localStorage.getItem("breach.v1")).seed, score = one("[data-score]").textContent;
await go(`#/c/${PRACTICE[0].after}`);
check("a solved lesson links to its practice", !!one(".practice-nudge") && /Practice this/.test(one(".practice-nudge").textContent));
let solved = 0;
for (const p of PRACTICE) {
  await go(`#/p/${p.id}`);
  const input = await until(() => one(".answer"));
  if (!input) { check(`${p.id} opens`, false); continue; }
  const ctx = makeCtx(seed, p), answer = String(await p.solve(await p.setup(ctx), ctx));
  await sleep(150);
  input.value = "definitely wrong"; one("form.submit").requestSubmit(); await sleep(80);
  const rejected = !one(".solved-banner");
  input.value = answer; one("form.submit").requestSubmit();
  const ok = await until(() => one(".solved-banner"), 5000);
  if (ok && rejected) solved++; else check(`${p.id} solves through the page (rejected junk: ${rejected})`, false);
}
check(`all ${PRACTICE.length} practice problems solve through the page (${solved})`, solved === PRACTICE.length);
check("practice doesn't change the flag score", one("[data-score]").textContent === score);
await go("#/practice");
one('.ptab[data-track="all"]').click();
check("all tracks: everything solved", all(".pnode.is-done").length === PRACTICE.length);
one('.pfilter[data-show="todo"]').click();
check("To do filter is empty", all(".pnode").length === 0 && !!one(".pempty"));
one('.pfilter[data-show="all"]').click();
const s = one(".psearch"); s.value = "webhook"; s.dispatchEvent(new Event("input"));
check("search narrows the list", all(".pnode").length === 1);
s.value = ""; s.dispatchEvent(new Event("input"));
one('.ptab[data-track="db"]').click();
check("a track tab shows only that track", all(".pnode").length === PRACTICE.filter((p) => p.track === "db").length);
const d = one("details.ptrack"); const was = d.open; one("details.ptrack > summary").click(); await sleep(50);
check("sections collapse", d.open !== was);
await go("#/");
check("map still renders every lesson", all(".node").length >= ALL.length);
check("no page errors", errors.length === 0);
if (errors.length) log.push(...errors.map((e) => "ERR " + e));
sessionStorage.removeItem("e2e"); sessionStorage.removeItem("e2e-log");
document.body.append(Object.assign(document.createElement("pre"), { id: "e2e", textContent: log.join("\n") }));
