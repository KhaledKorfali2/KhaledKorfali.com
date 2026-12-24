// Endemic's journey: a traveller leaves town at golden hour and walks out into the dark.
// Every answer carries them further; rare answers carry them far, out to where the road
// gives out and the stars come through. Distances are in journey units, 0 (the town gate)
// to 700 (the edge of the map). Drawn on a canvas, with no images.
(function () {
  "use strict";
  const END = 700, PX = 6; // world length, and screen pixels per unit when following the traveller
  const ZONES = [
    { to: 70, name: "The town gate", line: "You barely left the town gate." },
    { to: 220, name: "The wheat fields", line: "You made it out among the wheat fields." },
    { to: 380, name: "The terraced orchards", line: "You climbed into the terraced orchards." },
    { to: 540, name: "The cedar highlands", line: "You reached the cedar highlands." },
    { to: 680, name: "The wilds", line: "You walked deep into the wilds, past the last road." },
    { to: Infinity, name: "The edge of the map", line: "You stand at the edge of the map, where nobody else has been." }
  ];
  const zone = (x) => ZONES.find((z) => x < z.to);

  // ---- small helpers ------------------------------------------------------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a) => "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + (a == null ? 1 : a) + ")";
  // Colour along a list of [position, hex] stops.
  function ramp(stops, t) {
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) return mix(hex(stops[i - 1][1]), hex(stops[i][1]), clamp((t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), 0, 1));
    }
    return hex(stops[stops.length - 1][1]);
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const SKY_TOP = [[0, "#3f7fb5"], [0.3, "#35508c"], [0.5, "#2a2f66"], [0.72, "#111737"], [1, "#04060f"]];
  const SKY_LOW = [[0, "#f6d08a"], [0.3, "#f0935c"], [0.5, "#a4567a"], [0.72, "#2b2a5a"], [1, "#0d1730"]];
  const GROUND = [[0, "#b99a55"], [70, "#c9a94e"], [220, "#8f9a4a"], [380, "#4f7550"], [540, "#3f5a55"], [700, "#2c3a48"]];
  const NIGHT = hex("#070b18");
  const night = (p) => clamp((p - 0.28) / 0.55, 0, 1); // 0 in daylight, 1 in full dark

  // ---- the world, generated once ------------------------------------------
  const R = rng(20261223);
  const STARS = Array.from({ length: 190 }, () => ({ x: R(), y: R() * 0.72, r: 0.5 + R() * 1.1, th: R() }));
  const PROPS = [];
  (function build() {
    const add = (x, type, s, v) => PROPS.push({ x, type, s: s || 1, v: v || 0 });
    for (let x = -60; x < 62; x += 7 + R() * 5) add(x, "house", 0.8 + R() * 0.6, Math.floor(R() * 3));
    add(66, "gate");
    for (let x = 80; x < 220; x += 3 + R() * 4) add(x, "wheat", 0.7 + R() * 0.6);
    for (const x of [104, 151, 197]) add(x, "stack", 1);
    add(128, "scarecrow"); add(176, "well");
    for (let x = 226; x < 378; x += 9 + R() * 8) add(x, R() < 0.3 ? "wall" : "olive", 0.8 + R() * 0.5);
    for (let x = 384; x < 540; x += 10 + R() * 12) add(x, R() < 0.25 ? "boulder" : "cedar", 0.75 + R() * 0.8);
    for (let x = 544; x < 690; x += 7 + R() * 12) add(x, ["shrub", "stone", "grass", "shrub"][Math.floor(R() * 4)], 0.7 + R() * 0.6);
    add(END, "bloom");
    for (let x = 100; x < END; x += 100) add(x, "milestone", 1, x);
    PROPS.sort((a, b) => a.x - b.x);
  })();
  const FLIES = Array.from({ length: 26 }, () => ({ x: 520 + R() * 200, y: 6 + R() * 46, ph: R() * 6.3 }));

  const wave = (u, a, b, c) => Math.sin(u / a) * 0.5 + Math.sin(u / b + 1.7) * 0.3 + Math.sin(u / c + 4.1) * 0.2;

  // ---- drawing ------------------------------------------------------------
  // view: {cam, scale, anchor, follow, marks, phase, moving, time}
  //   follow = true: the camera rides with the traveller and the hour depends on how far they are.
  //   follow = false: the whole journey at once, with day on the left and night on the right.
  function draw(ctx, W, H, view) {
    const k = clamp(view.scale / PX, 0.34, 1.15);
    const toX = (wx) => view.anchor + (wx - view.cam) * view.scale;
    const toW = (sx) => view.cam + (sx - view.anchor) / view.scale;
    const pAt = view.follow ? () => clamp(view.cam / END, 0, 1) : (sx) => clamp(toW(sx) / END, 0, 1);
    const horizon = H * 0.8;
    const groundY = (wx) => horizon + Math.sin(wx / 23) * 3 * k + Math.sin(wx / 7.3) * 1.2 * k;

    // Sky
    const slice = view.follow ? W : 6;
    for (let sx = 0; sx < W; sx += slice) {
      const p = pAt(sx + slice / 2), g = ctx.createLinearGradient(0, 0, 0, horizon);
      g.addColorStop(0, css(ramp(SKY_TOP, p))); g.addColorStop(1, css(ramp(SKY_LOW, p)));
      ctx.fillStyle = g; ctx.fillRect(sx, 0, slice + 1, horizon + 4);
    }
    // Stars: the faint ones only show once the town's glow is far behind.
    for (const s of STARS) {
      const sx = ((s.x * W - view.cam * view.scale * 0.03) % W + W) % W, n = night(pAt(sx));
      const a = clamp((n - s.th * 0.75) / 0.25, 0, 1) * (0.55 + 0.45 * Math.sin(s.th * 40 + (view.time || 0) / 700));
      if (a <= 0.02) continue;
      ctx.fillStyle = "rgba(235,240,255," + a.toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(sx, s.y * horizon, s.r * (0.7 + k * 0.4), 0, 6.3); ctx.fill();
    }
    // Sun (sinks as the traveller goes) and a crescent moon (rises late)
    const sunAt = view.follow ? { x: W * 0.8, p: pAt(0) } : { x: toX(150), p: 0.2 };
    if (sunAt.p < 0.55) {
      const sy = H * (0.2 + sunAt.p * 1.15), g = ctx.createRadialGradient(sunAt.x, sy, 0, sunAt.x, sy, 70 * k);
      g.addColorStop(0, "rgba(255,244,214,0.95)"); g.addColorStop(0.16, "rgba(255,226,160,0.7)"); g.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = g; ctx.fillRect(sunAt.x - 80 * k, sy - 80 * k, 160 * k, Math.max(0, horizon - sy + 80 * k));
    }
    const moon = view.follow ? { x: W * 0.72, a: clamp((pAt(0) - 0.6) / 0.2, 0, 1) } : { x: toX(610), a: 1 };
    if (moon.a > 0) {
      const my = H * 0.2, r = 11 * k;
      ctx.save(); ctx.globalAlpha = moon.a;
      ctx.fillStyle = "#f4efdc"; ctx.beginPath(); ctx.arc(moon.x, my, r, 0, 6.3); ctx.fill();
      ctx.fillStyle = css(ramp(SKY_TOP, view.follow ? pAt(0) : 0.9)); ctx.beginPath(); ctx.arc(moon.x + r * 0.45, my - r * 0.15, r * 0.9, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    // Two mountain ridges, slower than the ground
    for (const [par, base, amp, tone] of [[0.12, 0.5, 0.2, 0.35], [0.3, 0.62, 0.15, 0.6]]) {
      for (let sx = 0; sx < W; sx += slice) {
        const p = pAt(sx + slice / 2);
        ctx.fillStyle = css(mix(mix(ramp(SKY_LOW, p), hex("#3a4a6a"), tone), NIGHT, night(p) * 0.6));
        ctx.beginPath(); ctx.moveTo(sx, horizon + 2);
        for (let x = sx; x <= Math.min(W, sx + slice) + 3; x += 3) {
          const u = (x - view.anchor) / view.scale * PX * par + view.cam * PX * par;
          ctx.lineTo(x, H * base - wave(u, 150, 61, 23) * H * amp * (0.6 + 0.4 * clamp(toW(x) / 420, 0, 1)));
        }
        ctx.lineTo(Math.min(W, sx + slice) + 3, horizon + 2); ctx.fill();
      }
    }
    // Ground, tinted by the country it crosses
    for (let sx = 0; sx < W; sx += 6) {
      const wx = toW(sx + 3), p = pAt(sx + 3);
      ctx.fillStyle = css(mix(ramp(GROUND, clamp(wx, 0, END)), NIGHT, night(p) * 0.72));
      ctx.fillRect(sx, Math.min(groundY(toW(sx)), groundY(toW(sx + 6))) - 0.5, 7, H);
    }
    // The road: paved near town, a faint track in the hills, gone in the wilds
    for (let sx = 0; sx < W; sx += 4) {
      const wx = toW(sx), a = clamp(1 - (wx - 60) / 520, 0, 1);
      if (a <= 0 || wx < -80 || (wx > 380 && Math.floor(wx / 4) % 2)) continue;
      ctx.fillStyle = "rgba(240,224,190," + (a * 0.5 * (1 - night(pAt(sx)) * 0.5)).toFixed(3) + ")";
      ctx.fillRect(sx, groundY(wx) + 5 * k, 4, Math.max(1.5, 3.2 * k * a));
    }
    // Things along the way
    const sparse = view.follow ? 1 : 2;
    PROPS.forEach((o, i) => {
      const sx = toX(o.x);
      if (sx < -60 || sx > W + 60) return;
      if (sparse > 1 && i % sparse && "wheat grass shrub house".includes(o.type)) return;
      prop(ctx, o, sx, groundY(o.x), k * o.s, night(pAt(sx)), view.time || 0);
    });
    // Fireflies in the wilds
    for (const f of FLIES) {
      const sx = toX(f.x), n = night(pAt(sx));
      if (sx < 0 || sx > W || n < 0.5) continue;
      const a = (0.35 + 0.65 * Math.sin((view.time || 0) / 420 + f.ph)) * (n - 0.5) * 2;
      if (a <= 0) continue;
      ctx.fillStyle = "rgba(214,255,140," + a.toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(sx + Math.sin((view.time || 0) / 900 + f.ph) * 4, groundY(f.x) - f.y * k, 1.4 * k + 0.4, 0, 6.3); ctx.fill();
    }
    // A pennant where each answer left the traveller
    for (const m of view.marks || []) {
      const sx = toX(m.x), y = groundY(m.x), h = 17 * k + 5;
      if (sx < -20 || sx > W + 20) continue;
      ctx.strokeStyle = "rgba(240,236,220,0.85)"; ctx.lineWidth = Math.max(1, 1.4 * k);
      ctx.beginPath(); ctx.moveTo(sx, y + 2); ctx.lineTo(sx, y - h); ctx.stroke();
      ctx.fillStyle = m.c;
      ctx.beginPath(); ctx.moveTo(sx, y - h); ctx.lineTo(sx + 9 * k + 4, y - h + 3.5 * k + 1.5); ctx.lineTo(sx, y - h + 7 * k + 3); ctx.fill();
    }
    traveller(ctx, toX(view.pos == null ? view.cam : view.pos), groundY(view.pos == null ? view.cam : view.pos), Math.max(k, 0.5), night(pAt(toX(view.pos == null ? view.cam : view.pos))), view.phase || 0, view.moving);
  }

  function prop(ctx, o, x, y, k, n, time) {
    const tone = (h, extra) => css(mix(hex(h), NIGHT, clamp(n * 0.8 + (extra || 0), 0, 1)));
    const glow = 0.25 + n * 0.75;
    ctx.lineCap = "round";
    switch (o.type) {
      case "house": {
        const w = 22 * k, h = (16 + o.v * 5) * k;
        ctx.fillStyle = tone("#e9dcc0"); ctx.fillRect(x - w / 2, y - h, w, h + 6);
        ctx.fillStyle = tone("#b5533c"); ctx.beginPath(); ctx.moveTo(x - w / 2 - 2 * k, y - h); ctx.lineTo(x, y - h - 9 * k); ctx.lineTo(x + w / 2 + 2 * k, y - h); ctx.fill();
        ctx.fillStyle = "rgba(255,210,120," + glow.toFixed(2) + ")"; // three arched windows
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(x + i * 5 * k, y - h * 0.55, 1.8 * k, Math.PI, 0); ctx.rect(x + i * 5 * k - 1.8 * k, y - h * 0.55, 3.6 * k, 4 * k); ctx.fill(); }
        break;
      }
      case "gate": {
        ctx.fillStyle = tone("#cdbb96"); ctx.fillRect(x - 13 * k, y - 34 * k, 7 * k, 40 * k); ctx.fillRect(x + 6 * k, y - 34 * k, 7 * k, 40 * k);
        ctx.fillRect(x - 15 * k, y - 40 * k, 30 * k, 8 * k);
        ctx.fillStyle = "rgba(255,210,120," + glow.toFixed(2) + ")"; ctx.beginPath(); ctx.arc(x, y - 44 * k, 2.2 * k, 0, 6.3); ctx.fill();
        break;
      }
      case "wheat": {
        ctx.strokeStyle = tone("#e6c659"); ctx.lineWidth = Math.max(1, 1.2 * k);
        const sway = Math.sin(time / 600 + o.x) * 1.2 * k;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 2.5 * k, y + 2); ctx.quadraticCurveTo(x + i * 3 * k, y - 6 * k, x + i * 4 * k + sway, y - 11 * k); ctx.stroke(); }
        break;
      }
      case "stack": {
        ctx.fillStyle = tone("#d9b450"); ctx.beginPath(); ctx.moveTo(x - 11 * k, y + 3); ctx.quadraticCurveTo(x, y - 26 * k, x + 11 * k, y + 3); ctx.fill();
        break;
      }
      case "scarecrow": {
        ctx.strokeStyle = tone("#6b4a2e"); ctx.lineWidth = 2 * k;
        ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x, y - 22 * k); ctx.moveTo(x - 8 * k, y - 15 * k); ctx.lineTo(x + 8 * k, y - 15 * k); ctx.stroke();
        ctx.fillStyle = tone("#c9763f"); ctx.beginPath(); ctx.arc(x, y - 24 * k, 3.2 * k, 0, 6.3); ctx.fill();
        break;
      }
      case "well": {
        ctx.fillStyle = tone("#a79a86"); ctx.fillRect(x - 7 * k, y - 7 * k, 14 * k, 10 * k);
        ctx.strokeStyle = tone("#6b4a2e"); ctx.lineWidth = 1.6 * k;
        ctx.beginPath(); ctx.moveTo(x - 6 * k, y - 7 * k); ctx.lineTo(x - 6 * k, y - 18 * k); ctx.lineTo(x + 6 * k, y - 18 * k); ctx.lineTo(x + 6 * k, y - 7 * k); ctx.stroke();
        break;
      }
      case "olive": {
        ctx.strokeStyle = tone("#5d4a35"); ctx.lineWidth = 2.4 * k;
        ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.quadraticCurveTo(x - 2 * k, y - 7 * k, x + 1 * k, y - 12 * k); ctx.stroke();
        ctx.fillStyle = tone("#7f9a6a");
        for (const [dx, dy, r] of [[-5, -15, 6], [4, -17, 7], [0, -21, 6]]) { ctx.beginPath(); ctx.arc(x + dx * k, y + dy * k, r * k, 0, 6.3); ctx.fill(); }
        break;
      }
      case "wall": {
        ctx.fillStyle = tone("#b3a78f");
        for (let i = 0; i < 3; i++) ctx.fillRect(x - 16 * k + i * 5 * k, y - (i + 1) * 4 * k, 32 * k - i * 5 * k, 4 * k + 3);
        break;
      }
      case "cedar": {
        // A cedar of Lebanon: a straight trunk and flat, spreading tiers.
        ctx.fillStyle = tone("#4a3a2c"); ctx.fillRect(x - 1.4 * k, y - 30 * k, 2.8 * k, 32 * k);
        ctx.fillStyle = tone("#2f6a4c");
        for (let i = 0; i < 5; i++) {
          const w = (20 - i * 3.4) * k, ty = y - (9 + i * 6.2) * k;
          ctx.beginPath(); ctx.ellipse(x, ty, w, 2.7 * k, 0, 0, 6.3); ctx.fill();
        }
        break;
      }
      case "boulder": {
        ctx.fillStyle = tone("#7c8490"); ctx.beginPath(); ctx.ellipse(x, y, 10 * k, 7 * k, 0, Math.PI, 0); ctx.fill();
        break;
      }
      case "shrub": {
        ctx.fillStyle = tone("#4d6a5a");
        for (const [dx, r] of [[-4, 4], [0, 5.5], [5, 4]]) { ctx.beginPath(); ctx.arc(x + dx * k, y - 2 * k, r * k, Math.PI, 0); ctx.fill(); }
        break;
      }
      case "stone": {
        ctx.fillStyle = tone("#8a8f9c"); ctx.beginPath(); ctx.moveTo(x - 4 * k, y + 2); ctx.lineTo(x - 3 * k, y - 16 * k); ctx.lineTo(x + 2 * k, y - 19 * k); ctx.lineTo(x + 4.5 * k, y + 2); ctx.fill();
        break;
      }
      case "grass": {
        ctx.strokeStyle = tone("#8fa37a"); ctx.lineWidth = Math.max(1, k);
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * k, y + 2); ctx.lineTo(x + i * 2.4 * k, y - (7 - Math.abs(i)) * k); ctx.stroke(); }
        break;
      }
      case "milestone": {
        ctx.fillStyle = tone("#d8d2c2", -0.25); ctx.beginPath(); ctx.moveTo(x - 4 * k, y + 2); ctx.lineTo(x - 4 * k, y - 7 * k); ctx.arc(x, y - 7 * k, 4 * k, Math.PI, 0); ctx.lineTo(x + 4 * k, y + 2); ctx.fill();
        if (k > 0.7) { ctx.fillStyle = "rgba(20,26,22,0.8)"; ctx.font = "600 " + Math.round(6.5 * k) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(o.v), x, y - 3.5 * k); }
        break;
      }
      case "bloom": {
        // The one flower at the edge of the map, lit from within.
        const g = ctx.createRadialGradient(x, y - 16 * k, 0, x, y - 16 * k, 34 * k);
        g.addColorStop(0, "rgba(255,215,94,0.75)"); g.addColorStop(1, "rgba(255,215,94,0)");
        ctx.fillStyle = g; ctx.fillRect(x - 36 * k, y - 52 * k, 72 * k, 60 * k);
        ctx.strokeStyle = "#8fbf7a"; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.quadraticCurveTo(x + 3 * k, y - 8 * k, x, y - 15 * k); ctx.stroke();
        ctx.fillStyle = "#ffd75e";
        for (let i = 0; i < 6; i++) { const a = i * 1.047 + time / 4000; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 3.6 * k, y - 16 * k + Math.sin(a) * 3.6 * k, 3 * k, 1.6 * k, a, 0, 6.3); ctx.fill(); }
        ctx.fillStyle = "#fff6d0"; ctx.beginPath(); ctx.arc(x, y - 16 * k, 1.8 * k, 0, 6.3); ctx.fill();
        break;
      }
    }
  }

  function traveller(ctx, x, y, k, n, phase, moving) {
    const bob = moving ? Math.abs(Math.sin(phase)) * 1.6 * k : 0, swing = moving ? Math.sin(phase) * 4 * k : 1.5 * k;
    y += 5 * k - bob;
    // lantern light first, so the figure stands in it
    const lx = x + 8 * k, ly = y - 11 * k, r = (16 + 44 * n) * k, g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
    g.addColorStop(0, "rgba(255,214,130," + (0.35 + 0.4 * n).toFixed(2) + ")"); g.addColorStop(1, "rgba(255,214,130,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, r, 0, 6.3); ctx.fill();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#2a2320"; ctx.lineWidth = 2.2 * k; // legs
    ctx.beginPath(); ctx.moveTo(x - 1 * k, y - 8 * k); ctx.lineTo(x - 1 * k - swing, y + bob); ctx.moveTo(x + 1 * k, y - 8 * k); ctx.lineTo(x + 1 * k + swing, y + bob); ctx.stroke();
    ctx.fillStyle = "#c4553a"; // cloak
    ctx.beginPath(); ctx.moveTo(x, y - 24 * k); ctx.quadraticCurveTo(x + 8 * k, y - 14 * k, x + 5.5 * k, y - 6 * k); ctx.lineTo(x - 6.5 * k, y - 6 * k); ctx.quadraticCurveTo(x - 7 * k, y - 16 * k, x, y - 24 * k); ctx.fill();
    ctx.fillStyle = "#e9c9a0"; ctx.beginPath(); ctx.arc(x + 0.6 * k, y - 26.5 * k, 3.4 * k, 0, 6.3); ctx.fill(); // head
    ctx.fillStyle = "#3a4a6a"; ctx.beginPath(); ctx.arc(x + 0.2 * k, y - 27.6 * k, 3.7 * k, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); // cap
    ctx.strokeStyle = "#5d4a35"; ctx.lineWidth = 1.5 * k; // staff
    ctx.beginPath(); ctx.moveTo(x - 7.5 * k, y + bob); ctx.lineTo(x - 5 * k, y - 28 * k); ctx.stroke();
    ctx.strokeStyle = "#2a2320"; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.moveTo(x + 4 * k, y - 16 * k); ctx.lineTo(lx, ly - 2.5 * k); ctx.stroke(); // arm to lantern
    ctx.fillStyle = "#ffe9a8"; ctx.beginPath(); ctx.arc(lx, ly, 2.4 * k, 0, 6.3); ctx.fill();
  }

  // ---- canvases -----------------------------------------------------------
  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth || 300, h = canvas.clientHeight || 150;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  const still = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // A canvas that follows the traveller. go() walks them to a new distance.
  function follow(canvas) {
    let cam = 0, marks = [], raf = 0, phase = 0;
    function paint(moving, time) {
      const { ctx, w, h } = fit(canvas);
      draw(ctx, w, h, { cam, scale: PX * clamp(h / 170, 0.7, 1.2), anchor: w * 0.3, follow: true, marks, phase, moving, time });
    }
    function set(x, m) { cancelAnimationFrame(raf); cam = clamp(x, 0, END); marks = m || marks; paint(false, 0); }
    function go(x, m) {
      cancelAnimationFrame(raf);
      const from = cam, to = clamp(x, 0, END), dist = Math.abs(to - from);
      marks = m || marks;
      if (!dist || still()) return set(to, marks);
      const dur = clamp(500 + dist * 14, 700, 2400), t0 = performance.now();
      const step = (now) => {
        const t = clamp((now - t0) / dur, 0, 1), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        cam = from + (to - from) * e; phase = (cam * PX) / 9;
        paint(t < 1, now);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    window.addEventListener("resize", () => paint(false, 0));
    return { set, go, at: () => cam };
  }

  // The whole journey in one strip: day on the left, night on the right.
  function panorama(canvas, pos, marks) {
    const { ctx, w, h } = fit(canvas), pad = 26;
    draw(ctx, w, h, { cam: -pad / ((w - pad * 2) / END), scale: (w - pad * 2) / END, anchor: 0, follow: false, marks, pos: clamp(pos, 0, END), time: 0 });
  }

  window.EndemicScene = { END, ZONES, zone, follow, panorama };
})();
