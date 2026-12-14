// Quarry: router and views (map, challenge, practice, reference, roadmap).
import { el, icon, ICONS, md, toast } from "./ui.js";
import * as store from "./store.js";
import { initLayout } from "./layout.js";
import { makeCtx, checkFlag } from "./flags.js";
import { TRACKS, COURSES, UPCOMING, ALL, byId, trackOf, isUnlocked } from "./challenges/index.js";
import { REFERENCE, SANDBOX, CONSOLES } from "./reference.js";
import { PRACTICE, practiceById, practiceFor } from "./practice/index.js";

const main = document.getElementById("main");
let cleanup = null;

/* ───────────── Router ───────────── */
function route() {
  cleanup?.(); cleanup = null;
  const [view, arg] = location.hash.replace(/^#\/?/, "").split("/");
  document.querySelectorAll("[data-nav]").forEach((a) => a.toggleAttribute("aria-current", a.dataset.nav === (view || "home") || (view === "c" && a.dataset.nav === "home") || (view === "p" && a.dataset.nav === "practice")));
  if (view === "c" && byId(arg)) viewChallenge(byId(arg));
  else if (view === "p" && practiceById(arg)) viewChallenge(practiceById(arg));
  else if (view === "practice") viewPractice();
  else if (view === "reference") viewReference();
  else if (view === "roadmap") viewRoadmap();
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
      el("p", { class: "eyebrow", text: "> hands-on databases" }),
      el("h1", {}, "Learn databases", el("br"), el("span", { class: "accent", text: "by querying a real one." })),
      el("p", { class: "lead", text: "Every lesson puts you in a live console on a working shop database. Write the query, change the data, design the table, fix the incident, and capture the flag that proves it. Start with MySQL and no experience at all; then take the same skills to PostgreSQL, SQLite, pandas, document and key-value stores, data warehousing, application code and vector search." }),
      el("div", { class: "hero-cta" },
        resume ? el("a", { class: "btn btn-primary", href: `#/c/${resume.id}` }, solved ? `Continue: ${resume.title}` : "Start with your first query", icon(ICONS.next, 16)) : el("span", { class: "btn btn-primary", text: "Every flag captured. Well done." }),
        el("a", { class: "btn", href: "#/practice" }, icon(ICONS.edit, 16), store.practiceCount() || PRACTICE.some(unlocked) ? `Practice (${store.practiceCount()}/${PRACTICE.filter(unlocked).length} open)` : "Practice"),
        el("a", { class: "btn", href: "#/reference", text: "SQL reference" }))),
    el("div", { class: "hero-stat" },
      ring(pct),
      el("div", {}, el("b", { text: `${solved} of ${ALL.length}` }), el("span", { text: "flags captured" })),
      el("ul", { class: "hero-tracks" }, COURSES.map((course) => {
        const list = course.tracks.flatMap((t) => t.list), n = list.filter((c) => store.isSolved(c.id)).length;
        return el("li", {}, el("span", { text: course.title }), el("span", { class: "mono", text: `${n}/${list.length}` }));
      }))));

  let num = 0;
  const courses = COURSES.map((course) => el("section", { class: "tracks", "aria-label": `${course.title} course` },
    el("header", { class: "course-head" }, el("h2", {}, icon(ICONS.db, 20), `${course.title} course`, el("span", { class: "course-count mono", text: `${course.tracks.flatMap((t) => t.list).filter((c) => store.isSolved(c.id)).length}/${course.tracks.flatMap((t) => t.list).length}` })), el("p", { text: course.blurb })),
    course.tracks.map((t) => {
      const done = t.list.filter((c) => store.isSolved(c.id)).length;
      return el("article", { class: "track" },
        el("header", { class: "track-head" },
          el("span", { class: "track-num", text: String(++num).padStart(2, "0") }),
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
    })));

  const soon = el("section", { class: "soon", "aria-label": "Coming next" },
    el("header", { class: "course-head" }, el("h2", {}, icon(ICONS.map, 20), "Coming next"), el("p", {}, "More material is planned in the same flag-driven format. ", el("a", { href: "#/roadmap", text: "See the roadmap →" }))),
    el("div", { class: "soon-grid" }, UPCOMING.map((u) => el("article", { class: "soon-card" },
      el("h3", {}, icon(ICONS[u.icon] || ICONS.db, 16), u.title, el("span", { class: "soon-tag", text: "planned" })),
      el("p", { text: u.blurb })))));

  main.replaceChildren(el("div", { class: "page" }, hero, courses, soon,
    el("footer", { class: "foot" },
      el("p", {}, "Quarry runs entirely in your browser. The database is a private copy; nothing you type is sent anywhere. ", el("a", { href: "#/reference", text: "How each console compares with the real thing →" })),
      el("button", { type: "button", class: "linkish", text: "Reset progress", on: { click: () => {
        if (confirm("Reset all progress? You'll get a new practice database and brand-new flags.")) { store.reset(); route(); toast("Progress reset"); }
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
  const course = COURSES.find((k) => k.tracks.includes(track));
  const flagCtx = makeCtx(store.seed(), c);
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
      // The last hint gives the answer away, so it is labelled as such before and after it is revealed.
      ...c.hints.slice(0, used).map((h, i) => (i === c.hints.length - 1
        ? el("div", { class: "hint hint-answer" }, el("b", { text: `Hint ${i + 1} · the answer` }), md(h))
        : el("div", { class: "hint" }, el("b", { text: `Hint ${i + 1}` }), md(h)))),
      used < c.hints.length - 1 ? el("button", { type: "button", class: "btn btn-ghost", on: { click: () => { store.useHint(c.id); renderHints(); } } },
        icon(ICONS.bulb, 15), used ? `Another hint (${used}/${c.hints.length})` : `Stuck? Reveal a hint (${c.hints.length} available)`) : null,
      used === c.hints.length - 1 ? el("div", { class: "hint-last" },
        el("button", { type: "button", class: "btn btn-ghost btn-answer", on: { click: () => { store.useHint(c.id); renderHints(); } } }, icon(ICONS.bulb, 15), "Reveal the answer"),
        el("span", { text: c.hints.length > 1 ? "The last hint gives the answer away. Try once more first if you can." : "This lesson's only hint gives the answer away." })) : null].filter(Boolean));
  };
  renderHints();

  const answer = el("input", { class: "answer", type: "text", spellcheck: "false", autocapitalize: "off", autocomplete: "off", "aria-label": "Flag", placeholder: "QUARRY{…}" });
  const feedback = el("p", { class: "feedback", role: "status", "aria-live": "polite" });
  const form = el("form", { class: "submit", on: { submit: (e) => { e.preventDefault(); submit(); } } },
    el("label", { class: "submit-label", text: "Flag" }),
    el("div", { class: "submit-row" }, answer, el("button", { class: "btn btn-primary", type: "submit" }, icon(ICONS.flag, 15), "Submit")),
    feedback);
  const debrief = el("section", { class: "debrief", hidden: true });

  function submit() {
    const v = answer.value;
    if (!v.trim()) { feedback.textContent = "Paste or type the flag first."; feedback.dataset.tone = ""; return; }
    if (!checkFlag(v, flagCtx)) {
      store.addAttempt(c.id);
      feedback.dataset.tone = "bad";
      feedback.textContent = /^QUARRY\{/i.test(v.trim()) ? "That's a flag format, but not this challenge's flag. Flags are unique to you, so a copied one won't work." : "Not quite. A flag looks like QUARRY{…}.";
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
      el("div", { class: "solved-banner" }, icon(ICONS.check, 20), el("div", {}, el("b", { text: first ? "Flag captured" : "Solved" }), el("span", { text: "Nice work. The console stays live if you want to keep experimenting." }))),
      el("div", { class: "prose" }, md(c.debrief)),
      el("div", { class: "debrief-actions" },
        next && unlocked(next) ? el("a", { class: "btn btn-primary", href: href(next) }, `Next: ${next.title}`, icon(ICONS.next, 16)) : el("a", { class: "btn btn-primary", href: c.practice ? "#/practice" : "#/", text: c.practice ? "More practice" : "Back to the map" }),
        c.practice ? el("a", { class: "btn", href: "#/practice", text: "All practice" }) : el("a", { class: "btn", href: "#/", text: "Map" })),
      // Homework: the practice problems this lesson opened.
      !c.practice && practiceFor(c.id).length ? el("a", { class: "practice-nudge", href: href(practiceFor(c.id).find((p) => !store.isSolved(p.id)) || practiceFor(c.id)[0]) },
        icon(ICONS.edit, 16), el("span", {}, el("b", { text: `Practice this: ${practiceFor(c.id).length} problem${practiceFor(c.id).length === 1 ? "" : "s"}` }), el("span", { text: `${practiceFor(c.id).filter((p) => store.isSolved(p.id)).length} done. No starter, no walkthrough: the same ideas on new questions.` })), icon(ICONS.next, 16)) : null);
    if (first) debrief.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const brief = el("section", { class: "brief", "aria-label": "Briefing" },
    el("nav", { class: "crumbs" }, c.practice ? el("a", { href: "#/practice", text: "Practice" }) : el("a", { href: "#/", text: "Map" }), el("span", { text: "/" }), el("span", { text: track.title }),
      el("span", { class: "crumbs-nav" },
        prev ? el("a", { href: href(prev), title: `Previous: ${prev.title}`, text: "‹ Prev" }) : null,
        next && unlocked(next) ? el("a", { href: href(next), title: `Next: ${next.title}`, text: "Next ›" }) : next ? el("span", { title: "Solve this challenge to unlock the next one", text: "Next ›" }) : null)),
    el("h1", { text: c.title }),
    el("div", { class: "meta" }, pips(c.level), el("span", { class: "mono", text: `~${c.time} min` }), c.tags.map((x) => el("span", { class: "cert-chip", text: x }))),
    el("div", { class: "objective" }, icon(ICONS.flag, 16), el("p", { text: c.objective })),
    el("div", { class: "prose" }, md(c.lesson)),
    hintsBox, form, debrief);

  // ── workspace (right) ──
  const reveal = el("div", { class: "reveal", hidden: true, role: "status", "aria-live": "polite" });
  const ws = el("div", { class: "ws-body" });
  const wsHead = el("div", { class: "ws-head" },
    el("span", { class: "ws-title" }, icon(ICONS.db, 15), `${course.console || course.title} console`),
    el("span", { class: "ws-actions" },
      el("button", { type: "button", class: "btn btn-sm", title: "Throw away your changes and restore the original data", on: { click: () => restart() } }, icon(ICONS.refresh, 14), "Reset database")));
  const workspace = el("section", { class: "workspace", "aria-label": "Database console" }, wsHead, reveal, el("div", { class: "ws-stage" }, ws));

  const api = {
    toast,
    reveal(flag) {
      reveal.hidden = false;
      reveal.replaceChildren(...[icon(ICONS.flag, 16), el("span", { text: `Objective met. Your flag: ${flag}` }),
        store.isSolved(c.id) ? null : el("button", { type: "button", class: "btn btn-sm", text: "Capture flag", on: { click: () => { answer.value = flag; layout.dataset.pane = "brief"; syncTabs(); submit(); } } })].filter(Boolean));
    },
  };
  let engineCleanup = null, gen = 0;
  // Engine start-up: a visible progress bar while it downloads, and a way to retry if it fails.
  function showLoading(text) {
    const fill = el("i"), bar = el("div", { class: "ws-load-bar", role: "progressbar", "aria-label": "Loading" }, fill);
    const note = el("p", { class: "ws-load-note" });
    ws.replaceChildren(el("div", { class: "ws-load", role: "status" }, el("p", { text }), bar, note));
    const t0 = Date.now();
    const slow = setTimeout(() => { if (note.isConnected && !note.textContent) note.textContent = "Still working. On a slow connection the first load can take a minute."; }, 15000);
    return {
      progress(frac, label) {
        if (!bar.isConnected) return;
        if (frac >= 1) { bar.classList.remove("is-known"); fill.style.width = ""; bar.removeAttribute("aria-valuenow"); note.textContent = label || "Downloaded. Starting…"; return; }
        bar.classList.add("is-known"); fill.style.width = `${Math.round(frac * 100)}%`; bar.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
        note.textContent = label || `${Math.round(frac * 100)}%`;
      },
      done() { clearTimeout(slow); return Date.now() - t0; },
    };
  }
  function showFailure(what, err) {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const retry = el("button", { type: "button", class: "btn", on: { click: () => restart() } }, icon(ICONS.refresh, 14), "Try again");
    ws.replaceChildren(el("div", { class: "ws-load is-error", role: "alert" },
      el("p", { text: `${what} failed to start.${offline ? " You appear to be offline." : " This is usually a dropped connection."}` }),
      el("p", { class: "ws-load-note", text: String(err && err.message || err) }), retry));
    retry.focus({ preventScroll: true });
  }
  async function restart() {
    const mine = ++gen;
    engineCleanup?.(); engineCleanup = null;
    reveal.hidden = true;
    const loading = showLoading({ postgres: "Starting PostgreSQL… The first time, this downloads the server (about 14 MB); later visits start from the browser cache.", pandas: "Starting Python and pandas… The first time, this downloads about 20 MB; later visits start from the browser cache." }[c.engine] || "Starting the console…");
    try {
      const mod = await import("./engine/console.js");
      const stage = el("div", { class: "engine-stage" });
      const stop = await mod.mount(stage, { challenge: c, ctx: makeCtx(store.seed(), c), seed: store.seed() }, api);
      loading.done();
      if (mine !== gen) { stop(); return; }
      ws.replaceChildren(stage);
      engineCleanup = stop;
    } catch (err) {
      loading.done();
      console.error(err);
      if (mine === gen) showFailure("The database", err);
    }
  }

  // mobile: Lesson / Console tabs
  const tabs = el("div", { class: "split-tabs", role: "tablist" },
    ["Lesson", "Console"].map((name, i) => el("button", { type: "button", role: "tab", "aria-selected": String(i === 0), text: name, on: { click: () => { layout.dataset.pane = i ? "target" : "brief"; syncTabs(); } } })));
  const syncTabs = () => tabs.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-selected", String((layout.dataset.pane === "target") === (i === 1))));
  const layout = el("div", { class: "split", dataset: { pane: "brief" } }, brief, workspace);
  main.replaceChildren(el("div", { class: "challenge" }, tabs, layout));
  if (store.isSolved(c.id)) showSolved(false);
  const stopLayout = initLayout({ split: layout, brief, workspace, key: "quarry.layout", workLabel: "Console" });
  cleanup = () => { gen++; stopLayout(); engineCleanup?.(); };
  await restart();
}

/* ───────────── Practice ───────────── */
// What the learner last looked at on the Practice page: a convenience, so it lives in its own key.
const PRACTICE_VIEW = "quarry.practiceView";
const practiceView = (() => { try { return { course: null, show: "all", open: {}, ...JSON.parse(localStorage.getItem(PRACTICE_VIEW) || "{}") }; } catch { return { course: null, show: "all", open: {} }; } })();
const savePracticeView = () => { try { localStorage.setItem(PRACTICE_VIEW, JSON.stringify(practiceView)); } catch { /* not remembered */ } };
const SHOW = [["all", "All"], ["todo", "To do"], ["done", "Solved"], ["locked", "Locked"]];

function viewPractice() {
  const next = nextPractice();
  const stateOf = (p) => (store.isSolved(p.id) ? "done" : unlocked(p) ? "todo" : "locked");
  const courses = COURSES.map((course) => ({ course, list: PRACTICE.filter((p) => course.tracks.some((t) => t.id === p.track)) })).filter((x) => x.list.length);
  const courseOf = (p) => courses.find((x) => x.list.includes(p))?.course.id;
  // Open on the course the learner is working in, unless they picked one.
  if (!practiceView.course || (practiceView.course !== "all" && !courses.some((x) => x.course.id === practiceView.course))) practiceView.course = (next && courseOf(next)) || courses[0].course.id;
  let query = "";
  const count = (list, st) => list.filter((p) => stateOf(p) === st).length;
  const bar = (list) => el("span", { class: "pbar", role: "img", "aria-label": `${count(list, "done")} of ${list.length} solved` },
    el("i", { class: "pbar-done", style: { width: `${(100 * count(list, "done")) / list.length}%` } }), el("i", { class: "pbar-todo", style: { width: `${(100 * count(list, "todo")) / list.length}%` } }));

  const done = store.practiceCount(), open = PRACTICE.filter(unlocked).length;
  const head = el("header", { class: "page-head" }, el("h1", { text: "Practice" }),
    el("p", { class: "lead", text: "Homework for the lessons you've finished. Each problem is a new question on ideas you've already met, with an empty editor and no walkthrough. Solving a lesson opens its problems, and they stay open for whenever you want the repetition." }),
    el("div", { class: "practice-stats" },
      el("span", {}, el("b", { text: `${done}` }), " solved"), el("span", {}, el("b", { text: `${open - done}` }), " to do"), el("span", {}, el("b", { text: `${PRACTICE.length - open}` }), " locked"),
      next ? el("a", { class: "btn btn-primary", href: href(next) }, done ? `Next: ${next.title}` : "Start practising", icon(ICONS.next, 16))
        : el("span", { class: "practice-note", text: open ? "Everything open is solved. Finish more lessons to unlock more." : "Solve your first lesson to open some practice." })));

  const tabs = el("div", { class: "ptabs", role: "tablist", "aria-label": "Course" });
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
    el("span", { class: "node-meta" }, el("span", { text: p.mode === "verify" ? "checklist" : "match the result" }), pips(p.level))));
  }

  function render() {
    const sel = practiceView.course, q = query.trim().toLowerCase();
    const inCourse = sel === "all" ? PRACTICE : courses.find((x) => x.course.id === sel).list;
    tabs.replaceChildren(...[{ id: "all", title: "All courses", list: PRACTICE }, ...courses.map((x) => ({ id: x.course.id, title: x.course.title, list: x.list }))].map((c) =>
      el("button", { class: "ptab", type: "button", role: "tab", "data-course": c.id, "aria-selected": String(c.id === sel), on: { click: () => { practiceView.course = c.id; savePracticeView(); render(); } } },
        el("span", { class: "ptab-name", text: c.title }), el("span", { class: "ptab-count mono", text: `${count(c.list, "done")}/${c.list.length}` }), bar(c.list))));
    filters.replaceChildren(...SHOW.map(([id, label]) => el("button", { class: "pfilter", type: "button", "data-show": id, "aria-pressed": String(practiceView.show === id), on: { click: () => { practiceView.show = id; savePracticeView(); render(); } } },
      label, el("span", { class: "mono", text: `${id === "all" ? inCourse.length : count(inCourse, id)}` }))));

    const keep = (p) => (practiceView.show === "all" || stateOf(p) === practiceView.show) && (!q || `${p.title} ${byId(p.after).title} ${p.objective}`.toLowerCase().includes(q));
    const narrowed = practiceView.show !== "all" || !!q;
    const sections = [];
    for (const { course, list } of courses) {
      if (sel !== "all" && sel !== course.id) continue;
      const tracks = course.tracks.map((t) => ({ t, all: list.filter((p) => p.track === t.id) })).map((x) => ({ ...x, shown: x.all.filter(keep) })).filter((x) => x.shown.length);
      if (!tracks.length) continue;
      if (sel === "all") sections.push(el("h2", { class: "pcourse" }, icon(ICONS.db, 18), `${course.title} course`));
      for (const { t, all, shown } of tracks) {
        // A section starts open when it holds work to do (or when the list has been narrowed); the learner's own choice wins.
        const auto = narrowed || all.some((p) => stateOf(p) === "todo");
        const isOpen = narrowed ? true : practiceView.open[t.id] ?? auto;
        const groups = t.list.map((lesson) => ({ lesson, list: shown.filter((p) => p.after === lesson.id) })).filter((g) => g.list.length);
        const d = el("details", { class: "ptrack", ...(isOpen ? { open: "" } : {}) },
          el("summary", {}, el("span", { class: "ptrack-title" }, icon(ICONS[t.icon] || ICONS.flag, 18), t.title),
            bar(all), el("span", { class: "track-count mono", text: `${count(all, "done")}/${all.length}` }), el("span", { class: "ptrack-caret", "aria-hidden": "true" }, icon(ICONS.next, 14))),
          groups.map(({ lesson, list: ps }) => el("div", { class: "plesson" },
            el("div", { class: "plesson-head" },
              el("a", { href: `#/c/${lesson.id}`, title: "Open the lesson" }, lesson.title),
              el("span", { class: "plesson-note", text: store.isSolved(lesson.id) ? `${count(ps, "done")}/${ps.length}` : "solve this lesson to unlock" })),
            el("ol", { class: "nodes" }, ps.map(card)))));
        if (!narrowed) d.addEventListener("toggle", () => { practiceView.open[t.id] = d.open; savePracticeView(); });
        sections.push(d);
      }
    }
    body.replaceChildren(...(sections.length ? sections : [el("p", { class: "pempty", text: q ? `Nothing matches "${query.trim()}" here.` : practiceView.show === "todo" ? "Nothing to do here right now. Solve more lessons to open more problems." : practiceView.show === "done" ? "Nothing solved here yet." : "Nothing here." })]));
  }
  search.addEventListener("input", () => { query = search.value; render(); });
  render();
  main.replaceChildren(el("div", { class: "page" }, head, el("div", { class: "pnav" }, tabs, el("div", { class: "ptools" }, filters, search)), body));
}

/* ───────────── Reference ───────────── */
function viewReference() {
  main.replaceChildren(el("div", { class: "page narrow" },
    el("header", { class: "page-head" }, el("h1", { text: "SQL reference" }),
      el("p", { class: "lead", text: "The core SQL the MySQL course teaches, on one page, followed by what each course's console really is. Keep it open in another tab while you work." })),
    el("div", { class: "prose" }, md(REFERENCE)),
    el("header", { class: "page-head" }, el("h1", { text: "What runs each console" })),
    el("div", { class: "prose" }, md(CONSOLES)),
    el("header", { class: "page-head", id: "sandbox" }, el("h1", { text: "The MySQL sandbox vs. real MySQL" })),
    el("div", { class: "prose" }, md(SANDBOX))));
}

/* ───────────── Roadmap ───────────── */
function viewRoadmap() {
  main.replaceChildren(el("div", { class: "page narrow" },
    el("header", { class: "page-head" }, el("h1", { text: "Roadmap" }),
      el("p", { class: "lead", text: `${COURSES.length} courses and ${ALL.length} challenges are live. The MySQL course is the complete beginner path; the others assume you know SQL and go deep on one tool or one kind of work.` })),
    el("div", { class: "prose" }, md(`### Recently added
- **PostgreSQL in Depth:** recursive CTEs, LATERAL joins, window frames, materialized views, partitioning, MVCC and row locks, row-level security, and full-text search.
- **Data Warehousing:** facts and dimensions, star-schema queries, ROLLUP, slowly changing dimensions, and loads that are safe to re-run.
- **Application Code:** drivers and cursors, parameterised queries, transactions in code, the N+1 trap, migrations, and a connection pool, in real Python.
- **Key-Value & Caching:** Redis-style keys, expiry, counters and locks, hashes, sorted sets, cache-aside, and cache invalidation.
- **pandas:** reading and writing files, working with SQL, and performance.
- **NoSQL:** schema validation and multi-document transactions.
- **Vector:** hybrid keyword-plus-vector search, re-ranking, and measuring recall.

### Planned next`)),
    el("div", { class: "soon-grid one" }, UPCOMING.map((u, i) => el("article", { class: "soon-card" },
      el("h3", {}, icon(ICONS[u.icon] || ICONS.db, 16), `${i + 1}. ${u.title}`, el("span", { class: "soon-tag", text: "planned" })),
      el("p", { text: u.blurb }))))));
}

/* ───────────── Blank-editor switch (top bar) ───────────── */
const blankBtn = document.querySelector("[data-blank]");
const syncBlank = () => blankBtn.setAttribute("aria-pressed", String(store.blankEditor()));
blankBtn.addEventListener("click", () => {
  store.setBlankEditor(!store.blankEditor());
  syncBlank();
  window.dispatchEvent(new Event("quarry:blank-editor"));
  toast(store.blankEditor() ? "Blank editor on: lessons open with an empty editor" : "Blank editor off: lessons open with their starter");
});
syncBlank();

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
    [{ id: "quarry:" + c.id, front: c.title + "\nWhat was the key idea?", back }],
    { id: "quarry", title: "Quarry", url: "/projects/quarry/" }
  );
}
