// Breach: router and views (map, challenge, practice, toolkit, certifications, safety).
import { el, icon, ICONS, md, toast } from "./ui.js";
import * as store from "./store.js";
import { initLayout, drag, loadPrefs, savePrefs } from "./layout.js";
import { makeCtx, defaultCheck } from "./flags.js";
import { TRACKS, ALL, CERTS, byId, trackOf, isUnlocked } from "./challenges/index.js";
import { mountToolkit } from "./tools/toolkit.js";
import { PRACTICE, practiceById, practiceFor } from "./practice/index.js";

const main = document.getElementById("main");
const ENGINES = {
  browser: () => import("./engines/browser.js"),
  files: () => import("./engines/files.js"),
  pcap: () => import("./engines/pcap.js"),
  sql: () => import("./engines/sql.js"),
};
let cleanup = null;

/* ───────────── Router ───────────── */
function route() {
  cleanup?.(); cleanup = null;
  const hash = location.hash.replace(/^#\/?/, "");
  const [view, arg] = hash.split("/");
  document.querySelectorAll("[data-nav]").forEach((a) => a.toggleAttribute("aria-current", a.dataset.nav === (view || "home") || (view === "c" && a.dataset.nav === "home") || (view === "p" && a.dataset.nav === "practice")));
  if (view === "c" && byId(arg)) viewChallenge(byId(arg));
  else if (view === "p" && practiceById(arg)) viewChallenge(practiceById(arg));
  else if (view === "practice") viewPractice();
  else if (view === "tools") viewTools();
  else if (view === "certs") viewCerts();
  else if (view === "safety") viewSafety();
  else viewHome();
  updateScore();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

function updateScore() {
  document.querySelector("[data-score]").textContent = `${store.solvedCount()} / ${ALL.length} flags`;
}
const unlocked = (c) => (c.practice ? store.isSolved(c.after) : isUnlocked(c, store.isSolved));
const href = (c) => `#/${c.practice ? "p" : "c"}/${c.id}`;
const nextPractice = () => PRACTICE.find((p) => !store.isSolved(p.id) && unlocked(p));
const nextUp = () => ALL.find((c) => !store.isSolved(c.id) && unlocked(c));
const pips = (n) => el("span", { class: "pips", "aria-label": `Difficulty ${n} of 5`, title: `Difficulty ${n}/5` },
  [1, 2, 3, 4, 5].map((i) => el("i", { class: i <= n ? "on" : "" })));

/* ───────────── Map (home) ───────────── */
function viewHome() {
  const solved = store.solvedCount();
  const next = nextUp();
  const last = store.lastVisited() && byId(store.lastVisited());
  const resume = last && !store.isSolved(last.id) ? last : next;
  const pct = Math.round((solved / ALL.length) * 100);

  const hero = el("section", { class: "hero" },
    el("div", { class: "hero-copy" },
      el("p", { class: "eyebrow", text: "> hands-on cybersecurity" }),
      el("h1", {}, "Learn to break in.", el("br"), el("span", { class: "accent", text: "Then learn to keep others out." })),
      el("p", { class: "lead", text: "Every challenge hands you a real-feeling target: a website, a packet capture, a log file, an encoded message. Investigate it, extract the flag, prove it. You'll start at what a web page actually sends you and work up to the analysis skills real certifications test." }),
      el("div", { class: "hero-cta" },
        resume ? el("a", { class: "btn btn-primary", href: `#/c/${resume.id}` }, solved ? `Continue: ${resume.title}` : "Start with challenge 1", icon(ICONS.next, 16)) : el("span", { class: "btn btn-primary", text: "Everything solved. Respect." }),
        el("a", { class: "btn", href: "#/practice" }, icon(ICONS.edit, 16), PRACTICE.some(unlocked) ? `Practice (${store.practiceCount()}/${PRACTICE.filter(unlocked).length} open)` : "Practice"),
        el("a", { class: "btn", href: "#/certs", text: "How this maps to certifications" }))),
    el("div", { class: "hero-stat" },
      ring(pct),
      el("div", {}, el("b", { text: `${solved} of ${ALL.length}` }), el("span", { text: "flags captured" })),
      el("ul", { class: "hero-tracks" }, TRACKS.map((t) => {
        const n = t.list.filter((c) => store.isSolved(c.id)).length;
        return el("li", {}, el("span", { text: t.title }), el("span", { class: "mono", text: `${n}/${t.list.length}` }));
      }))));

  const tracks = el("section", { class: "tracks", "aria-label": "Tracks" }, TRACKS.map((t, ti) => {
    const done = t.list.filter((c) => store.isSolved(c.id)).length;
    return el("article", { class: "track" },
      el("header", { class: "track-head" },
        el("span", { class: "track-num", text: String(ti + 1).padStart(2, "0") }),
        el("div", {}, el("h2", {}, icon(ICONS[t.icon] || ICONS.flag, 18), t.title), el("p", { text: t.blurb })),
        el("span", { class: "track-count mono", text: `${done}/${t.list.length}` })),
      el("ol", { class: "nodes" }, t.list.map((c) => {
        const ok = store.isSolved(c.id), open = unlocked(c);
        const isNext = next && next.id === c.id;
        return el("li", {}, el(open ? "a" : "span", {
          class: `node${ok ? " is-done" : ""}${open ? "" : " is-locked"}${isNext ? " is-next" : ""}`,
          ...(open ? { href: `#/c/${c.id}` } : { "aria-disabled": "true", title: "Solve the previous challenge to unlock" }),
        },
        el("span", { class: "node-ico" }, icon(ok ? ICONS.check : open ? ICONS.flag : ICONS.lock, 14)),
        el("span", { class: "node-title", text: c.title }),
        el("span", { class: "node-meta" }, pips(c.level), el("span", { class: "mono", text: `~${c.time}m` }))));
      })));
  }));

  main.replaceChildren(el("div", { class: "page" }, hero, tracks,
    el("footer", { class: "foot" },
      el("p", {}, "Breach runs entirely in your browser. Nothing you type is sent anywhere. ", el("a", { href: "#/safety", text: "How it's kept safe →" })),
      el("button", { type: "button", class: "linkish", text: "Reset progress", on: { click: () => {
        if (confirm("Reset all progress? You'll get brand-new flags for every challenge.")) { store.reset(); route(); toast("Progress reset"); }
      } } }))));
}

function ring(pct) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 80 80"); svg.setAttribute("class", "ring"); svg.setAttribute("aria-hidden", "true");
  const mk = (cls, dash) => { const c = document.createElementNS(ns, "circle"); c.setAttribute("cx", 40); c.setAttribute("cy", 40); c.setAttribute("r", 34); c.setAttribute("class", cls); if (dash !== undefined) { c.setAttribute("stroke-dasharray", "213.6"); c.setAttribute("stroke-dashoffset", String(213.6 * (1 - dash))); } return c; };
  svg.append(mk("ring-bg"), mk("ring-fg", pct / 100));
  const t = document.createElementNS(ns, "text"); t.setAttribute("x", 40); t.setAttribute("y", 45); t.setAttribute("text-anchor", "middle"); t.textContent = `${pct}%`;
  svg.append(t);
  return svg;
}

/* ───────────── Challenge ───────────── */
async function viewChallenge(c) {
  if (!unlocked(c)) {
    main.replaceChildren(el("div", { class: "page narrow" }, el("h1", { text: "Locked" }),
      el("p", { class: "lead", text: c.practice ? `This practice problem opens once you've solved the lesson "${byId(c.after).title}".` : "Solve the previous challenge in this track first." }),
      c.practice ? el("a", { class: "btn", href: "#/practice", text: "Back to practice" }) : el("a", { class: "btn", href: "#/", text: "Back to the map" })));
    return;
  }
  if (!c.practice) store.visit(c.id);
  const track = trackOf(c);
  const ctx = makeCtx(store.seed(), c);
  // A lesson's neighbours are the lessons of its track; a practice problem's are the track's other problems.
  const list = c.practice ? PRACTICE.filter((p) => p.track === c.track) : track.list;
  const idx = list.indexOf(c);
  const next = list[idx + 1] || (c.practice ? null : TRACKS[TRACKS.indexOf(track) + 1]?.list[0]);
  const prev = list[idx - 1];

  // ── brief (left) ──
  const hintsBox = el("div", { class: "hints" });
  const renderHints = () => {
    const used = Math.min(store.hintsUsed(c.id), c.hints.length);
    hintsBox.replaceChildren(...[
      // The last hint spells out how to finish (answers are per learner, so it can't state them),
      // and is labelled as a giveaway before and after it is revealed.
      ...c.hints.slice(0, used).map((h, i) => (i === c.hints.length - 1
        ? el("div", { class: "hint hint-answer" }, el("b", { text: `Hint ${i + 1} · the giveaway` }), md(h))
        : el("div", { class: "hint" }, el("b", { text: `Hint ${i + 1}` }), md(h)))),
      used < c.hints.length - 1 ? el("button", { type: "button", class: "btn btn-ghost", on: { click: () => { store.useHint(c.id); renderHints(); } } },
        icon(ICONS.bulb, 15), used ? `Another hint (${used}/${c.hints.length})` : `Stuck? Reveal a hint (${c.hints.length} available)`) : null,
      used === c.hints.length - 1 ? el("div", { class: "hint-last" },
        el("button", { type: "button", class: "btn btn-ghost btn-answer", on: { click: () => { store.useHint(c.id); renderHints(); } } }, icon(ICONS.bulb, 15), "Reveal the last hint"),
        el("span", { text: "The last hint gives it away: it tells you exactly how to finish. Try once more first if you can." })) : null].filter(Boolean));
  };
  renderHints();

  const answer = el("input", { class: "answer", type: "text", spellcheck: "false", autocapitalize: "off", autocomplete: "off",
    "aria-label": c.answerLabel || "Flag", placeholder: c.answerPlaceholder || "BREACH{…}" });
  const feedback = el("p", { class: "feedback", role: "status", "aria-live": "polite" });
  const form = el("form", { class: "submit", on: { submit: (e) => { e.preventDefault(); submit(); } } },
    el("label", { class: "submit-label", text: c.answerLabel || "Flag" }),
    el("div", { class: "submit-row" }, answer, el("button", { class: "btn btn-primary", type: "submit" }, icon(ICONS.flag, 15), "Submit")),
    feedback);
  const debrief = el("section", { class: "debrief", hidden: true });

  let env = null;
  async function submit() {
    const v = answer.value;
    if (!v.trim()) { feedback.textContent = "Paste or type your answer first."; feedback.dataset.tone = ""; return; }
    let ok = false;
    try { ok = c.check ? await c.check(v, ctx, env) : defaultCheck(v, ctx); } catch (err) { console.error(err); }
    if (!ok) {
      store.addAttempt(c.id);
      feedback.dataset.tone = "bad";
      feedback.textContent = /^BREACH\{/i.test(v.trim()) && !c.check ? "That's a flag format, but not this challenge's flag. Flags are unique to you, so a copied one won't work." : "Not quite. Keep digging.";
      answer.select();
      return;
    }
    const first = !store.isSolved(c.id);
    store.markSolved(c.id);
    if (!c.practice) remember(c);
    updateScore();
    showSolved(first);
  }
  function showSolved(first) {
    form.hidden = true;
    debrief.hidden = false;
    debrief.replaceChildren(
      el("div", { class: "solved-banner" }, icon(ICONS.check, 20), el("div", {}, el("b", { text: first ? "Flag captured" : "Solved" }), el("span", { text: c.answerLabel ? `${c.answerLabel} confirmed.` : "Nice work." }))),
      el("div", { class: "prose" }, md(c.debrief)),
      el("div", { class: "debrief-actions" },
        next && unlocked(next) ? el("a", { class: "btn btn-primary", href: href(next) }, `Next: ${next.title}`, icon(ICONS.next, 16)) : el("a", { class: "btn btn-primary", href: c.practice ? "#/practice" : "#/", text: c.practice ? "More practice" : "Back to the map" }),
        c.practice ? el("a", { class: "btn", href: "#/practice", text: "All practice" }) : el("a", { class: "btn", href: "#/", text: "Map" })),
      // The practice problems this lesson opened.
      !c.practice && practiceFor(c.id).length ? el("a", { class: "practice-nudge", href: href(practiceFor(c.id).find((p) => !store.isSolved(p.id)) || practiceFor(c.id)[0]) },
        icon(ICONS.edit, 16), el("span", {}, el("b", { text: `Practice this: ${practiceFor(c.id).length} problem${practiceFor(c.id).length === 1 ? "" : "s"}` }), el("span", { text: `${practiceFor(c.id).filter((p) => store.isSolved(p.id)).length} done. A new target each, no walkthrough.` })), icon(ICONS.next, 16)) : "");
    if (first) debrief.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const brief = el("section", { class: "brief", "aria-label": "Briefing" },
    el("nav", { class: "crumbs" }, c.practice ? el("a", { href: "#/practice", text: "Practice" }) : el("a", { href: "#/", text: "Map" }), el("span", { text: "/" }), el("span", { text: track.title }),
      el("span", { class: "crumbs-nav" },
        prev ? el("a", { href: href(prev), title: `Previous: ${prev.title}`, text: "‹ Prev" }) : null,
        next && unlocked(next) ? el("a", { href: href(next), title: `Next: ${next.title}`, text: "Next ›" }) : next ? el("span", { title: "Solve this challenge to unlock the next one", text: "Next ›" }) : null)),
    el("h1", { text: c.title }),
    el("div", { class: "meta" }, pips(c.level), el("span", { class: "mono", text: `~${c.time} min` }),
      c.certs.map((x) => el("span", { class: "cert-chip", text: x }))),
    el("div", { class: "objective" }, icon(ICONS.flag, 16), el("p", { text: c.objective })),
    el("div", { class: "prose" }, md(c.lesson)),
    hintsBox, form, debrief);

  // ── workspace (right) ──
  const reveal = el("div", { class: "reveal", hidden: true, role: "status", "aria-live": "polite" });
  const ws = el("div", { class: "ws-body" });
  const toolDrawer = el("aside", { class: "drawer", hidden: true, "aria-label": "Toolkit" });
  const wsHead = el("div", { class: "ws-head" },
    el("span", { class: "ws-title" }, icon(wsIcon(c.workspace.type), 15), wsName(c.workspace.type)),
    el("span", { class: "ws-actions" },
      el("button", { type: "button", class: "btn btn-sm", on: { click: () => restart() } }, icon(ICONS.refresh, 14), "Reset target"),
      el("button", { type: "button", class: "btn btn-sm", "aria-expanded": "false", on: { click: (e) => toggleDrawer(e.currentTarget) } }, icon(ICONS.tool, 14), "Toolkit")));
  const workspace = el("section", { class: "workspace", "aria-label": "Target" }, wsHead, reveal, el("div", { class: "ws-stage" }, ws, toolDrawer));
  let tk = null;
  function toggleDrawer(btn) {
    toolDrawer.hidden = !toolDrawer.hidden;
    btn.setAttribute("aria-expanded", String(!toolDrawer.hidden));
    if (!toolDrawer.hidden && !tk) {
      tk = true;
      toolDrawer.append(el("div", { class: "drawer-head" }, el("b", { text: "Toolkit" }),
        el("button", { type: "button", class: "icon-btn", "aria-label": "Close toolkit", on: { click: () => toggleDrawer(btn) } }, icon(ICONS.x, 16))));
      const box = el("div", { class: "drawer-body" });
      toolDrawer.append(box);
      // Drag the drawer's left edge to resize it; the width is remembered.
      const grip = el("div", { class: "drawer-grip", role: "separator", "aria-orientation": "vertical", title: "Drag to resize the toolkit; double-click to reset" });
      const dp = loadPrefs("breach.drawer", { w: 440 });
      const sizeDrawer = () => { toolDrawer.style.width = `min(${dp.w}px, 100%)`; };
      let right = 0;
      drag(grip, { start: () => { right = toolDrawer.getBoundingClientRect().right; }, move: (e) => { dp.w = Math.round(Math.min(Math.max(right - e.clientX, 260), 900)); sizeDrawer(); }, end: () => savePrefs("breach.drawer", dp) });
      grip.addEventListener("dblclick", () => { dp.w = 440; sizeDrawer(); savePrefs("breach.drawer", dp); });
      toolDrawer.append(grip);
      sizeDrawer();
      mountToolkit(box, { compact: true });
    }
  }

  const api = {
    ctx,
    flag: ctx.flag,
    toast,
    reveal(text) {
      reveal.hidden = false;
      reveal.replaceChildren(icon(ICONS.flag, 16), el("span", { text: String(text) }),
        el("button", { type: "button", class: "btn btn-sm", text: "Use as answer", on: { click: () => { answer.value = String(text).match(/BREACH\{[^}]+\}/)?.[0] || String(text); answer.focus(); } } }));
    },
  };
  let engineCleanup = null;
  async function restart() {
    engineCleanup?.(); engineCleanup = null;
    reveal.hidden = true;
    ws.replaceChildren(el("p", { class: "ws-loading", text: "Booting target…" }));
    try {
      env = await c.setup(ctx);
      // Mount into a fresh stage so no loading text lingers above the engine.
      const stage = el("div", { class: "engine-stage" });
      ws.replaceChildren(stage);
      if (c.workspace.type === "custom") engineCleanup = c.workspace.mount(stage, env, api) || null;
      else {
        const mod = await ENGINES[c.workspace.type]();
        engineCleanup = mod.mount(stage, env, api) || null;
      }
    } catch (err) {
      console.error(err);
      ws.replaceChildren(el("p", { class: "ws-loading", text: `The target failed to start: ${err.message}` }));
    }
  }

  // mobile: Brief / Target tabs
  const tabs = el("div", { class: "split-tabs", role: "tablist" },
    ["Brief", "Target"].map((name, i) => el("button", { type: "button", role: "tab", "aria-selected": String(i === 0), text: name, on: { click: (e) => {
      layout.dataset.pane = i ? "target" : "brief";
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b === e.currentTarget)));
    } } })));
  const layout = el("div", { class: "split", dataset: { pane: "brief" } }, brief, workspace);
  main.replaceChildren(el("div", { class: "challenge" }, tabs, layout));
  if (store.isSolved(c.id)) showSolved(false);
  const stopLayout = initLayout({ split: layout, brief, workspace, key: "breach.layout", workLabel: "Target" });
  cleanup = () => { stopLayout(); engineCleanup?.(); };
  await restart();
}
const wsName = (t) => ({ terminal: "Terminal", browser: "Browser", files: "Evidence", pcap: "Packet capture", sql: "Database console", stack: "Memory", custom: "Target" })[t] || "Target";
const wsIcon = (t) => ({ terminal: ICONS.term, browser: ICONS.globe, files: ICONS.file, pcap: ICONS.wave, sql: ICONS.db, stack: ICONS.chip })[t] || ICONS.flag;

