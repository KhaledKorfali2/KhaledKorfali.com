// Screens: the course map, a challenge, a guide.
import { UNITS, CHALLENGES, byId } from "./challenges.js";
import { REFS } from "./refs.js";
import { personalize, flagFor, hex8 } from "./core.js";
import { render, sections, esc } from "./md.js";
import * as store from "./store.js";

const main = document.getElementById("main");
const TOOLS = ["Terminal", "VS Code", "Neovim"];
const cache = new Map();

async function getText(path) {
  if (!cache.has(path)) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    cache.set(path, await res.text());
  }
  return cache.get(path);
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, 2600);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Copy failed: select the text and copy it by hand"); }
}

const expectedFlag = (ch) => flagFor(ch.slug, store.seed(), REFS[ch.id](store.seed()));
const langLabel = { python: "Python", c: "C" };

// Every item in course order, for previous / next links.
const ORDER = UNITS.flatMap((u) => u.items.map((i) => (i.id ? { href: `#/c/${i.id}`, title: i.title } : { href: `#/guide/${i.guide}`, title: i.title })));

function pager(href) {
  const at = ORDER.findIndex((o) => o.href === href);
  const prev = ORDER[at - 1], next = ORDER[at + 1];
  return `<nav class="pager" aria-label="Previous and next">
    ${prev ? `<a href="${prev.href}"><small>Previous</small>${esc(prev.title)}</a>` : "<span></span>"}
    ${next ? `<a class="next" href="${next.href}"><small>Next</small>${esc(next.title)}</a>` : "<span></span>"}</nav>`;
}

function updateTop(nav) {
  document.getElementById("top-progress").textContent = `${store.solvedCount()} / ${CHALLENGES.length} flags`;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}

