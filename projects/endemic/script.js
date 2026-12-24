// Endemic interface: screens, the round loop, saved progress. Rules live in model.js.
(function () {
  "use strict";
  const E = window.Endemic, DATA = E.DATA, TIERS = E.TIERS, Scene = window.EndemicScene;
  const COLORS = ["#9aa7a0", "#6fcf8a", "#5ab8e6", "#b494f5", "#f0a04b", "#ffd75e"]; // tier colours, as in styles.css
  const KEY = "endemic.v1";
  const TIMES = [[20, "20 s"], [30, "30 s"], [45, "45 s"], [0, "No timer"]];
  const FILL = [4, 0, 8, 2, 6, 1, 7, 3, 5]; // order in which range dots fill in
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- saved state -------------------------------------------------------
  // days[date] = {picks: [{n, t} | {n: null}], done}; found[promptId] = [answer names]; seen[promptId] = times played
  let state = { timer: 30, days: {}, found: {}, seen: {}, bestPractice: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") state = Object.assign(state, saved);
    // Forget prompts that have since been removed from the game.
    for (const book of [state.seen, state.found]) for (const id of Object.keys(book)) if (!E.byId.has(id)) delete book[id];
  } catch (e) { /* unreadable storage: start fresh */ }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: play without saving */ }
  }

  const pts = (pick) => (pick && pick.n != null ? TIERS[pick.t].pts : 0);
  const total = (picks) => picks.reduce((s, p) => s + pts(p), 0);
  const squares = (picks) => picks.map((p) => (p.n != null ? TIERS[p.t].emoji : "⬛")).join("");
  function dots(t, large) {
    const on = new Set(FILL.slice(0, TIERS[t].dots));
    let s = '<span class="dots' + (large ? " lg" : "") + '" aria-hidden="true">';
    for (let i = 0; i < 9; i++) s += on.has(i) ? '<i class="on"></i>' : "<i></i>";
    return s + "</span>";
  }
  const wiki = (a) => "https://en.wikipedia.org/wiki/" + encodeURIComponent(a.w.replace(/ /g, "_"));

  // Where a round's answers have carried the traveller. Every round covers the same
  // road, so a short practice round takes longer strides.
  function journey(r) {
    const unit = Scene.END / (r.prompts.length * 100), marks = [];
    let x = 0;
    for (const p of r.picks) if (p.n != null) { x += TIERS[p.t].pts * unit; marks.push({ x, c: COLORS[p.t] }); }
    return { x, marks };
  }
  const selName = (sel) => (sel.topic != null ? DATA.topics[sel.topic].n : sel.pack != null ? DATA.packs[sel.pack] : "Mixed round");

  function streak() {
    let n = 0;
    const d = new Date();
    if (!(state.days[E.dateKey(d)] || {}).done) d.setDate(d.getDate() - 1);
    while ((state.days[E.dateKey(d)] || {}).done) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function foundCount() { return Object.values(state.found).reduce((s, l) => s + l.length, 0); }
  const totalAnswers = DATA.prompts.reduce((s, p) => s + p.answers.length, 0);

  // ---- screens -----------------------------------------------------------
  let screen = "home";
  function show(name) {
    screen = name;
    for (const id of ["home", "play", "results", "guide"]) $(id).hidden = id !== name;
    $("backLink").hidden = name !== "home";
    $("homeBtn").hidden = name === "home";
    window.scrollTo(0, 0);
  }
  function toast(text) {
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    const t = document.createElement("div");
    t.className = "toast"; t.setAttribute("role", "status"); t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  // The prompts a daily round was dealt, as saved when it began.
  function dayPrompts(key) {
    const ids = (state.days[key] || {}).ids;
    return ids && ids.every((id) => E.byId.has(id)) ? ids.map((id) => E.byId.get(id)) : E.dailyPrompts(key);
  }

  // ---- home --------------------------------------------------------------
  function renderHome() {
    const key = E.dateKey(), n = E.dayNumber(key), day = state.days[key];
    const dateText = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    let body;
    if (day && day.done) {
      body = '<div class="daily-row"><div><p class="big">' + total(day.picks) + " <small>/ " + E.ROUND * 100 + '</small></p><p class="squares" aria-hidden="true">' + squares(day.picks) +
        '</p></div><button type="button" class="btn" id="dailyBtn">See results</button></div><p class="hint">A new round arrives at midnight. Practice is open any time.</p>';
    } else if (day && day.picks.length) {
      body = '<div class="daily-row"><p class="hint">You are ' + day.picks.length + " of " + E.ROUND + ' prompts in.</p><button type="button" class="btn primary" id="dailyBtn">Carry on</button></div>';
    } else {
      body = '<div class="daily-row"><p class="hint">Seven prompts, the same for everyone today. One attempt.</p><button type="button" class="btn primary" id="dailyBtn">Play today\'s round</button></div>';
    }
    $("dailyCard").innerHTML = '<p class="eyebrow">Daily #' + n + " · " + esc(dateText) + "</p><h2>Today's round</h2>" + body;
    $("dailyBtn").onclick = () => (day && day.done ? showResults({ mode: "daily", key, prompts: dayPrompts(key), picks: day.picks }, false) : startDaily());

    let packs = '<button type="button" class="btn primary mixed" data-sel="{}">Mixed round <small>a little of every pack</small></button>';
    DATA.packs.forEach((name, pi) => {
      packs += '<div class="pack"><div class="pack-head"><h3>' + esc(name) + " <small>" + DATA.prompts.filter((p) => p.pack === pi).length +
        ' prompts</small></h3><button type="button" class="btn small" data-sel=\'{"pack":' + pi + '}\'>Play pack</button></div><div class="topics">' +
        DATA.topics.map((t, ti) => (t.pack !== pi ? "" : '<button type="button" data-sel=\'{"topic":' + ti + '}\'>' + esc(t.n) + " <small>" +
          DATA.prompts.filter((p) => p.topic === ti).length + "</small></button>")).join("") + "</div></div>";
    });
    $("packs").innerHTML = packs;
    $("packs").querySelectorAll("[data-sel]").forEach((b) => (b.onclick = () => startPractice(JSON.parse(b.dataset.sel))));
    homePano();

    $("timerSeg").innerHTML = TIMES.map(([v, label]) => '<button type="button" role="radio" aria-checked="' + (state.timer === v) + '" data-v="' + v + '">' + label + "</button>").join("");
    $("timerSeg").querySelectorAll("button").forEach((b) => (b.onclick = () => { state.timer = +b.dataset.v; save(); renderHome(); }));

    const seen = Object.keys(state.seen).length;
    $("guideHint").textContent = seen ? "Every answer to the " + seen + " of " + DATA.prompts.length + " prompts you have played." : "Every answer to each prompt you have played. Empty until your first round.";
    const best = Math.max(0, ...Object.values(state.days).filter((d) => d.done).map((d) => total(d.picks)));
    $("stats").innerHTML = "<div><b>" + streak() + "</b><span>day streak</span></div><div><b>" + best + "</b><span>best daily</span></div><div><b>" + foundCount() +
      "</b><span>of " + totalAnswers.toLocaleString() + " answers found</span></div>";
  }

  function homePano() {
    const key = E.dateKey(), day = state.days[key];
    const j = day && day.picks.length ? journey({ prompts: dayPrompts(key), picks: day.picks }) : { x: 0, marks: [] };
    Scene.panorama($("homePano"), j.x, j.marks);
  }

  // ---- a round -----------------------------------------------------------
  let scene = null;
  function travel(walk) {
    if (!scene) scene = Scene.follow($("scene"));
    const j = journey(round);
    walk ? scene.go(j.x, j.marks) : scene.set(j.x, j.marks);
    $("sceneCap").textContent = Scene.zone(j.x).name + " · " + Math.round(j.x) + " of " + Scene.END + " leagues from town";
  }

  let round = null, tick = null, deadline = 0, locked = false, tries = 0;

  function startDaily() {
    const key = E.dateKey();
    const day = state.days[key] || (state.days[key] = { picks: [], done: false });
    if (!day.ids) day.ids = E.dailyPrompts(key).map((p) => p.id);
    round = { mode: "daily", key, prompts: dayPrompts(key), picks: day.picks };
    save();
    show("play"); ask();
  }
  function startPractice(sel) {
    round = { mode: "practice", sel, prompts: E.practicePrompts(sel, state.seen), picks: [] };
    show("play"); ask();
  }

  function renderSteps() {
    $("steps").innerHTML = round.prompts.map((_, i) => {
      const p = round.picks[i];
      const cls = p ? (p.n != null ? "t" + p.t : "miss") : i === round.picks.length ? "now" : "";
      return '<li class="' + cls + '">' + (p ? (p.n != null ? TIERS[p.t].name : "missed") : i === round.picks.length ? "current" : "to come") + "</li>";
    }).join("");
    $("score").textContent = total(round.picks);
  }

  function ask() {
    const i = round.picks.length;
    if (i >= round.prompts.length) return finish();
    const p = round.prompts[i];
    locked = false; tries = 0;
    renderSteps();
    $("promptMeta").textContent = "Prompt " + (i + 1) + " of " + round.prompts.length + " · " + DATA.packs[p.pack] + " · " + DATA.topics[p.topic].n;
    travel(false);
    $("promptText").textContent = p.q;
    $("reveal").hidden = true; $("reveal").innerHTML = "";
    $("answerForm").hidden = false; $("skipBtn").hidden = false; $("feedback").hidden = false;
    $("feedback").textContent = ""; $("feedback").className = "feedback";
    $("answer").value = ""; $("answer").focus({ preventScroll: true });
    window.scrollTo(0, 0);
    clearInterval(tick);
    const t = $("timer");
    t.className = "timer" + (state.timer ? "" : " off");
    $("timerFill").style.width = "100%";
    if (state.timer) {
      deadline = performance.now() + state.timer * 1000;
      $("timerNum").textContent = state.timer + " s";
      tick = setInterval(() => {
        const left = deadline - performance.now();
        $("timerFill").style.width = Math.max(0, (left / (state.timer * 1000)) * 100) + "%";
        $("timerNum").textContent = Math.max(0, Math.ceil(left / 1000)) + " s";
        t.classList.toggle("low", left < 6000);
        if (left <= 0) lock(null, "time");
      }, 100);
    }
  }

  function submit() {
    if (locked) return;
    const p = round.prompts[round.picks.length], text = $("answer").value.trim();
    const m = E.match(p, text);
    if (m.kind === "empty") return;
    if (m.kind === "answer") return lock(m, text);
    tries++;
    const fb = $("feedback");
    fb.className = "feedback" + (m.kind === "trap" ? " trap" : "");
    fb.innerHTML = m.kind === "trap" ? "<b>" + esc(text) + "</b> does not count. " + esc(m.why) + " Try another."
      : "<b>" + esc(text) + "</b> is not on the list. Check the spelling or try another.";
    const f = $("answerForm");
    f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
    $("answer").value = ""; $("answer").focus({ preventScroll: true });
  }

  // m is a match result, or null when the prompt was passed or timed out.
  function lock(m, typed) {
    if (locked) return;
    locked = true;
    clearInterval(tick);
    const i = round.picks.length, p = round.prompts[i];
    const pick = m ? { n: m.answer.n, t: m.answer.t } : { n: null };
    let fresh = false;
    if (m) {
      const list = state.found[p.id] || (state.found[p.id] = []);
      fresh = !list.includes(m.answer.n);
      if (fresh) list.push(m.answer.n);
    }
    round.picks.push(pick);
    state.seen[p.id] = (state.seen[p.id] || 0) + 1;
    if (round.mode === "daily" && round.picks.length === round.prompts.length) state.days[round.key].done = true;
    save();
    renderSteps();
    travel(true);
    $("answerForm").hidden = true; $("skipBtn").hidden = true; $("feedback").hidden = true;
    $("timer").classList.add("off");
    const last = round.picks.length === round.prompts.length;
    const next = '<button type="button" class="btn primary" id="nextBtn">' + (last ? "See results" : "Next prompt") + "</button>";
    let html;
    if (m) {
      const a = m.answer, tier = TIERS[a.t], r = E.rarity(p, a);
      const strip = p.answers.map((x) => '<i class="tier-' + x.t + (x === a ? " me" : "") + '"></i>').join("");
      html = '<article class="specimen tier-' + a.t + '"><div class="top"><span class="tier">' + dots(a.t, true) + tier.name + '</span><span class="pts">+' + tier.pts + "</span></div>" +
        "<h3>" + esc(a.n) + (fresh ? '<span class="tag">New find</span>' : "") + "</h3>" +
        (m.typo ? '<p class="typed">Read from “' + esc(typed) + "”</p>" : "") + (a.o ? '<p class="note">' + esc(a.o) + "</p>" : "") +
        '<p class="fact">' + esc(a.f) + ' <a href="' + wiki(a) + '" target="_blank" rel="noopener">Wikipedia</a></p>' +
        '<p class="rank">' + (a.i === 0 ? "The best-known answer of " + p.answers.length + "." : a.t === 5 ? "The least-known answer of " + p.answers.length + "." : "Less well known than " + r + "% of the " + p.answers.length + " answers.") + "</p>" +
        '<div class="strip" aria-hidden="true">' + strip + '</div><div class="strip-ends" aria-hidden="true"><span>best known</span><span>least known</span></div></article>';
    } else {
      const common = p.answers[0], holo = p.answers.find((x) => x.t === 5);
      html = '<article class="specimen"><div class="top"><span class="tier">' + (typed === "time" ? "Out of time" : "Passed") + '</span><span class="pts">+0</span></div>' +
        '<p class="fact">The best-known answer was <b>' + esc(common.n) + "</b>. The Holotype, worth 100, was <b>" + esc(holo.n) + "</b>.</p>" +
        '<p class="fact">' + esc(holo.f) + ' <a href="' + wiki(holo) + '" target="_blank" rel="noopener">Wikipedia</a></p></article>';
    }
    $("reveal").innerHTML = html + next;
    $("reveal").hidden = false;
    $("nextBtn").onclick = ask;
    $("nextBtn").focus({ preventScroll: true });
  }

  function finish() {
    clearInterval(tick);
    if (round.mode === "practice") state.bestPractice = Math.max(state.bestPractice, total(round.picks));
    save();
    showResults(round, true);
  }

  // ---- answer lists (results and field guide) ----------------------------
  function answersHtml(p) {
    const found = new Set(state.found[p.id] || []);
    let html = '<div class="answers">';
    for (let t = 5; t >= 0; t--) {
      const list = p.answers.filter((a) => a.t === t);
      if (!list.length) continue;
      html += '<div class="tier-' + t + '"><h4>' + dots(t) + TIERS[t].name + " <small>" + TIERS[t].pts + " pts</small></h4><ul>" +
        list.map((a) => '<li><button type="button" aria-pressed="false" data-i="' + a.i + '" class="' + (found.has(a.n) ? "found" : "") + '"><span>' + esc(a.n) + (found.has(a.n) ? " ✓" : "") + "</span></button></li>").join("") + "</ul></div>";
    }
    html += '<p class="detail" hidden></p>';
    if (p.traps.length) html += '<p class="traps"><b>Traps.</b> ' + p.traps.map((t) => esc(t.why)).join(" ") + "</p>";
    return html + "</div>";
  }
  // Fill an entry's answer list the first time it is opened, and wire its buttons.
  function wireEntries(root) {
    root.querySelectorAll("details.entry").forEach((d) => {
      d.addEventListener("toggle", () => {
        if (!d.open || d.querySelector(".answers")) return;
        const p = E.byId.get(d.dataset.id);
        d.insertAdjacentHTML("beforeend", answersHtml(p));
        const detail = d.querySelector(".detail");
        d.querySelectorAll(".answers button").forEach((b) => (b.onclick = () => {
          const a = p.answers[+b.dataset.i], was = b.getAttribute("aria-pressed") === "true";
          d.querySelectorAll(".answers button").forEach((x) => x.setAttribute("aria-pressed", "false"));
          detail.hidden = was;
          if (was) return;
          b.setAttribute("aria-pressed", "true");
          detail.innerHTML = "<b>" + esc(a.n) + ".</b> " + (a.o ? "<i>" + esc(a.o) + ".</i> " : "") + esc(a.f) + ' <a href="' + wiki(a) + '" target="_blank" rel="noopener">Wikipedia</a>';
        }));
      });
    });
  }
  function entryHtml(p, pick) {
    const found = (state.found[p.id] || []).length;
    let mine = "";
    if (pick) {
      mine = pick.n != null ? '<span class="mine"><b>' + esc(pick.n) + '</b><span class="chip tier-' + pick.t + '">' + dots(pick.t) + TIERS[pick.t].name + "</span></span>"
        : '<span class="mine">No answer</span>';
    } else {
      mine = '<span class="mine">' + found + " of " + p.answers.length + " found</span>";
    }
    return '<details class="entry" data-id="' + p.id + '"><summary><span class="q">' + esc(p.q) + "</span>" + mine +
      (pick ? '<span class="pts">' + pts(pick) + "</span>" : "") + '<span class="more">Show all ' + p.answers.length + " answers</span></summary></details>";
  }

  // ---- results -----------------------------------------------------------
  function shareText(r) {
    return "Endemic #" + E.dayNumber(r.key) + " · " + total(r.picks) + "/" + r.prompts.length * 100 + "\n" + squares(r.picks) + "\nhttps://khaledkorfali.com/projects/endemic/";
  }
  function copy(text) {
    const done = () => toast("Copied to the clipboard");
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { /* fall through */ }
      ta.remove();
      ok ? done() : toast("Could not copy. Select the score and copy it by hand.");
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  let shown = null; // the journey on the results screen, kept for redrawing on resize
  function showResults(r, justPlayed) {
    const score = total(r.picks), max = r.prompts.length * 100, daily = r.mode === "daily";
    const title = daily ? "Daily #" + E.dayNumber(r.key) : "Practice · " + selName(r.sel), j = journey(r);
    const line = daily ? (streak() > 1 ? streak() + "-day streak. " : "") + "Come back tomorrow for a new round."
      : score >= state.bestPractice && score > 0 && justPlayed ? "Your best practice round so far." : "Best practice round: " + state.bestPractice + ".";
    $("results").innerHTML = '<canvas class="pano" id="resPano" role="img" aria-label="Your journey: ' + esc(Scene.zone(j.x).name) + '"></canvas><div class="res-hero"><p class="eyebrow">' + esc(title) + '</p><p class="total">' + score + " <small>/ " + max + '</small></p><p class="verdict">' + esc(Scene.zone(j.x).line) +
      '</p><p class="squares" aria-hidden="true">' + squares(r.picks) + '</p><p class="hint">' + esc(line) + '</p></div><div class="actions center">' +
      (daily ? '<button type="button" class="btn primary" id="shareBtn">Share score</button>' : '<button type="button" class="btn primary" id="againBtn">Another round</button>') +
      '<button type="button" class="btn" id="menuBtn">Menu</button></div><p class="hint">Open a prompt to see everything that counted, and what it was worth.</p>' +
      r.prompts.map((p, i) => entryHtml(p, r.picks[i])).join("");
    wireEntries($("results"));
    if (daily) $("shareBtn").onclick = () => copy(shareText(r)); else $("againBtn").onclick = () => startPractice(r.sel);
    $("menuBtn").onclick = goHome;
    show("results");
    shown = j;
    Scene.panorama($("resPano"), j.x, j.marks);
  }

  // ---- field guide -------------------------------------------------------
  function showGuide() {
    const seen = DATA.prompts.filter((p) => state.seen[p.id]);
    let html = '<div class="guide-head"><h1>Field guide</h1><p class="hint">' + foundCount() + " of " + totalAnswers.toLocaleString() + " answers found, across " + seen.length + " of " + DATA.prompts.length +
      ' prompts played. A prompt opens here once you have met it in a round.</p><div class="meter"><i style="width:' + (foundCount() / totalAnswers) * 100 + '%"></i></div></div>';
    DATA.packs.forEach((pack, pi) => {
      html += '<h2 class="guide-pack">' + esc(pack) + "</h2>";
      DATA.topics.forEach((t, ti) => {
        if (t.pack !== pi) return;
        const ps = DATA.prompts.filter((p) => p.topic === ti);
        html += '<h3 class="guide-topic">' + esc(t.n) + "<small>" + ps.filter((p) => state.seen[p.id]).length + " of " + ps.length + " played</small></h3>" +
          ps.map((p) => (state.seen[p.id] ? entryHtml(p, null) : '<div class="entry locked"><span class="q">Not met yet</span><span>' + p.answers.length + " answers</span></div>")).join("");
      });
    });
    $("guide").innerHTML = html;
    wireEntries($("guide"));
    show("guide");
  }

  function goHome() {
    if (screen === "play" && round && !locked && round.picks.length < round.prompts.length) {
      // Leaving mid-prompt counts as a pass, so a daily prompt cannot be re-read and retried.
      if (!window.confirm("Leave this round? The current prompt will count as passed.")) return;
      lock(null, "pass");
    }
    clearInterval(tick);
    round = null;
    show("home"); renderHome();
  }

  // ---- wiring ------------------------------------------------------------
  $("answerForm").addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  $("skipBtn").onclick = () => lock(null, "pass");
  $("homeBtn").onclick = goHome;
  $("guideBtn").onclick = showGuide;
  $("helpBtn").onclick = () => $("help").showModal();
  $("help").addEventListener("click", (e) => { if (e.target === $("help")) $("help").close(); });
  $("tierList").innerHTML = TIERS.map((t, i) => '<li class="tier-' + i + '">' + dots(i) + "<b>" + t.name + '</b><span class="p">' + t.pts + '</span><span class="n">' + esc(t.note) + "</span></li>").join("");

  renderHome();
  window.addEventListener("resize", () => {
    if (screen === "home") homePano();
    if (screen === "results" && shown && $("resPano")) Scene.panorama($("resPano"), shown.x, shown.marks);
  });
  if (!Object.keys(state.seen).length && !Object.keys(state.days).length) $("help").showModal();

  // For testing from the console.
  E.ui = { state: () => state, round: () => round, submit, lock };
})();