/* ───────────── Practice ───────────── */
// What the learner last looked at on the Practice page: a convenience, so it lives in its own key.
const PRACTICE_VIEW = "breach.practiceView";
const practiceView = (() => { try { return { track: null, show: "all", open: {}, ...JSON.parse(localStorage.getItem(PRACTICE_VIEW) || "{}") }; } catch { return { track: null, show: "all", open: {} }; } })();
const savePracticeView = () => { try { localStorage.setItem(PRACTICE_VIEW, JSON.stringify(practiceView)); } catch { /* not remembered */ } };
const SHOW = [["all", "All"], ["todo", "To do"], ["done", "Solved"], ["locked", "Locked"]];

function viewPractice() {
  const next = nextPractice();
  const stateOf = (p) => (store.isSolved(p.id) ? "done" : unlocked(p) ? "todo" : "locked");
  const groups = TRACKS.map((t) => ({ t, list: PRACTICE.filter((p) => p.track === t.id) })).filter((x) => x.list.length);
  // Open on the track the learner is working in, unless they picked one.
  if (!practiceView.track || (practiceView.track !== "all" && !groups.some((x) => x.t.id === practiceView.track))) practiceView.track = (next && next.track) || groups[0].t.id;
  let query = "";
  const count = (list, st) => list.filter((p) => stateOf(p) === st).length;
  const bar = (list) => el("span", { class: "pbar", role: "img", "aria-label": `${count(list, "done")} of ${list.length} solved` },
    el("i", { class: "pbar-done", style: { width: `${(100 * count(list, "done")) / list.length}%` } }), el("i", { class: "pbar-todo", style: { width: `${(100 * count(list, "todo")) / list.length}%` } }));

  const done = store.practiceCount(), open = PRACTICE.filter(unlocked).length;
  const head = el("header", { class: "page-head" }, el("h1", { text: "Practice" }),
    el("p", { class: "lead", text: "More targets for the lessons you've finished. Each problem is a fresh piece of evidence to work through with what you already know, and no walkthrough. Solving a lesson opens its problems, and they stay open for whenever you want the repetition." }),
    el("div", { class: "practice-stats" },
      el("span", {}, el("b", { text: `${done}` }), " solved"), el("span", {}, el("b", { text: `${open - done}` }), " to do"), el("span", {}, el("b", { text: `${PRACTICE.length - open}` }), " locked"),
      next ? el("a", { class: "btn btn-primary", href: href(next) }, done ? `Next: ${next.title}` : "Start practising", icon(ICONS.next, 16))
        : el("span", { class: "practice-note", text: open ? "Everything open is solved. Finish more lessons to unlock more." : "Solve a lesson in one of these tracks to open some practice." })));

  const tabs = el("div", { class: "ptabs", role: "tablist", "aria-label": "Track" });
  const filters = el("div", { class: "pfilters" });
  const search = el("input", { class: "psearch", type: "search", placeholder: "Search problems or lessons", "aria-label": "Search practice problems" });
  const body = el("div", { class: "pbody" });

  function card(p) {
    const st = stateOf(p), lesson = byId(p.after);
    return el("li", {}, el(st === "locked" ? "span" : "a", {
      class: `node pnode${st === "done" ? " is-done" : ""}${st === "locked" ? " is-locked" : ""}${next && next.id === p.id ? " is-next" : ""}`,
      ...(st === "locked" ? { "aria-disabled": "true", title: `Opens when you solve the lesson "${lesson.title}"` } : { href: href(p) }),
    },
    el("span", { class: "node-ico" }, icon(st === "done" ? ICONS.check : st === "todo" ? ICONS.edit : ICONS.lock, 14)),
    el("span", { class: "node-title", text: p.title }),
    el("span", { class: "node-meta" }, el("span", { text: p.answerLabel ? `answer: ${p.answerLabel.toLowerCase()}` : "find the flag" }), pips(p.level))));
  }

  function render() {
    const sel = practiceView.track, q = query.trim().toLowerCase();
    const inView = sel === "all" ? PRACTICE : groups.find((x) => x.t.id === sel).list;
    tabs.replaceChildren(...[{ id: "all", title: "All tracks", list: PRACTICE }, ...groups.map((x) => ({ id: x.t.id, title: x.t.title, list: x.list }))].map((c) =>
      el("button", { class: "ptab", type: "button", role: "tab", "data-track": c.id, "aria-selected": String(c.id === sel), on: { click: () => { practiceView.track = c.id; savePracticeView(); render(); } } },
        el("span", { class: "ptab-name", text: c.title }), el("span", { class: "ptab-count mono", text: `${count(c.list, "done")}/${c.list.length}` }), bar(c.list))));
    filters.replaceChildren(...SHOW.map(([id, label]) => el("button", { class: "pfilter", type: "button", "data-show": id, "aria-pressed": String(practiceView.show === id), on: { click: () => { practiceView.show = id; savePracticeView(); render(); } } },
      label, el("span", { class: "mono", text: `${id === "all" ? inView.length : count(inView, id)}` }))));

    const keep = (p) => (practiceView.show === "all" || stateOf(p) === practiceView.show) && (!q || `${p.title} ${byId(p.after).title} ${p.objective}`.toLowerCase().includes(q));
    const narrowed = practiceView.show !== "all" || !!q || sel !== "all";
    const sections = [];
    for (const { t, list } of groups) {
      if (sel !== "all" && sel !== t.id) continue;
      const shown = list.filter(keep);
      if (!shown.length) continue;
      // A section starts open when it holds work to do (or when the list has been narrowed); the learner's own choice wins.
      const isOpen = narrowed ? true : practiceView.open[t.id] ?? list.some((p) => stateOf(p) === "todo");
      const lessons = t.list.map((lesson) => ({ lesson, ps: shown.filter((p) => p.after === lesson.id) })).filter((g) => g.ps.length);
      const d = el("details", { class: "ptrack", ...(isOpen ? { open: "" } : {}) },
        el("summary", {}, el("span", { class: "ptrack-title" }, icon(ICONS[t.icon] || ICONS.flag, 18), t.title),
          bar(list), el("span", { class: "track-count mono", text: `${count(list, "done")}/${list.length}` }), el("span", { class: "ptrack-caret", "aria-hidden": "true" }, icon(ICONS.next, 14))),
        lessons.map(({ lesson, ps }) => el("div", { class: "plesson" },
          el("div", { class: "plesson-head" },
            el("a", { href: `#/c/${lesson.id}`, title: "Open the lesson" }, lesson.title),
            el("span", { class: "plesson-note", text: store.isSolved(lesson.id) ? `${count(ps, "done")}/${ps.length}` : "solve this lesson to unlock" })),
          el("ol", { class: "nodes" }, ps.map(card)))));
      if (!narrowed) d.addEventListener("toggle", () => { practiceView.open[t.id] = d.open; savePracticeView(); });
      sections.push(d);
    }
    body.replaceChildren(...(sections.length ? sections : [el("p", { class: "pempty", text: q ? `Nothing matches "${query.trim()}" here.` : practiceView.show === "todo" ? "Nothing to do here right now. Solve more lessons to open more problems." : practiceView.show === "done" ? "Nothing solved here yet." : "Nothing here." })]));
  }
  search.addEventListener("input", () => { query = search.value; render(); });
  render();
  main.replaceChildren(el("div", { class: "page" }, head, el("div", { class: "pnav" }, tabs, el("div", { class: "ptools" }, filters, search)), body));
}

