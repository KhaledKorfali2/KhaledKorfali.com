/* Lumen: a grid puzzle about steering light. The rules are in model.js; this
   file draws the board, handles dragging pieces, and keeps progress.

   Everything is drawn on one canvas: the board, the beams, and the tray of
   pieces underneath it. */
(function () {
  "use strict";

  const M = window.LumenModel, LEVELS = window.LUMEN_LEVELS;
  const TAU = Math.PI * 2, KEY = "lumen.v1";
  const canvas = document.getElementById("stage"), ctx = canvas.getContext("2d");
  const sub = document.getElementById("sub"), hint = document.getElementById("hint");

  // What each mix of red (1), green (2) and blue (4) looks like.
  const COLOUR = { 1: "#ff5a52", 2: "#55f07c", 4: "#5a94ff", 3: "#ffe45c", 5: "#ff66e6", 6: "#5cecff", 7: "#ffffff" };
  const NAME = { 1: "red", 2: "green", 4: "blue", 3: "yellow", 5: "magenta", 6: "cyan", 7: "white" };
  const ORDER = ["mirror", "splitter", "prism", "red", "green", "blue"];      // tray order
  const LABEL = { mirror: "Mirror", splitter: "Splitter", prism: "Prism", red: "Red filter", green: "Green filter", blue: "Blue filter" };

  /* ── Saved progress and sound ── */
  let save = { done: {}, sound: true };
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.done) save = Object.assign(save, s); } catch (err) { /* start fresh */ }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (err) { /* storage unavailable */ } }
  const unlocked = function (i) { return i < 2 || save.done[i] || save.done[i - 1] || save.done[i - 2]; };

  let audio = null;
  function wake() {
    if (audio || !save.sound) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { try { audio = new AC(); } catch (err) { audio = null; } }
  }
  function tone(freq, start, length, type, volume) {
    if (!save.sound || !audio) return;
    const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + start;
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(volume || 0.07, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
    o.connect(g); g.connect(audio.destination);
    o.start(t0); o.stop(t0 + length + 0.02);
  }
  const SOUNDS = {
    place: function () { tone(420, 0, 0.09, "triangle", 0.06); },
    turn: function () { tone(620, 0, 0.06, "triangle", 0.05); },
    lift: function () { tone(300, 0, 0.07, "triangle", 0.04); },
    lit: function (n) { tone([659, 784, 988, 1175][n % 4], 0, 0.25, "sine", 0.08); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.1 + i * 0.09, 0.45, "sine", 0.08); }); }
  };

  /* ── The level in play ── */
  let index = 0, level = null, fixed = null;
  let pieces = {};            // cell index → { t, o, hinted }
  let trace = null, wasLit = [], solved = false, solvedAt = 0;
  let picked = null;          // a tray piece chosen by tapping, waiting for a cell
  let drag = null;            // { t, o, from, x, y, moved, sx, sy }

  function trayLeft(t) {
    let used = 0;
    Object.keys(pieces).forEach(function (k) { if (pieces[k].t === t) used++; });
    return (level.tray[t] || 0) - used;
  }
  function loadLevel(i) {
    index = Math.max(0, Math.min(LEVELS.length - 1, i));
    level = LEVELS[index];
    fixed = M.board(level);
    pieces = {}; picked = null; drag = null; solved = false;
    document.getElementById("result").hidden = true;
    save.last = index; persist();
    sub.textContent = "Level " + (index + 1) + " of " + LEVELS.length;
    if (level.tip) { hint.textContent = level.tip; hint.classList.remove("hidden"); } else { hint.textContent = ""; hint.classList.add("hidden"); }
    layout();
    update(true);
  }

  // Re-run the light and react to what changed.
  function update(quiet) {
    trace = M.trace(level, fixed, pieces, true);
    const nowLit = level.targets.map(function (t, i) { return trace.lit[i] === t.c; });
    if (!quiet) nowLit.forEach(function (on, i) { if (on && !wasLit[i]) SOUNDS.lit(i); });
    wasLit = nowLit;
    const allUsed = ORDER.every(function (t) { return trayLeft(t) === 0; });
    if (trace.solved && !solved) {
      solved = true; solvedAt = performance.now();
      SOUNDS.win();
      save.done[index] = true; persist();
      const last = index === LEVELS.length - 1;
      document.getElementById("resEyebrow").textContent = "Level " + (index + 1);
      document.getElementById("resLine").textContent = allUsed ? "Every target lit." : "Every target lit, with a piece to spare.";
      document.getElementById("nextBtn").textContent = last ? "All levels" : "Next level";
      setTimeout(function () { if (solved) { document.getElementById("result").hidden = false; document.getElementById("nextBtn").focus({ preventScroll: true }); } }, 900);
    } else if (!trace.solved) {
      solved = false;
      document.getElementById("result").hidden = true;
    }
  }

  /* ── Layout ── */
  let W = 0, H = 0, dpr = 1, cell = 60, bx = 0, by = 0, trayY = 0, traySlots = [];
  function layout() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (!level) return;
    // A level's tip sits under the top bar, so the board starts lower while it is showing.
    const tipShowing = hint.textContent && !hint.classList.contains("hidden");
    const top = tipShowing ? Math.max(104, hint.getBoundingClientRect().bottom + 10) : 66, bottom = 84, gap = 16;
    const types = ORDER.filter(function (t) { return level.tray[t]; });
    // The tray sits under the board; both have to fit between the top bar and the dock.
    cell = Math.floor(Math.min((W - 20) / level.w, (H - top - bottom - gap) / (level.h + 1.15), 84));
    const boardW = cell * level.w, boardH = cell * level.h, trayH = cell * 1.05;
    bx = Math.round((W - boardW) / 2);
    by = Math.round(top + (H - top - bottom - boardH - gap - trayH) / 2);
    trayY = by + boardH + gap;
    const slot = Math.min(cell, (W - 20) / types.length);
    const x0 = (W - slot * types.length) / 2;
    traySlots = types.map(function (t, i) { return { t: t, x: x0 + i * slot, y: trayY, s: slot }; });
  }
  function cellAt(px, py) {
    const x = Math.floor((px - bx) / cell), y = Math.floor((py - by) / cell);
    if (x < 0 || y < 0 || x >= level.w || y >= level.h) return -1;
    return x + y * level.w;
  }
  function slotAt(px, py) {
    for (const s of traySlots) if (px >= s.x && px < s.x + s.s && py >= s.y && py < s.y + s.s) return s;
    return null;
  }
  const centre = function (k) { return [bx + (k % level.w + 0.5) * cell, by + (Math.floor(k / level.w) + 0.5) * cell]; };

  /* ── Drawing ── */
  function rounded(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  // Draw a piece centred on (x, y) at size s.
  function drawPiece(p, x, y, s, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    const r = s * 0.34;
    if (p.t === "mirror" || p.t === "splitter") {
      const dir = p.o ? 1 : -1;       // "\" or "/"
      if (p.t === "splitter") {
        ctx.fillStyle = "rgba(170,215,255,0.13)"; ctx.strokeStyle = "rgba(190,225,255,0.5)"; ctx.lineWidth = 1.5;
        rounded(-r, -r, r * 2, r * 2, 5); ctx.fill(); ctx.stroke();
        ctx.setLineDash([s * 0.08, s * 0.07]);
      }
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = s * 0.15;
      ctx.beginPath(); ctx.moveTo(-r, -r * dir); ctx.lineTo(r, r * dir); ctx.stroke();
      ctx.strokeStyle = p.t === "mirror" ? "#e3e9f5" : "#bfe3ff"; ctx.lineWidth = s * 0.085;
      ctx.beginPath(); ctx.moveTo(-r, -r * dir); ctx.lineTo(r, r * dir); ctx.stroke();
      ctx.setLineDash([]);
    } else if (p.t === "prism") {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3; ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15 + r * 0.12); }
      ctx.closePath();
      const g = ctx.createLinearGradient(-r, 0, r, 0);
      g.addColorStop(0, "rgba(255,90,82,0.5)"); g.addColorStop(0.5, "rgba(85,240,124,0.5)"); g.addColorStop(1, "rgba(90,148,255,0.5)");
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "rgba(235,245,255,0.9)"; ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.stroke();
    } else {
      const c = COLOUR[M.FILTERS[p.t]];
      ctx.fillStyle = c + "55"; ctx.strokeStyle = c; ctx.lineWidth = 2.2;
      rounded(-r * 0.95, -r * 0.95, r * 1.9, r * 1.9, s * 0.1); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, s * 0.07, 0, TAU); ctx.fill();
    }
    if (p.hinted) { ctx.fillStyle = "#9be7ff"; ctx.beginPath(); ctx.arc(r, -r, s * 0.055, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#07080c"; ctx.fillRect(0, 0, W, H);
    if (!level) return;
    const t = now / 1000, pad = Math.max(2, cell * 0.045);

    // Board cells.
    for (let k = 0; k < level.w * level.h; k++) {
      const x = bx + (k % level.w) * cell, y = by + Math.floor(k / level.w) * cell, f = fixed[k];
      if (f && f.t === "wall") {
        ctx.fillStyle = "#2a2e3a"; rounded(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.14); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.1)"; ctx.lineWidth = 1; ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.035)"; rounded(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.14); ctx.fill();
      }
    }
    // Where a dragged or chosen piece can go.
    const hover = drag && drag.moved ? cellAt(drag.x, drag.y) : -1;
    if (hover >= 0 && !fixed[hover] && (!pieces[hover] || hover === drag.from)) {
      const c = centre(hover);
      ctx.strokeStyle = "rgba(155,231,255,0.8)"; ctx.lineWidth = 2;
      rounded(c[0] - cell / 2 + pad, c[1] - cell / 2 + pad, cell - pad * 2, cell - pad * 2, cell * 0.14); ctx.stroke();
    }

    // Light.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    trace.segments.forEach(function (s) {
      const x1 = bx + (s[0] + 0.5) * cell, y1 = by + (s[1] + 0.5) * cell, x2 = bx + (s[2] + 0.5) * cell, y2 = by + (s[3] + 0.5) * cell;
      const c = COLOUR[s[4]];
      ctx.strokeStyle = c; ctx.shadowColor = c;
      ctx.globalAlpha = 0.28; ctx.lineWidth = cell * 0.2; ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = 0.95; ctx.lineWidth = cell * 0.07; ctx.shadowBlur = cell * 0.22 * dpr;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // Bright dashes travelling along the beam show which way the light is going.
      ctx.shadowBlur = 0; ctx.globalAlpha = 0.5; ctx.lineWidth = cell * 0.035; ctx.strokeStyle = "#fff";
      ctx.setLineDash([cell * 0.12, cell * 0.5]); ctx.lineDashOffset = -t * cell * 1.6;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
    });
    ctx.restore();

    // Emitters and targets.
    level.emitters.forEach(function (e) {
      const c = centre(e.x + e.y * level.w);
      ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(e.d * Math.PI / 2);
      ctx.fillStyle = "#1c202b"; ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1.5;
      rounded(-cell * 0.3, -cell * 0.26, cell * 0.52, cell * 0.52, cell * 0.1); ctx.fill(); ctx.stroke();
      ctx.fillStyle = COLOUR[e.c]; ctx.shadowColor = COLOUR[e.c]; ctx.shadowBlur = cell * 0.25 * dpr;
      rounded(cell * 0.2, -cell * 0.13, cell * 0.09, cell * 0.26, 2); ctx.fill();
      ctx.restore();
    });
    level.targets.forEach(function (tg, i) {
      const c = centre(tg.x + tg.y * level.w), got = trace.lit[i], ok = got === tg.c, col = COLOUR[tg.c];
      const r = cell * 0.27;
      if (ok) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4 + i);
        ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = cell * (0.35 + pulse * 0.2) * dpr;
        ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = cell * 0.055; ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(c[0] - r * 0.42, c[1] + r * 0.02); ctx.lineTo(c[0] - r * 0.1, c[1] + r * 0.34); ctx.lineTo(c[0] + r * 0.45, c[1] - r * 0.3); ctx.stroke();
      } else {
        ctx.fillStyle = "#0b0d13"; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, TAU); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = cell * 0.06; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, TAU); ctx.stroke();
        // The wrong light is shown as a small dot so you can see what is arriving.
        if (got) { ctx.fillStyle = COLOUR[got]; ctx.beginPath(); ctx.arc(c[0], c[1], r * 0.36, 0, TAU); ctx.fill(); }
      }
    });

    // Pieces on the board.
    Object.keys(pieces).forEach(function (k) {
      if (drag && drag.moved && drag.from === +k) return;
      const c = centre(+k);
      drawPiece(pieces[k], c[0], c[1], cell);
    });

    // Tray.
    traySlots.forEach(function (s) {
      const left = trayLeft(s.t) - (drag && drag.moved && drag.from === "tray" && drag.t === s.t ? 1 : 0);
      const chosen = picked === s.t;
      ctx.fillStyle = chosen ? "rgba(155,231,255,0.16)" : "rgba(255,255,255,0.05)";
      rounded(s.x + 3, s.y + 3, s.s - 6, s.s - 6, s.s * 0.16); ctx.fill();
      if (chosen) { ctx.strokeStyle = "#9be7ff"; ctx.lineWidth = 2; ctx.stroke(); }
      drawPiece({ t: s.t, o: 0 }, s.x + s.s / 2, s.y + s.s / 2 - s.s * 0.04, s.s * 0.86, left > 0 ? 1 : 0.22);
      ctx.fillStyle = left > 0 ? "#ece9e2" : "rgba(236,233,226,0.35)";
      ctx.font = "600 " + Math.round(s.s * 0.2) + "px 'DM Sans', system-ui, sans-serif";
      ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
      ctx.fillText("×" + Math.max(0, left), s.x + s.s - 9, s.y + s.s - 9);
    });

    // The piece being dragged follows the pointer, lifted a little so a finger doesn't hide it.
    if (drag && drag.moved) drawPiece({ t: drag.t, o: drag.o }, drag.x, drag.y - (drag.touch ? cell * 0.55 : 0), cell * 1.08, 0.95);

    // A burst of rings when the level is solved.
    if (solved) {
      const age = (now - solvedAt) / 1000;
      if (age < 1.2) level.targets.forEach(function (tg) {
        const c = centre(tg.x + tg.y * level.w);
        ctx.strokeStyle = COLOUR[tg.c]; ctx.globalAlpha = Math.max(0, 1 - age / 1.2); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(c[0], c[1], cell * (0.3 + age * 1.1), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      });
    }
  }
  function frame(now) { draw(now); requestAnimationFrame(frame); }

  /* ── Input: drag pieces, tap to turn ── */
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button) return;
    closePanels(); wake();
    // The first touch dismisses the tip and gives its space back to the board.
    if (!hint.classList.contains("hidden")) { hint.classList.add("hidden"); layout(); }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    const k = cellAt(e.clientX, e.clientY), s = slotAt(e.clientX, e.clientY);
    const base = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, touch: e.pointerType !== "mouse" };
    if (k >= 0 && pieces[k]) drag = Object.assign(base, { t: pieces[k].t, o: pieces[k].o, from: k });
    else if (s && trayLeft(s.t) > 0) drag = Object.assign(base, { t: s.t, o: 0, from: "tray" });
    else if (k >= 0 && picked && !fixed[k] && trayLeft(picked) > 0) {
      // A piece was chosen by tapping the tray: this tap says where it goes.
      pieces[k] = { t: picked, o: 0 };
      if (trayLeft(picked) === 0) picked = null;
      SOUNDS.place(); update();
    } else picked = null;
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) { drag.moved = true; picked = null; SOUNDS.lift(); }
  });
  canvas.addEventListener("pointerup", function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = null;
    if (!d.moved) {
      // A tap: turn a piece on the board, or choose one from the tray.
      if (d.from === "tray") picked = picked === d.t ? null : d.t;
      else if (M.TURNABLE[d.t]) { pieces[d.from].o = pieces[d.from].o ? 0 : 1; pieces[d.from].hinted = false; SOUNDS.turn(); update(); }
      return;
    }
    const k = cellAt(d.x, d.y - (d.touch ? cell * 0.55 : 0));
    const free = k >= 0 && !fixed[k] && (!pieces[k] || k === d.from);
    if (d.from !== "tray") delete pieces[d.from];
    if (free) { pieces[k] = { t: d.t, o: d.o }; SOUNDS.place(); }
    else if (d.from !== "tray" && k >= 0) { pieces[d.from] = { t: d.t, o: d.o }; }     // dropped on something: put it back
    else if (d.from !== "tray") SOUNDS.lift();                                           // dropped off the board: back to the tray
    update();
  });
  canvas.addEventListener("pointercancel", function () { drag = null; });

  /* ── Buttons and panels ── */
  document.getElementById("clearBtn").addEventListener("click", function () { pieces = {}; picked = null; update(true); });
  document.getElementById("hintBtn").addEventListener("click", function () {
    // Put one piece of a known solution in place, moving a misplaced piece if the tray is empty.
    wake();
    const sol = level.solution;
    const wrong = Object.keys(sol).filter(function (k) { const p = pieces[k]; return !p || p.t !== sol[k].t || (M.TURNABLE[p.t] && p.o !== sol[k].o); });
    if (!wrong.length) return;
    const k = wrong[0], want = sol[k];
    delete pieces[k];
    if (trayLeft(want.t) <= 0) {
      const stray = Object.keys(pieces).filter(function (j) { return pieces[j].t === want.t && !(sol[j] && sol[j].t === want.t); })[0];
      if (stray !== undefined) delete pieces[stray];
    }
    pieces[k] = { t: want.t, o: want.o, hinted: true };
    SOUNDS.place(); update();
  });
  document.getElementById("nextBtn").addEventListener("click", function () {
    if (index === LEVELS.length - 1) { document.getElementById("result").hidden = true; openLevels(); } else loadLevel(index + 1);
  });
  document.getElementById("stayBtn").addEventListener("click", function () { document.getElementById("result").hidden = true; });

  const levelsEl = document.getElementById("levels"), levelsBtn = document.getElementById("levelsBtn");
  const info = document.getElementById("info"), infoBtn = document.getElementById("infoBtn");
  function closePanels() {
    levelsEl.classList.remove("open"); levelsBtn.setAttribute("aria-expanded", "false");
    info.classList.remove("open"); infoBtn.setAttribute("aria-expanded", "false");
  }
  function openLevels() {
    const grid = document.getElementById("levelGrid");
    grid.textContent = "";
    LEVELS.forEach(function (lv, i) {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = "<b>" + (i + 1) + "</b><span>" + (save.done[i] ? "✓" : "") + "</span>";
      b.setAttribute("aria-label", "Level " + (i + 1) + (save.done[i] ? ", solved" : unlocked(i) ? "" : ", locked"));
      if (i === index) b.className = "current";
      if (!unlocked(i)) b.disabled = true;
      b.addEventListener("click", function () { closePanels(); loadLevel(i); });
      grid.appendChild(b);
    });
    info.classList.remove("open"); infoBtn.setAttribute("aria-expanded", "false");
    levelsEl.classList.add("open"); levelsBtn.setAttribute("aria-expanded", "true");
  }
  levelsBtn.addEventListener("click", function () { if (levelsEl.classList.contains("open")) closePanels(); else openLevels(); });
  document.getElementById("levelsClose").addEventListener("click", closePanels);
  infoBtn.addEventListener("click", function () {
    const open = !info.classList.contains("open");
    closePanels();
    info.classList.toggle("open", open); infoBtn.setAttribute("aria-expanded", open);
  });
  const soundBtn = document.getElementById("soundBtn");
  soundBtn.setAttribute("aria-pressed", save.sound);
  soundBtn.addEventListener("click", function () {
    save.sound = !save.sound; persist();
    soundBtn.setAttribute("aria-pressed", save.sound);
    if (save.sound) { wake(); SOUNDS.lit(0); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closePanels(); });

  /* ── Start ── */
  window.addEventListener("resize", layout);
  let startAt = typeof save.last === "number" ? save.last : 0;
  if (startAt >= LEVELS.length || !unlocked(startAt)) startAt = 0;
  loadLevel(startAt);
  requestAnimationFrame(frame);

  // For checking levels from the console: Lumen.check(index) counts the solutions.
  window.Lumen = {
    LEVELS: LEVELS, load: loadLevel,
    check: function (i) { return M.solve(LEVELS[i]); },
    state: function () { return { pieces: pieces, solved: solved, lit: Array.from(trace.lit) }; }
  };
})();
