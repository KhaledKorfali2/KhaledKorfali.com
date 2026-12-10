// Browser smoke test. To run: copy index.html to e2e.html, add
//   <script type="module" src="test/e2e.js"></script>  after main.js, serve the repo and open it
// (headless: chrome --headless=new --virtual-time-budget=120000 --dump-dom URL). Delete e2e.html after.
// It: plays every
// challenge through the real UI and reports into <pre id="e2e">.
import { ALL } from "../js/challenges/index.js";
import { PRACTICE } from "../js/practice/index.js";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(20); } return null; };
const log = [];
const errors = [];
window.addEventListener("error", (e) => errors.push(e.message));
window.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
// Start from a clean slate: progress is read at module load, so clear and reload once.
if (localStorage.getItem("quarry.v1") && !sessionStorage.getItem("e2e")) { sessionStorage.setItem("e2e", "1"); localStorage.clear(); location.reload(); await sleep(60000); }
await sleep(300);
// Practice is locked until its lesson is solved.
{
  const p = PRACTICE[0], check = (name, cond) => log.push(`${cond ? "ok  " : "FAIL"} practice: ${name}`);
  location.hash = "#/practice"; await sleep(300);
  check("opens on one course", document.querySelector('.ptab[aria-selected="true"]').dataset.course === "mysql" && document.querySelectorAll(".node").length < PRACTICE.length);
  document.querySelector('.ptab[data-course="all"]').click();
  check("page lists every problem, all locked at first", document.querySelectorAll(".node").length === PRACTICE.length && document.querySelectorAll(".node.is-locked").length === PRACTICE.length);
  location.hash = `#/p/${p.id}`; await sleep(300);
  check("a locked problem doesn't open", !document.querySelector(".sq") && /opens once you've solved/.test(document.querySelector("main").textContent));
}
let nudges = 0;
for (const c of [...ALL, ...PRACTICE]) {
  if (c === PRACTICE[0]) {
    location.hash = "#/"; await sleep(200);
    log.push(`lessons done: score="${document.querySelector("[data-score]").textContent}" nudges=${nudges}`);
    location.hash = "#/practice"; await sleep(300);
    {
      const check = (name, cond) => log.push(`${cond ? "ok  " : "FAIL"} practice: ${name}`), n = () => document.querySelectorAll(".node").length;
      document.querySelector('.pfilter[data-show="locked"]').click();
      check("the Locked filter is empty once lessons are done", n() === 0 && !!document.querySelector(".pempty"));
      document.querySelector('.pfilter[data-show="todo"]').click();
      check("To do lists everything", n() === PRACTICE.length);
      const box = document.querySelector(".psearch"); box.value = "headlamp"; box.dispatchEvent(new Event("input"));
      check("search narrows the list", n() >= 1 && n() < 10);
      box.value = ""; box.dispatchEvent(new Event("input"));
      document.querySelector('.pfilter[data-show="all"]').click();
      const d = document.querySelector(".ptrack"); d.open = false; await sleep(50);
      check("collapsing a section is remembered", JSON.parse(localStorage.getItem("quarry.practiceView")).open[Object.keys(JSON.parse(localStorage.getItem("quarry.practiceView")).open)[0]] === false);
      d.open = true; await sleep(50);
    }
    log.push(`${document.querySelectorAll(".node.is-locked").length === 0 ? "ok  " : "FAIL"} practice: everything is open after the lessons`);
  }
  location.hash = `#/${c.practice ? "p" : "c"}/${c.id}`;
  const h1 = await until(() => { const h = document.querySelector(".brief h1"); return h && h.textContent === c.title ? h : null; });
  if (!h1) { log.push(`FAIL ${c.id}: page did not open (locked?)`); continue; }
  const sq = await until(() => document.querySelector(".sq") || (/failed to start/.test(document.querySelector(".ws-loading")?.textContent || "") ? "x" : null));
  if (sq === "x") { log.push(`FAIL ${c.id}: ${document.querySelector(".ws-loading").textContent}`); continue; }
  if (!sq) { log.push(`FAIL ${c.id}: console did not mount: ${document.querySelector(".ws-loading")?.textContent}`); continue; }
  const goalBefore = document.querySelector(".sq-goal").textContent.slice(0, 60);
  if (c.practice && document.querySelector(".sq-editor").value) { log.push(`FAIL ${c.id}: practice editor is not empty`); continue; }
  if (c.starter) await sq._console.run(c.starter);
  if (!document.querySelector(".reveal").hidden) { log.push(`FAIL ${c.id}: flag revealed by starter`); continue; }
  await sq._console.run(c.solution);
  if (c.mode === "find") {
    const flag = [...document.querySelectorAll(".sq-grid td, .sq-pre")].map((t) => t.textContent.match(/QUARRY\{[^}]+\}/)?.[0]).find(Boolean);
    document.querySelector(".answer").value = flag || "";
    document.querySelector("form.submit button").click();
  } else {
    const btn = await until(() => document.querySelector(".reveal:not([hidden]) button"), 1500);
    if (!btn) { log.push(`FAIL ${c.id}: no flag revealed. goal="${document.querySelector(".sq-goal").textContent.slice(0, 200)}" out="${document.querySelector(".sq-result").textContent.slice(0, 200)}"`); continue; }
    btn.click();
  }
  const ok = await until(() => !document.querySelector(".debrief").hidden, 1500);
  if (document.querySelector(".practice-nudge")) nudges++;
  log.push(`${ok ? "ok  " : "FAIL"} ${c.id} | ${goalBefore}`);
}
// The global "Blank editor" switch: lessons open empty, the Starter button still works, and switching back refills an empty editor.
{
  const c = ALL[1], sw = document.querySelector("[data-blank]"), check = (name, cond) => log.push(`${cond ? "ok  " : "FAIL"} blank-editor: ${name}`);
  const openIt = async () => { location.hash = "#/"; await sleep(100); localStorage.removeItem("quarry.drafts"); location.hash = `#/c/${c.id}`; await until(() => { const h = document.querySelector(".brief h1"); return h && h.textContent === c.title && document.querySelector(".sq-editor"); }); return document.querySelector(".sq-editor"); };
  let ed = await openIt();
  ed.value = c.starter; ed.dispatchEvent(new Event("input")); await sleep(500);
  check("starts off, editor holds the starter", sw.getAttribute("aria-pressed") === "false" && ed.value === c.starter);
  sw.click();
  check("switching on empties an untouched starter", sw.getAttribute("aria-pressed") === "true" && ed.value === "");
  check("the choice is saved", JSON.parse(localStorage.getItem("quarry.v1")).blankEditor === true);
  ed = await openIt();
  check("a lesson opens with an empty editor", ed.value === "");
  [...document.querySelectorAll(".sq-btn")].find((b) => b.textContent === "Starter").click();
  check("the Starter button still brings the starter back", ed.value === c.starter);
  ed.value = "SELECT 42;"; sw.click();
  check("switching off leaves typed work alone", ed.value === "SELECT 42;" && sw.getAttribute("aria-pressed") === "false");
  sw.click(); ed.value = ""; sw.click();
  check("switching off refills an empty editor", ed.value === c.starter);
}
location.hash = "#/reference"; await sleep(200);
const refLen = document.querySelector(".prose").textContent.length, tables = document.querySelectorAll(".md-table").length, codes = document.querySelectorAll("pre.code").length;
location.hash = "#/practice"; await sleep(300);
log.push(`practice page: done=${document.querySelectorAll(".node.is-done").length}/${PRACTICE.length} stats="${document.querySelector(".practice-stats").textContent.slice(0, 60)}"`);
location.hash = "#/"; await sleep(200);
log.push(`reference: ${refLen} chars, ${tables} tables, ${codes} code blocks; score="${document.querySelector("[data-score]").textContent}"; done nodes=${document.querySelectorAll(".node.is-done").length}; errors=${JSON.stringify(errors)}`);
const pre = document.createElement("pre"); pre.id = "e2e"; pre.textContent = "E2E-BEGIN\n" + log.join("\n") + "\nE2E-END"; document.body.append(pre);