/* ───────────── Toolkit page ───────────── */
function viewTools() {
  const box = el("div", { class: "tools-box" });
  main.replaceChildren(el("div", { class: "page" },
    el("header", { class: "page-head" }, el("h1", { text: "Toolkit" }),
      el("p", { class: "lead", text: "Decode, decrypt, hash and convert, all locally. It's also one click away inside every challenge." })),
    box));
  mountToolkit(box);
}

/* ───────────── Certifications ───────────── */
function viewCerts() {
  main.replaceChildren(el("div", { class: "page" },
    el("header", { class: "page-head" }, el("h1", { text: "Certifications" }),
      el("p", { class: "lead", text: "Breach is built around the hands-on skills behind the best-known security certifications. Here's what each one covers, and which challenges train for it." })),
    el("div", { class: "callout" }, md("**Be realistic.** Breach builds practical skill and intuition for the analysis and defense side of these exams, but no single resource is enough on its own. Each exam has an official objectives list: download it, tick off topics as you meet them here, and pair Breach with a study guide and practice exams. The hands-on certifications also expect live tooling and lab time beyond what a browser can simulate.")),
    el("div", { class: "cert-grid" }, CERTS.map((cert) => {
      const list = ALL.filter((c) => c.certs.includes(cert.id));
      const done = list.filter((c) => store.isSolved(c.id)).length;
      return el("article", { class: "cert" },
        el("header", {}, el("div", {}, el("h2", { text: cert.id }), el("span", { class: "cert-org", text: `${cert.org} · ${cert.level}` })),
          el("span", { class: "mono cert-count", text: `${done}/${list.length}` })),
        el("div", { class: "bar" }, el("i", { style: { width: `${list.length ? (done / list.length) * 100 : 0}%` } })),
        el("p", { text: cert.about }),
        el("details", {}, el("summary", { text: `${list.length} challenges` }),
          el("ul", { class: "cert-list" }, list.map((c) => el("li", {}, el("a", { href: `#/c/${c.id}`, class: store.isSolved(c.id) ? "is-done" : "" }, store.isSolved(c.id) ? "✓ " : "", c.title))))));
    }))));
}

