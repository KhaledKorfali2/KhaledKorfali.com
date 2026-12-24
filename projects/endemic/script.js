// Endemic interface: screens, the round loop, saved progress. Rules live in model.js.
(function () {
  "use strict";
  const E = window.Endemic, DATA = E.DATA, TIERS = E.TIERS, Scene = window.EndemicScene;
  const COLORS = ["#9aa7a0", "#6fcf8a", "#5ab8e6", "#b494f5", "#f0a04b", "#ffd75e"]; // tier colours, as in styles.css
  const KEY = "endemic.v1";
  const TIMES = [[20, "20 s"], [30, "30 s"], [45, "45 s"], [0, "No timer"]];
  // Each tier is drawn as the country its answers reach: town, fields, orchards, cedars, the night wilds, the bloom.
  const TIER_ART = [
    '<path d="M4 11l8-6 8 6v8H4z"/><path d="M10 19v-5h4v5"/>',
    '<path d="M12 21V6M12 10 8.500 7M12 10l3.5-3M12 14l-3.5-3M12 14l3.5-3M12 18l-3.5-3M12 18l3.5-3"/>',
    '<circle cx="12" cy="9" r="5.5"/><path d="M12 14.500V21M9 21h6"/>',
    '<path d="M12 3v18M5 17h14M7 12.500h10M9 8h6"/>',
    '<path d="M18.500 14.500A7.500 7.500 0 0 1 9 5a7.500 7.500 0 1 0 9.500 9.500z"/><path d="M17 3.500v3M15.500 5h3"/>',
    '<circle cx="12" cy="12" r="2.200" fill="currentColor"/>' + [0, 60, 120, 180, 240, 300].map((a) => '<ellipse cx="12" cy="5.800" rx="2.200" ry="3.300" transform="rotate(' + a + ' 12 12)"/>').join("")
  ];
  const PACK_ART = {
    "Biology": ["#8fd694", '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14z"/><path d="M5 19l8-8"/>'],
    "Islamic knowledge": ["#5cc8b8", '<rect x="6.500" y="6.500" width="11" height="11"/><rect x="6.500" y="6.500" width="11" height="11" transform="rotate(45 12 12)"/>'],
    "Agriculture": ["#e6b450", '<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 15c0-3 2.500-5 7-5 0 3-3 5-7 5z"/>'],
    "Lebanon": ["#ef6f6c", '<path d="M12 3v18M5 17h14M7 12.500h10M9 8h6"/>']
  };
  const svg = (art) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">' + art + "</svg>";
  const badge = (t, cls) => '<span class="badge tier-' + t + (cls ? " " + cls : "") + '">' + svg(TIER_ART[t]) + "</span>";
  const packArt = (pi) => PACK_ART[DATA.packs[pi]] || ["#94a39b", '<circle cx="12" cy="12" r="7"/>'];
  const packIcon = (pi) => '<span class="pack-icon" style="--pc:' + packArt(pi)[0] + '">' + svg(packArt(pi)[1]) + "</span>";
  // The round so far as a row of badges, for the eye; the emoji row is kept for sharing as text.
  const badges = (picks, cls) => '<p class="badges' + (cls ? " " + cls : "") + '" aria-hidden="true">' + picks.map((p) => (p.n != null ? badge(p.t) : '<span class="badge miss"></span>')).join("") + "</p>";
  function countTo(el, to, ms, prefix) {
    const from = parseInt(String(el.textContent).replace(/\D/g, ""), 10) || 0, t0 = performance.now();
    if (from === to || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) { el.textContent = (prefix || "") + to; return; }
    const step = () => {
      const q = Math.min(1, (performance.now() - t0) / ms);
      el.textContent = (prefix || "") + Math.round(from + (to - from) * (1 - Math.pow(1 - q, 3)));
      if (q < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function replayClass(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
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
  const wiki = (a) => "https://en.wikipedia.org/wiki/" + encodeURIComponent(a.w.replace(/ /g, "_"));

  // Where a round's answers have carried the traveller. Every round covers the same
  // road, so a short practice round takes longer strides.
  function journey(r) {
    const unit = Scene.END / (r.prompts.length * 100), marks = [];
    let x = 0;
    for (const p of r.picks) if (p.n != null) { x += TIERS[p.t].pts * unit; marks.push({ x, c: COLORS[p.t], gold: p.t === 5 }); }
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
    if (name !== "play") document.body.style.setProperty("--glow", Scene.sky(name === "results" && shown ? shown.x : 120));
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
      body = '<div class="daily-row"><div><p class="big">' + total(day.picks) + " <small>/ " + E.ROUND * 100 + '</small></p>' + badges(day.picks) + '</div><button type="button" class="btn" id="dailyBtn">See results</button></div><p class="hint">A new round arrives at midnight. Practice is open any time.</p>';
    } else if (day && day.picks.length) {
      body = '<div class="daily-row"><p class="hint">You are ' + day.picks.length + " of " + E.ROUND + ' prompts in.</p><button type="button" class="btn primary" id="dailyBtn">Carry on</button></div>';
    } else {
      body = '<div class="daily-row"><p class="hint">Seven prompts, the same for everyone today. One attempt.</p><button type="button" class="btn primary pulse" id="dailyBtn">Play today\'s round</button></div>';
    }
    $("dailyCard").innerHTML = '<p class="eyebrow">Daily #' + n + " · " + esc(dateText) + "</p><h2>Today's round</h2>" + body;
    $("dailyBtn").onclick = () => (day && day.done ? showResults({ mode: "daily", key, prompts: dayPrompts(key), picks: day.picks }, false) : startDaily());

    let packs = '<button type="button" class="btn primary mixed" data-sel="{}">Mixed round <small>a little of every pack</small></button>';
    DATA.packs.forEach((name, pi) => {
      const mine = DATA.prompts.filter((p) => p.pack === pi), all = mine.reduce((n, p) => n + p.answers.length, 0), got = mine.reduce((n, p) => n + (state.found[p.id] || []).length, 0);
      packs += '<div class="pack" style="--pc:' + packArt(pi)[0] + '"><div class="pack-head">' + packIcon(pi) + "<div><h3>" + esc(name) + '</h3><p class="hint">' + mine.length + " prompts · " + got + " of " + all.toLocaleString() +
        ' answers found</p></div><button type="button" class="btn small" data-sel=\'{"pack":' + pi + '}\'>Play</button></div><div class="meter"><i style="width:' + (got / all) * 100 + '%"></i></div><div class="topics">' +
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

  let homeStrip = null;
  function homePano() {
    const key = E.dateKey(), day = state.days[key];
    const j = day && day.picks.length ? journey({ prompts: dayPrompts(key), picks: day.picks }) : { x: 0, marks: [] };
    if (!homeStrip) homeStrip = Scene.strip($("homePano"));
    homeStrip.set(j.x, j.marks);
  }

  // ---- a round -----------------------------------------------------------
  let scene = null, zoneTimer = 0;
  // Move the traveller to where the round stands. answer is the tier just scored, when there is one.
  function travel(walk, tier) {
    if (!scene) scene = Scene.follow($("scene"));
    const j = journey(round), from = Scene.zone(scene.at()), to = Scene.zone(j.x);
    if (walk) scene.go(j.x, j.marks, tier == null ? {} : { tier, plant: true, label: "+" + TIERS[tier].pts, color: COLORS[tier] });
    else scene.set(j.x, j.marks);
    $("sceneCap").textContent = to.name + " · " + Math.round(j.x) + " of " + Scene.END + " leagues from town";
    $("zoneName").textContent = to.name;
    countTo($("dist"), Math.round(j.x), 900);
    $("trackFill").style.width = (j.x / Scene.END) * 100 + "%";
    document.body.style.setProperty("--glow", Scene.sky(j.x));
    clearTimeout(zoneTimer);
    const banner = $("zoneBanner");
    banner.hidden = true;
    if (walk && from !== to) {
      banner.innerHTML = "<small>Now entering</small>" + esc(to.name);
      zoneTimer = setTimeout(() => { banner.hidden = false; zoneTimer = setTimeout(() => (banner.hidden = true), 2600); }, 700);
    }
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
    countTo($("score"), total(round.picks), 700);
  }

  function ask() {
    const i = round.picks.length;
    if (i >= round.prompts.length) return finish();
    const p = round.prompts[i];
    locked = false; tries = 0;
    renderSteps();
    $("promptMeta").innerHTML = '<span class="pack-pill" style="--pc:' + packArt(p.pack)[0] + '">' + svg(packArt(p.pack)[1]) + esc(DATA.packs[p.pack]) + "</span><span>" +
      esc(DATA.topics[p.topic].n) + " · " + (i + 1) + " of " + round.prompts.length + "</span>";
    travel(false);
    $("promptText").textContent = p.q;
    replayClass($("promptText"), "enter");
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
    if (scene) scene.emote(m.kind === "trap" ? "!" : "?");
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
    travel(true, m ? m.answer.t : null);
    if (!m && scene) scene.emote("…");
    $("answerForm").hidden = true; $("skipBtn").hidden = true; $("feedback").hidden = true;
    $("timer").classList.add("off");
    const last = round.picks.length === round.prompts.length;
    const next = '<button type="button" class="btn primary" id="nextBtn">' + (last ? "See results" : "Next prompt") + "</button>";
    let html;
    if (m) {
      const a = m.answer, tier = TIERS[a.t], r = E.rarity(p, a);
      const strip = p.answers.map((x) => '<i class="tier-' + x.t + (x === a ? " me" : "") + '"></i>').join("");
      html = '<article class="specimen tier-' + a.t + (a.t === 5 ? " holo" : "") + '"><div class="top"><span class="tier">' + badge(a.t, "lg") + "<span>" + tier.name + "<small>" + esc(Scene.zone(journey(round).x).name) + '</small></span></span><span class="pts" id="gain">+0</span></div>' +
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
    if (m) {
      const t = m.answer.t, box = $("reveal").firstElementChild.getBoundingClientRect();
      countTo($("gain"), TIERS[t].pts, 500 + t * 120, "+");
      Scene.confetti(box.left + box.width / 2, Math.min(box.top + 30, window.innerHeight - 40), [COLORS[t], "#fff6d8", COLORS[t], "#c8e66a"], [0, 0, 14, 30, 55, 120][t], t === 5);
    }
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
      html += '<div class="tier-' + t + '"><h4>' + badge(t, "sm") + TIERS[t].name + " <small>" + TIERS[t].pts + " pts</small></h4><ul>" +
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
      mine = pick.n != null ? '<span class="mine"><b>' + esc(pick.n) + '</b><span class="chip tier-' + pick.t + '">' + badge(pick.t, "sm") + TIERS[pick.t].name + "</span></span>"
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
    $("results").innerHTML = '<div class="res-stage"><canvas class="pano" id="resPano" role="img" aria-label="Your journey: ' + esc(Scene.zone(j.x).name) + '"></canvas></div><div class="res-hero"><p class="eyebrow">' + esc(title) +
      '</p><p class="total"><span id="resTotal">' + (justPlayed ? 0 : score) + "</span> <small>/ " + max + '</small></p><p class="verdict" id="verdict">' + esc(Scene.zone(j.x).line) +
      "</p>" + badges(r.picks, justPlayed ? "wait" : "") + '<p class="hint">' + esc(line) + '</p></div><div class="actions center">' +
      (daily ? '<button type="button" class="btn primary" id="shareBtn">Share score</button>' : '<button type="button" class="btn primary" id="againBtn">Another round</button>') +
      '<button type="button" class="btn" id="menuBtn">Menu</button></div><p class="hint">Open a prompt to see everything that counted, and what it was worth.</p>' +
      r.prompts.map((p, i) => entryHtml(p, r.picks[i])).join("");
    wireEntries($("results"));
    if (daily) $("shareBtn").onclick = () => copy(shareText(r)); else $("againBtn").onclick = () => startPractice(r.sel);
    $("menuBtn").onclick = goHome;
    shown = j;
    show("results");
    resStrip = Scene.strip($("resPano"));
    if (!justPlayed) return resStrip.set(j.x, j.marks);
    // Walk the whole road again, with the score and the badges keeping pace.
    const slots = [...$("results").querySelectorAll(".badges .badge")], scored = r.picks.map((p, i) => (p.n != null ? i : -1)).filter((i) => i >= 0);
    const verdict = $("verdict"), totalEl = $("resTotal");
    verdict.classList.add("wait");
    resStrip.replay(j.x, j.marks, {
      onStep: (q) => { if (totalEl.isConnected) totalEl.textContent = Math.round(score * q); },
      onMark: (i) => { if (slots[scored[i]]) slots[scored[i]].classList.add("in"); },
      onDone: () => {
        if (!verdict.isConnected) return;
        totalEl.textContent = score;
        slots.forEach((el) => el.classList.add("in"));
        verdict.classList.remove("wait");
        replayClass(totalEl.parentNode, "land");
        const box = totalEl.getBoundingClientRect(), share = score / max;
        if (share >= 0.45) Scene.confetti(box.left + box.width / 2, box.top + box.height / 2, [COLORS[5], COLORS[4], COLORS[3], "#fff6d8", "#c8e66a"], Math.round(40 + share * 140), share >= 0.8);
      }
    });
  }
  let resStrip = null;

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
  $("tierList").innerHTML = TIERS.map((t, i) => '<li class="tier-' + i + '">' + badge(i, "sm") + "<b>" + t.name + '</b><span class="p">' + t.pts + '</span><span class="n">' + esc(t.note) + "</span></li>").join("");

  renderHome();
  if (!Object.keys(state.seen).length && !Object.keys(state.days).length) $("help").showModal();

  // For testing from the console.
  E.ui = { state: () => state, round: () => round, submit, lock };
})();