// ── course map ──
function home() {
  const done = store.solvedCount();
  const next = CHALLENGES.find((c) => !store.isSolved(c.id));
  main.innerHTML = `<div class="page">
    <section class="hero">
      <p class="eyebrow">A hands-on debugging course</p>
      <h1>Fix the program. Get the flag.</h1>
      <p class="lede">Each challenge is a small broken program in Python or C. You download it, find the bug on your own machine with a real debugger, and fix it.
        A correct program prints a flag; paste it here to move on. Every step is shown three ways: in the terminal, in VS Code and in Neovim.</p>
      <div class="btn-row">
        ${next ? `<a class="btn btn-primary" href="${done ? `#/c/${next.id}` : "#/guide/setup-terminal"}">${done ? `Continue: ${esc(next.title)}` : "Start with setup"}</a>` : `<span class="btn btn-done">All ${CHALLENGES.length} flags captured</span>`}
        ${done ? "" : `<a class="btn" href="#/c/py-hello">Skip setup</a>`}
      </div>
      <div class="meter" role="img" aria-label="${done} of ${CHALLENGES.length} challenges solved"><i id="meter-fill"></i></div>
    </section>
    ${UNITS.map((u) => `<section class="unit">
      <div class="unit-head"><h2>${esc(u.title)}</h2><p>${esc(u.blurb)}</p></div>
      <div class="list">${u.items.map((it) => it.id
        ? `<a class="row${store.isSolved(it.id) ? " is-solved" : ""}" href="#/c/${it.id}">
            <span class="status" aria-hidden="true"></span>
            <span class="row-main"><b>${esc(it.title)}</b><small>${esc(it.skill)}</small></span>
            <span class="tag tag-${it.lang}">${langLabel[it.lang]}</span>
            <span class="row-time">${it.time} min</span>
            <span class="sr-only">${store.isSolved(it.id) ? "Solved" : "Not solved"}</span></a>`
        : `<a class="row is-guide" href="#/guide/${it.guide}">
            <span class="status" aria-hidden="true"></span>
            <span class="row-main"><b>${esc(it.title)}</b><small>Guide, no flag</small></span>
            <span class="tag">Guide</span><span class="row-time">${it.time} min</span></a>`).join("")}</div>
    </section>`).join("")}
    <section class="unit seed-card">
      <div class="unit-head"><h2>Your seed</h2>
        <p>Your programs and flags are generated from this number, so they are yours alone. It is stored in this browser. A file downloaded in another browser has a different seed, and its flag will not be accepted here.</p></div>
      <p><code>0x${hex8(store.seed())}</code></p>
      <button type="button" class="btn btn-small" id="reset">Reset progress and seed</button>
    </section>
  </div>`;
  // Set through the DOM: the page's policy blocks inline style attributes.
  document.getElementById("meter-fill").style.width = `${(done / CHALLENGES.length) * 100}%`;
  document.getElementById("reset").addEventListener("click", () => {
    if (confirm("Erase your progress and make a new seed? Programs you already downloaded will stop matching.")) { store.reset(); route(); }
  });
}

// ── a guide ──
async function guide(name) {
  const md = await getText(`content/${name}.md`);
  main.innerHTML = `<article class="page prose">${render(md)}${pager(`#/guide/${name}`)}</article>`;
}

// ── a challenge ──
async function challenge(id) {
  const ch = byId.get(id);
  if (!ch) return notFound();
  const [md, template] = await Promise.all([getText(`content/${id}.md`), getText(`programs/${ch.file}`)]);
  const doc = sections(md);
  const source = personalize(template, store.seed(), REFS[id](store.seed()));
  const hints = (doc.parts.Hints || "").split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
  const run = ch.lang === "c"
    ? `gcc -g -O0 -Wall -Wextra -o ${ch.file.replace(/\.c$/, "")} ${ch.file}\n./${ch.file.replace(/\.c$/, "")}`
    : `python3 ${ch.file}`;
  const numbered = source.split("\n").map((l, n) => `<span class="ln">${n + 1}</span>${esc(l) || " "}`).join("\n");

  main.innerHTML = `<article class="page">
    <header class="ch-head">
      <p class="eyebrow"><a href="#/">Course</a> / ${esc(UNITS.find((u) => u.id === ch.unit).title)}</p>
      <h1>${esc(doc.title)}</h1>
      <p class="ch-meta"><span class="tag tag-${ch.lang}">${langLabel[ch.lang]}</span><span>${esc(ch.skill)}</span><span>about ${ch.time} min</span>
        <span class="solved-badge" id="badge" ${store.isSolved(id) ? "" : "hidden"}>Solved</span></p>
    </header>
    <div class="prose">${render(doc.intro)}</div>

    <section class="card file-card" aria-labelledby="file-h">
      <div class="file-top">
        <div><h2 id="file-h">The program: <code>${esc(ch.file)}</code></h2><p>Your personal copy. Save it in your course folder.</p></div>
        <div class="btn-row"><button type="button" class="btn btn-primary" id="download">Download ${esc(ch.file)}</button>
          <button type="button" class="btn" id="copy-src">Copy source</button></div>
      </div>
      <div class="code" data-lang="run it"><button type="button" class="copy" data-copy>Copy</button><pre><code>${esc(run)}</code></pre></div>
      <details class="source"><summary>Read the source here</summary><pre class="numbered"><code>${numbered}</code></pre></details>
    </section>

    <section class="card" aria-labelledby="walk-h">
      <h2 id="walk-h">Walkthrough</h2>
      <div class="tabs" role="tablist" aria-label="Choose a tool">${TOOLS.map((t) =>
        `<button type="button" role="tab" id="tab-${t.replace(/\s/g, "")}" aria-selected="${t === store.tool()}" aria-controls="panel" tabindex="${t === store.tool() ? 0 : -1}" data-tool="${t}">${t}</button>`).join("")}</div>
      <div class="prose tab-panel" id="panel" role="tabpanel" tabindex="0"></div>
    </section>

    <section class="card" aria-labelledby="hints-h">
      <h2 id="hints-h">Hints</h2>
      <ol class="hints" id="hints"></ol>
      <button type="button" class="btn btn-small" id="more-hint"></button>
    </section>

    <section class="card flag-card" aria-labelledby="flag-h">
      <h2 id="flag-h">Submit the flag</h2>
      <p>Run your fixed program and paste the flag it prints.</p>
      <form id="flag-form" class="flag-form" autocomplete="off">
        <label class="sr-only" for="flag">Flag</label>
        <input id="flag" name="flag" type="text" spellcheck="false" autocapitalize="off" placeholder="BP{${esc(ch.slug)}_........}">
        <button class="btn btn-primary" type="submit">Check</button>
      </form>
      <p class="feedback" id="feedback" role="status" aria-live="polite"></p>
    </section>

    <section class="card" aria-labelledby="sol-h">
      <h2 id="sol-h">Solution</h2>
      <div id="solution"></div>
    </section>
    ${pager(`#/c/${id}`)}
  </article>`;

  const $ = (sel) => main.querySelector(sel);

  $("#download").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([source], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: ch.file });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  $("#copy-src").addEventListener("click", () => copy(source));

  // tool tabs
  const panel = $("#panel");
  const showTool = (t) => {
    store.setTool(t);
    main.querySelectorAll("[data-tool]").forEach((b) => {
      const on = b.dataset.tool === t;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) panel.setAttribute("aria-labelledby", b.id);
    });
    panel.innerHTML = render(doc.parts[t] || "Nothing for this tool yet.");
  };
  showTool(store.tool());
  $(".tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tool]"); if (b) showTool(b.dataset.tool); });
  $(".tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const at = TOOLS.indexOf(store.tool());
    const t = TOOLS[(at + (e.key === "ArrowRight" ? 1 : TOOLS.length - 1)) % TOOLS.length];
    showTool(t);
    main.querySelector(`[data-tool="${t}"]`).focus();
  });

  // hints, one at a time
  const drawHints = () => {
    const shown = Math.min(store.hintsShown(id), hints.length);
    $("#hints").innerHTML = hints.slice(0, shown).map((h) => `<li>${render(h).replace(/^<p>|<\/p>$/g, "")}</li>`).join("");
    const btn = $("#more-hint");
    btn.hidden = shown >= hints.length;
    btn.textContent = shown ? `Show another hint (${shown} of ${hints.length} shown)` : `Show a hint (${hints.length} available)`;
  };
  drawHints();
  $("#more-hint").addEventListener("click", () => { store.showHint(id); drawHints(); });

  // solution, hidden until asked for (or solved)
  const drawSolution = (open) => {
    $("#solution").innerHTML = open
      ? `<div class="prose">${render(doc.parts.Solution || "")}</div>`
      : `<p>Try the hints first. The solution names the bug and shows the fix.</p><button type="button" class="btn btn-small" id="reveal">Reveal the solution</button>`;
    $("#reveal")?.addEventListener("click", () => drawSolution(true));
  };
  drawSolution(store.isSolved(id));

  // flag check
  const feedback = $("#feedback");
  $("#flag-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = $("#flag").value;
    const found = /BP\{[a-z_]+_[0-9a-f]{8}\}/i.exec(raw);
    const value = found ? found[0].replace(/^bp/i, "BP") : raw.trim();
    feedback.className = "feedback";
    if (!value) { feedback.textContent = "Paste the flag your program printed."; return; }
    if (value === expectedFlag(ch)) {
      store.markSolved(id);
      feedback.classList.add("good");
      feedback.textContent = "Correct. Flag accepted.";
      $("#badge").hidden = false;
      updateTop("home");
      drawSolution(true);
      return;
    }
    feedback.classList.add("bad");
    const other = CHALLENGES.find((c) => value.startsWith(`BP{${c.slug}_`));
    feedback.textContent = !found ? "That doesn't look like a flag. It should look like BP{words_1a2b3c4d}."
      : other && other.id !== id ? `That flag is from "${other.title}", not this challenge.`
      : other ? "Right challenge, wrong value. The file was probably downloaded with a different seed (another browser, or before a reset). Download it again here and re-apply your fix."
      : "That flag isn't recognised.";
  });
}

function notFound() {
  main.innerHTML = `<div class="page"><h1>Not found</h1><p>That page doesn't exist. <a href="#/">Back to the course</a></p></div>`;
}

main.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copy]");
  if (b) copy(b.parentElement.querySelector("code").textContent);
});

async function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  try {
    if (!parts.length) { updateTop("home"); home(); document.title = "Breakpoint: Learn Debugging by Fixing Real Programs"; }
    else if (parts[0] === "c") { updateTop("home"); await challenge(parts[1]); document.title = `${byId.get(parts[1])?.title || "Not found"} · Breakpoint`; }
    else if (parts[0] === "guide" && /^[a-z-]+$/.test(parts[1] || "")) { updateTop("guide"); await guide(parts[1]); document.title = "Setup · Breakpoint"; }
    else notFound();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="page"><h1>Couldn't load this page</h1><p>${esc(err.message)}. Check your connection and <a href="${esc(location.hash || "#/")}">try again</a>.</p></div>`;
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();