/* ───────────── Safety ───────────── */
function viewSafety() {
  main.replaceChildren(el("div", { class: "page narrow" },
    el("header", { class: "page-head" }, el("h1", { text: "How Breach stays safe" }),
      el("p", { class: "lead", text: "Breach asks you to attack things. It's built so that what you do can only ever affect your own simulation." })),
    el("div", { class: "prose" }, md(`### Every target is simulated
The websites, servers, terminals and networks are **simulations written in JavaScript that run inside your browser tab**. No request ever leaves your machine to "attack" anything. The SQL database, the Linux shell and the web servers are all built into the app.

### Attack code runs in a sealed box
Pages that can contain your payloads (XSS and the like) render inside a **sandboxed iframe** with an *opaque origin*:
- It can't read this site's storage or cookies, or those of any other project here.
- It can't reach the network. Its Content Security Policy is \`default-src 'none'\`.
- It can't navigate the main page or open popups.

The "attacker.example" server you exfiltrate data to is pretend too. Requests are caught before they leave the sandbox.

### The app itself is locked down
- The main page has a strict **Content Security Policy**: only its own scripts, no inline script, and no network connections.
- Everything you type is treated as text, never as HTML, so you can't inject into Breach itself, only into the targets.

### Your progress is yours
Progress lives in your browser's local storage. There are no accounts and no server, and nothing you do can affect another learner. Flags are generated per browser, so they can't be shared either.

### Use these skills legally
Outside a lab, only test systems you own or have **written permission** to test. Bug bounty programmes, CTF events and practice ranges are the legitimate places to keep going.`))));
}

route();

/* Hand a solved challenge's takeaway to the site-wide review queue
   (/shared/review.js), so it comes back for spaced review at /projects/review/.
   The card asks for the key idea and shows the debrief as the answer. */
function remember(c) {
  if (!window.Review || !c.debrief) return;
  let back = String(c.debrief)
    .replace(/~~~[\s\S]*?~~~|```[\s\S]*?```/g, " ")     // drop code blocks
    .replace(/~([^~\n]+)~/g, "`$1`")                     // ~code~ is this app's inline-code marker
    .replace(/^#{1,6}\s*/gm, "")                          // headings become plain lines
    .replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{2,}/g, "\n").trim();
  if (back.length > 700) back = back.slice(0, 700).replace(/\s+\S*$/, "") + " …";
  window.Review.add(
    [{ id: "breach:" + c.id, front: c.title + "\nWhat was the key idea?", back }],
    { id: "breach", title: "Breach", url: "/projects/breach/" }
  );
}
