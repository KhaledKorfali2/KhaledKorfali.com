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
    add(128, "scarecrow"); add(176, "well"); add(142, "windmill");
    for (const x of [116, 166, 251, 322]) add(x, "sheep", 0.9 + R() * 0.3);
    add(590, "campfire"); add(630, "deer");
    for (let x = 226; x < 378; x += 9 + R() * 8) add(x, R() < 0.3 ? "wall" : "olive", 0.8 + R() * 0.5);
    for (let x = 384; x < 540; x += 10 + R() * 12) add(x, R() < 0.25 ? "boulder" : "cedar", 0.75 + R() * 0.8);
    for (let x = 544; x < 690; x += 7 + R() * 12) add(x, ["shrub", "stone", "grass", "shrub"][Math.floor(R() * 4)], 0.7 + R() * 0.6);
    add(END, "bloom");
    for (let x = 100; x < END; x += 100) add(x, "milestone", 1, x);
    PROPS.sort((a, b) => a.x - b.x);
  })();
  const CLOUDS = Array.from({ length: 7 }, () => ({ x: R(), y: 0.08 + R() * 0.3, s: 0.7 + R() * 0.9, sp: 0.4 + R() * 0.8 }));
  const BIRDS = Array.from({ length: 5 }, () => ({ off: R(), y: 0.16 + R() * 0.26, sp: 0.7 + R() * 0.7, ph: R() * 6.3 }));
  const GOLD = [[0.5, 0.16], [0.2, 0.3], [0.84, 0.34], [0.36, 0.1], [0.66, 0.26], [0.1, 0.12], [0.93, 0.12]];
  const FLIES = Array.from({ length: 26 }, () => ({ x: 520 + R() * 200, y: 6 + R() * 46, ph: R() * 6.3 }));

  const wave = (u, a, b, c) => Math.sin(u / a) * 0.5 + Math.sin(u / b + 1.7) * 0.3 + Math.sin(u / c + 4.1) * 0.2;

  // ---- drawing ------------------------------------------------------------
  // view: {cam, pos, scale, k, anchor, follow, marks, phase, moving, time, fx}
  //   follow = true: the camera rides with the traveller and the hour depends on how far they are.
  //   follow = false: the whole journey at once, with day on the left and night on the right.
  //   time = 0 draws a still picture; otherwise everything that can move does.
  function draw(ctx, W, H, view) {
    const k = view.k, time = view.time || 0, fx = view.fx || { parts: [], floats: [], shots: [] };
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
      const a = clamp((n - s.th * 0.75) / 0.25, 0, 1) * (0.55 + 0.45 * Math.sin(s.th * 40 + time / 700));
      if (a <= 0.02) continue;
      ctx.fillStyle = "rgba(235,240,255," + a.toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(sx, s.y * horizon, s.r * (0.7 + k * 0.4), 0, 6.3); ctx.fill();
    }
    // Aurora over the wilds: curtains of light that only the far end of the road gets.
    const veil = ctx.createLinearGradient(0, 0, 0, 1);
    veil.addColorStop(0, "rgba(120,255,190,0)"); veil.addColorStop(0.35, "rgba(120,255,190,0.5)");
    veil.addColorStop(0.7, "rgba(150,120,255,0.22)"); veil.addColorStop(1, "rgba(150,120,255,0)");
    for (let sx = 0; sx < W; sx += 5) {
      const a = clamp((pAt(sx) - 0.76) / 0.16, 0, 1);
      if (a <= 0) continue;
      const u = sx + view.cam * view.scale * 0.1;
      const top = H * 0.07 + Math.sin(u / 70 + time / 2600) * H * 0.05, h = H * 0.34 * (0.65 + 0.35 * Math.sin(u / 37 + time / 1900));
      ctx.save(); ctx.globalAlpha = a * (0.55 + 0.45 * Math.sin(u / 13 + time / 900)) * 0.8;
      ctx.translate(sx, top); ctx.scale(1, h); ctx.fillStyle = veil; ctx.fillRect(0, 0, 5.5, 1); ctx.restore();
    }
    // A gold star for every Holotype found this round
    (view.marks || []).filter((m) => m.gold).forEach((m, i) => {
      const [gx, gy] = GOLD[i % GOLD.length], x = gx * W, y = gy * horizon, r = (5 + 1.6 * Math.sin(time / 400 + i)) * (0.7 + k * 0.4);
      const grow = m.born && time ? clamp((time - m.born) / 900, 0, 1) : 1;
      ctx.save(); ctx.globalAlpha = grow; ctx.fillStyle = "#ffd75e"; ctx.shadowColor = "#ffd75e"; ctx.shadowBlur = 12;
      ctx.beginPath();
      for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, rr = j % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.fill(); ctx.restore();
    });
    // Shooting stars
    for (const sh of fx.shots) {
      const q = (time - sh.t0) / sh.dur;
      if (q <= 0 || q >= 1) continue;
      const hx = sh.x * W + q * W * 0.3, hy = sh.y * horizon + q * H * 0.2, len = 46 * k + 20;
      const g = ctx.createLinearGradient(hx, hy, hx - len, hy - len * 0.62);
      g.addColorStop(0, "rgba(255,250,225," + Math.sin(q * Math.PI).toFixed(2) + ")"); g.addColorStop(1, "rgba(255,250,225,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - len, hy - len * 0.62); ctx.stroke();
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
    // Clouds by day, thinning out as the light goes
    for (const c of CLOUDS) {
      const span = W + 240, sx = ((c.x * span + time * c.sp * 0.006 - view.cam * view.scale * 0.08) % span + span) % span - 120;
      const a = (1 - night(pAt(clamp(sx, 0, W)))) * 0.6;
      if (a <= 0.02) continue;
      const y = c.y * horizon, r = 13 * c.s * (0.6 + k * 0.5);
      ctx.fillStyle = "rgba(255,244,230," + a.toFixed(3) + ")";
      ctx.beginPath();
      for (const [dx, dy, rr] of [[-1.5, 0.2, 0.8], [-0.5, -0.35, 1.05], [0.6, -0.15, 0.95], [1.6, 0.25, 0.7]]) ctx.ellipse(sx + dx * r, y + dy * r, rr * r * 1.15, rr * r * 0.62, 0, 0, 6.3);
      ctx.fill();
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
    // Birds heading home before dark
    if (time) for (const b of BIRDS) {
      const span = W + 80, sx = ((b.off * span + time * 0.028 * b.sp) % span) - 40, a = (1 - night(pAt(clamp(sx, 0, W)))) * 0.7;
      if (a <= 0.02) continue;
      const y = b.y * horizon + Math.sin(time / 800 + b.ph) * 5, flap = Math.sin(time / 130 + b.ph) * 3 * k, w = 5 * k + 2;
      ctx.strokeStyle = "rgba(40,36,48," + a.toFixed(2) + ")"; ctx.lineWidth = 1.3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sx - w, y - flap); ctx.quadraticCurveTo(sx - w / 2, y - 1 - flap / 2, sx, y); ctx.quadraticCurveTo(sx + w / 2, y - 1 - flap / 2, sx + w, y - flap); ctx.stroke();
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
      prop(ctx, o, sx, groundY(o.x), k * o.s, night(pAt(sx)), time);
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
      const sx = toX(m.x), y = groundY(m.x);
      if (sx < -20 || sx > W + 20) continue;
      const q = m.born && time ? clamp((time - m.born) / 420, 0, 1) : 1, pop = 1 + 2.7 * Math.pow(q - 1, 3) + 1.7 * Math.pow(q - 1, 2);
      const h = (17 * k + 5) * pop, wave = time ? Math.sin(time / 260 + m.x) * 1.6 * k : 0;
      ctx.strokeStyle = "rgba(240,236,220,0.85)"; ctx.lineWidth = Math.max(1, 1.4 * k);
      ctx.beginPath(); ctx.moveTo(sx, y + 2); ctx.lineTo(sx, y - h); ctx.stroke();
      ctx.fillStyle = m.c;
      ctx.beginPath(); ctx.moveTo(sx, y - h); ctx.quadraticCurveTo(sx + 5 * k, y - h + 1 + wave, sx + 9 * k + 4, y - h + 3.5 * k + 1.5 + wave); ctx.lineTo(sx, y - h + 7 * k + 3); ctx.fill();
    }
    // Sparks, dust and glitter
    for (const p of fx.parts) {
      const age = (time - p.t0) / 1000;
      if (age < 0 || age > p.life) continue;
      const x = toX(p.wx) + p.vx * age, y = groundY(p.wx) + p.oy * k + p.vy * age + 0.5 * p.g * age * age;
      ctx.globalAlpha = clamp(1 - age / p.life, 0, 1) * (p.a || 1);
      ctx.fillStyle = p.c;
      if (p.glow) { ctx.shadowColor = p.c; ctx.shadowBlur = 8; }
      ctx.beginPath(); ctx.arc(x, y, p.r * (p.grow ? 1 + age * 2 : 1), 0, 6.3); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;

    const px = view.pos == null ? view.cam : view.pos, tx = toX(px), tk = Math.max(k, 0.5);
    let hop = 0;
    if (fx.hop && time) { const q = (time - fx.hop.t0) / fx.hop.dur; if (q > 0 && q < 1) hop = Math.abs(Math.sin(q * Math.PI * fx.hop.n)) * 9 * tk; }
    traveller(ctx, tx, groundY(px) - hop, tk, night(pAt(tx)), view.phase || 0, view.moving, time);

    // Points rising from the traveller, and what they are thinking
    ctx.textAlign = "center";
    for (const f of fx.floats) {
      const q = (time - f.t0) / 1700;
      if (q <= 0 || q >= 1) continue;
      ctx.globalAlpha = 1 - q * q;
      ctx.font = "400 " + Math.round(17 * tk + 6) + 'px "DM Serif Display", Georgia, serif';
      const y = groundY(f.wx) - 40 * tk - q * 34 * tk;
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(8,12,20,0.75)"; ctx.strokeText(f.text, toX(f.wx), y);
      ctx.fillStyle = f.c; ctx.fillText(f.text, toX(f.wx), y);
    }
    if (fx.emote && time) {
      const q = (time - fx.emote.t0) / 1300;
      if (q > 0 && q < 1) {
        const y = groundY(px) - 44 * tk - Math.min(q * 8, 1) * 4 * tk, r = 9 * tk + 3;
        ctx.globalAlpha = clamp((1 - q) * 4, 0, 1);
        ctx.fillStyle = "#f4efdc"; ctx.beginPath(); ctx.arc(tx + 2 * tk, y, r, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.moveTo(tx - 1 * tk, y + r - 2); ctx.lineTo(tx + 1 * tk, y + r + 5 * tk); ctx.lineTo(tx + 6 * tk, y + r - 3); ctx.fill();
        ctx.fillStyle = "#1b2030"; ctx.font = "700 " + Math.round(r * 1.25) + "px sans-serif"; ctx.textBaseline = "middle";
        ctx.fillText(fx.emote.text, tx + 2 * tk, y + 1); ctx.textBaseline = "alphabetic";
      }
    }
    ctx.globalAlpha = 1;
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
        if (o.v === 0 && time) for (let i = 0; i < 3; i++) { // chimney smoke
          const q = (time / 2800 + i / 3 + Math.abs(o.x)) % 1;
          ctx.fillStyle = "rgba(235,230,225," + ((1 - q) * 0.3).toFixed(3) + ")";
          ctx.beginPath(); ctx.arc(x + 6 * k + Math.sin(q * 5 + o.x) * 3 * k, y - h - 9 * k - q * 24 * k, (2 + q * 4) * k, 0, 6.3); ctx.fill();
        }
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
      case "windmill": {
        ctx.fillStyle = tone("#d9cdb4"); ctx.beginPath(); ctx.moveTo(x - 6 * k, y + 3); ctx.lineTo(x - 3.5 * k, y - 30 * k); ctx.lineTo(x + 3.5 * k, y - 30 * k); ctx.lineTo(x + 6 * k, y + 3); ctx.fill();
        ctx.fillStyle = tone("#b5533c"); ctx.beginPath(); ctx.moveTo(x - 5 * k, y - 30 * k); ctx.lineTo(x, y - 37 * k); ctx.lineTo(x + 5 * k, y - 30 * k); ctx.fill();
        ctx.strokeStyle = tone("#f6f0e0"); ctx.lineWidth = 1.8 * k;
        for (let i = 0; i < 4; i++) { const a = time / 1500 + 0.4 + i * Math.PI / 2; ctx.beginPath(); ctx.moveTo(x, y - 31 * k); ctx.lineTo(x + Math.cos(a) * 17 * k, y - 31 * k + Math.sin(a) * 17 * k); ctx.stroke(); }
        break;
      }
      case "sheep": {
        const nod = Math.sin(time / 900 + o.x) * 0.8 * k;
        ctx.fillStyle = tone("#2a2320"); ctx.fillRect(x - 4 * k, y - 4 * k, 1.4 * k, 6 * k); ctx.fillRect(x + 3 * k, y - 4 * k, 1.4 * k, 6 * k);
        ctx.fillStyle = tone("#f1ece0"); ctx.beginPath(); ctx.ellipse(x, y - 7 * k, 7 * k, 4.6 * k, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = tone("#2a2320"); ctx.beginPath(); ctx.ellipse(x + 7 * k, y - 7.5 * k + nod, 2.6 * k, 2.2 * k, 0, 0, 6.3); ctx.fill();
        break;
      }
      case "deer": {
        ctx.fillStyle = tone("#8a6f55", 0.1); ctx.strokeStyle = tone("#8a6f55", 0.1); ctx.lineWidth = 1.6 * k;
        ctx.beginPath(); ctx.ellipse(x, y - 13 * k, 9 * k, 4.4 * k, 0, 0, 6.3); ctx.fill();
        for (const dx of [-7, -4, 5, 8]) { ctx.beginPath(); ctx.moveTo(x + dx * k, y - 11 * k); ctx.lineTo(x + dx * k, y + 2); ctx.stroke(); }
        ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(x + 7 * k, y - 15 * k); ctx.lineTo(x + 10.5 * k, y - 23 * k); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x + 12 * k, y - 24.5 * k, 3.2 * k, 2 * k, 0.2, 0, 6.3); ctx.fill();
        ctx.lineWidth = 1.1 * k;
        for (const [ax, ay] of [[8, -34], [11, -35], [14, -33]]) { ctx.beginPath(); ctx.moveTo(x + 10.5 * k, y - 26 * k); ctx.quadraticCurveTo(x + (ax - 1) * k, y - 29 * k, x + ax * k, y + ay * k); ctx.stroke(); }
        break;
      }
      case "campfire": {
        const f = 0.8 + 0.2 * Math.sin(time / 90) * Math.sin(time / 53), g = ctx.createRadialGradient(x, y - 5 * k, 0, x, y - 5 * k, 46 * k * f);
        g.addColorStop(0, "rgba(255,170,80," + (0.2 + 0.4 * n).toFixed(2) + ")"); g.addColorStop(1, "rgba(255,170,80,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 5 * k, 46 * k, 0, 6.3); ctx.fill();
        ctx.strokeStyle = "#4a3324"; ctx.lineWidth = 2.2 * k; ctx.beginPath(); ctx.moveTo(x - 6 * k, y + 1); ctx.lineTo(x + 6 * k, y - 2 * k); ctx.moveTo(x + 6 * k, y + 1); ctx.lineTo(x - 6 * k, y - 2 * k); ctx.stroke();
        ctx.fillStyle = "#ff9a3d"; ctx.beginPath(); ctx.moveTo(x - 4 * k, y - 1 * k); ctx.quadraticCurveTo(x - 1 * k, y - 8 * k, x + Math.sin(time / 110) * k, y - 14 * k * f); ctx.quadraticCurveTo(x + 2 * k, y - 7 * k, x + 4 * k, y - 1 * k); ctx.fill();
        ctx.fillStyle = "#ffe08a"; ctx.beginPath(); ctx.ellipse(x, y - 3.5 * k, 1.8 * k, 3.4 * k * f, 0, 0, 6.3); ctx.fill();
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
        const pulse = 0.85 + 0.15 * Math.sin(time / 700);
        const g = ctx.createRadialGradient(x, y - 16 * k, 0, x, y - 16 * k, 34 * k * pulse);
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

  function traveller(ctx, x, y, k, n, phase, moving, time) {
    const bob = moving ? Math.abs(Math.sin(phase)) * 1.6 * k : 0, swing = moving ? Math.sin(phase) * 4 * k : 1.5 * k;
    const flutter = time ? Math.sin(time / (moving ? 110 : 520)) * (moving ? 1.6 : 0.6) * k : 0;
    const flick = time ? 1 + 0.06 * Math.sin(time / 97) * Math.sin(time / 41) : 1;
    y += 5 * k - bob;
    // lantern light first, so the figure stands in it
    const lx = x + 8 * k, ly = y - 11 * k + (moving ? Math.sin(phase * 2) * k : 0), r = (16 + 44 * n) * k * flick, g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
    g.addColorStop(0, "rgba(255,214,130," + (0.35 + 0.4 * n).toFixed(2) + ")"); g.addColorStop(1, "rgba(255,214,130,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, r, 0, 6.3); ctx.fill();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#2a2320"; ctx.lineWidth = 2.2 * k; // legs
    ctx.beginPath(); ctx.moveTo(x - 1 * k, y - 8 * k); ctx.lineTo(x - 1 * k - swing, y + bob); ctx.moveTo(x + 1 * k, y - 8 * k); ctx.lineTo(x + 1 * k + swing, y + bob); ctx.stroke();
    ctx.fillStyle = "#c4553a"; // cloak, its hem trailing behind
    ctx.beginPath(); ctx.moveTo(x, y - 24 * k); ctx.quadraticCurveTo(x + 8 * k, y - 14 * k, x + 5.5 * k, y - 6 * k);
    ctx.lineTo(x - 6.5 * k - Math.abs(flutter) - (moving ? 2.5 * k : 0), y - 6 * k + flutter); ctx.quadraticCurveTo(x - 7 * k, y - 16 * k, x, y - 24 * k); ctx.fill();
    ctx.fillStyle = "#e9c9a0"; ctx.beginPath(); ctx.arc(x + 0.6 * k, y - 26.5 * k, 3.4 * k, 0, 6.3); ctx.fill(); // head
    ctx.fillStyle = "#3a4a6a"; ctx.beginPath(); ctx.arc(x + 0.2 * k, y - 27.6 * k, 3.7 * k, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); // cap
    ctx.strokeStyle = "#5d4a35"; ctx.lineWidth = 1.5 * k; // staff
    ctx.beginPath(); ctx.moveTo(x - 7.5 * k + (moving ? swing * 0.5 : 0), y + bob); ctx.lineTo(x - 5 * k, y - 28 * k); ctx.stroke();
    ctx.strokeStyle = "#2a2320"; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.moveTo(x + 4 * k, y - 16 * k); ctx.lineTo(lx, ly - 2.5 * k); ctx.stroke(); // arm to lantern
    ctx.fillStyle = "#ffe9a8"; ctx.beginPath(); ctx.arc(lx, ly, 2.4 * k * flick, 0, 6.3); ctx.fill();
  }

  // ---- canvases -----------------------------------------------------------
  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth || 300, h = canvas.clientHeight || 150;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  const still = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  // One animation loop for every scene on the page. A scene that is hidden or scrolled
  // away is skipped, and one whose canvas has left the page is dropped.
  const views = new Set();
  let raf = 0;
  function frame() {
    const now = performance.now(); // one clock for everything; a frame's own timestamp can differ from it
    raf = 0;
    for (const v of views) {
      if (!v.canvas.isConnected) { views.delete(v); continue; }
      if (v.canvas.offsetParent === null) continue;
      const box = v.canvas.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) continue;
      if (!v.busy() && now - v.last < 32) continue; // idle scenes tick over at half speed
      v.last = now; v.tick(now);
    }
    if (views.size) raf = requestAnimationFrame(frame);
  }
  function watch(v) {
    v.last = 0; views.add(v);
    if (!raf && !still()) raf = requestAnimationFrame(frame);
  }

  // Effects that belong to one scene.
  const newFx = () => ({ parts: [], floats: [], shots: [], hop: null, emote: null });
  function prune(fx, now) {
    fx.parts = fx.parts.filter((p) => now - p.t0 < p.life * 1000);
    fx.floats = fx.floats.filter((f) => now - f.t0 < 1700);
    fx.shots = fx.shots.filter((s) => now - s.t0 < s.dur);
  }
  const shoot = (fx, now, delay) => fx.shots.push({ t0: now + (delay || 0), dur: 650 + Math.random() * 350, x: Math.random() * 0.7, y: 0.04 + Math.random() * 0.4 });
  function sparks(fx, wx, now, color, count, power, glow) {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = power * (0.35 + Math.random() * 0.65);
      fx.parts.push({ wx: wx + 1.2, oy: -12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: glow ? 70 : 190, life: (glow ? 1.5 : 0.8) + Math.random() * 0.9,
        t0: now + Math.random() * 120, c: Math.random() < 0.3 ? "#fff6d8" : color, r: 1.2 + Math.random() * 1.8, glow });
    }
  }

  // A canvas that follows the traveller. go() walks them to a new distance.
  function follow(canvas) {
    const fx = newFx(), v = { canvas };
    let cam = 0, marks = [], walk = null, phase = 0, hideLast = false;
    function paint(time) {
      const { ctx, w, h } = fit(canvas), scale = PX * clamp(h / 170, 0.7, 1.25);
      draw(ctx, w, h, { cam, pos: cam, scale, k: scale / PX, anchor: w * 0.3, follow: true, marks: hideLast ? marks.slice(0, -1) : marks, phase, moving: !!walk, time, fx });
    }
    function arrive(o, now) {
      const t = o.tier == null ? -1 : o.tier, m = marks[marks.length - 1];
      if (o.plant && m) m.born = now;
      if (t < 0) return;
      fx.floats.push({ wx: cam, text: o.label, c: o.color, t0: now });
      sparks(fx, cam, now, o.color, [6, 10, 16, 26, 38, 80][t], 70 + t * 26, t >= 4);
      if (t >= 2) fx.hop = { t0: now, dur: t === 5 ? 1100 : 480, n: t === 5 ? 3 : 1 };
      if (t >= 3) for (let i = 0; i < [0, 0, 0, 1, 3, 8][t]; i++) shoot(fx, now, i * 170);
    }
    v.busy = () => !!walk || fx.parts.length > 0 || fx.floats.length > 0 || fx.shots.length > 0 || !!fx.emote;
    v.tick = (now) => {
      if (walk) {
        const t = clamp((now - walk.t0) / walk.dur, 0, 1);
        cam = walk.from + (walk.to - walk.from) * ease(t); phase = (cam * PX) / 9;
        if (t > 0.05 && t < 0.95 && Math.random() < 0.45) fx.parts.push({ wx: cam - 0.8, oy: 4, vx: -14 - Math.random() * 14, vy: -8 - Math.random() * 10, g: 20, life: 0.6, t0: now, c: "rgba(235,225,200,0.5)", r: 1.6, grow: true });
        if (t >= 1) { const o = walk.opts; walk = null; hideLast = false; arrive(o, now); }
      }
      prune(fx, now);
      if (fx.emote && now - fx.emote.t0 > 1300) fx.emote = null;
      if (fx.hop && now - fx.hop.t0 > fx.hop.dur) fx.hop = null;
      if (night(cam / END) > 0.6 && Math.random() < 0.004) shoot(fx, now);
      paint(now);
    };
    function set(x, m) { walk = null; hideLast = false; cam = clamp(x, 0, END); if (m) marks = m; paint(still() ? 0 : performance.now()); }
    // opts: {tier, label, color} for a scoring answer, plant: true when the last mark is new.
    function go(x, m, opts) {
      if (m) marks = m;
      const to = clamp(x, 0, END), dist = Math.abs(to - cam);
      if (!dist || still()) return set(to, marks);
      hideLast = !!(opts && opts.plant);
      walk = { from: cam, to, t0: performance.now(), dur: clamp(500 + dist * 14, 700, 2400), opts: opts || {} };
    }
    function emote(text) { if (!still()) fx.emote = { text, t0: performance.now() }; }
    window.addEventListener("resize", () => paint(still() ? 0 : performance.now()));
    watch(v); paint(0);
    return { set, go, emote, at: () => cam };
  }

  // The whole journey in one strip: day on the left, night on the right.
  function strip(canvas) {
    const fx = newFx(), v = { canvas };
    let pos = 0, marks = [], play = null;
    function paint(time) {
      const { ctx, w, h } = fit(canvas), pad = 26, scale = (w - pad * 2) / END;
      draw(ctx, w, h, { cam: -pad / scale, pos, scale, k: clamp(scale / PX, 0.34, 1.15) * clamp(h / 132, 1, 1.5), anchor: 0, follow: false,
        marks: play ? marks.filter((m) => m.x <= pos + 0.01) : marks, phase: pos * 1.1, moving: !!play, time, fx });
    }
    v.busy = () => !!play || fx.parts.length > 0;
    v.tick = (now) => {
      if (play) {
        const t = clamp((now - play.t0) / play.dur, 0, 1);
        pos = play.to * ease(t);
        marks.forEach((m, i) => { if (!m.born && m.x <= pos + 0.01) { m.born = now; sparks(fx, m.x, now, m.c, 10, 60, false); if (play.onMark) play.onMark(i); } });
        if (play.onStep) play.onStep(play.to ? pos / play.to : 1);
        if (t >= 1) { const done = play.onDone; play = null; sparks(fx, pos, now, "#ffd75e", 30, 110, true); if (done) done(); }
      }
      prune(fx, now);
      if (Math.random() < 0.003) shoot(fx, now);
      paint(now);
    };
    function set(p, m) { play = null; pos = clamp(p, 0, END); marks = m || []; paint(still() ? 0 : performance.now()); }
    // Walk the journey again from the gate. cb: {onStep(fraction), onMark(index), onDone()}
    function replay(p, m, cb) {
      cb = cb || {};
      if (still() || p <= 0) {
        set(p, m);
        if (cb.onStep) cb.onStep(1);
        (m || []).forEach((_, i) => cb.onMark && cb.onMark(i));
        if (cb.onDone) cb.onDone();
        return;
      }
      marks = m || []; pos = 0;
      play = Object.assign({ to: clamp(p, 0, END), t0: performance.now(), dur: clamp(1400 + p * 4.5, 1800, 4400) }, cb);
    }
    window.addEventListener("resize", () => { if (canvas.isConnected) paint(still() ? 0 : performance.now()); });
    watch(v); paint(0);
    return { set, replay };
  }

  // Petals thrown across the whole page, from a point on screen.
  let petals = [], petalRaf = 0, petalCanvas = null;
  function confetti(x, y, colors, count, stars) {
    if (still() || !count) return;
    if (!petalCanvas) {
      petalCanvas = document.createElement("canvas");
      petalCanvas.setAttribute("aria-hidden", "true");
      petalCanvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40";
    }
    if (!petalCanvas.isConnected) document.body.appendChild(petalCanvas);
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = 240 + Math.random() * 520;
      petals.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 12, c: colors[i % colors.length],
        s: 4 + Math.random() * 5, t0: now + Math.random() * 90, life: 1.5 + Math.random() * 1.1, star: !!stars && i % 4 === 0, sway: Math.random() * 6.3 });
    }
    if (!petalRaf) petalRaf = requestAnimationFrame(petalFrame);
  }
  let petalLast = 0;
  function petalFrame() {
    const now = performance.now(), { ctx, w, h } = fit(petalCanvas), dt = Math.min(0.05, petalLast ? (now - petalLast) / 1000 : 0.016);
    petalLast = now;
    ctx.clearRect(0, 0, w, h);
    petals = petals.filter((p) => now - p.t0 < p.life * 1000 && p.y < h + 30);
    for (const p of petals) {
      if (now < p.t0) continue;
      const age = (now - p.t0) / 1000;
      p.vy += 880 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 0.9 * dt;
      p.x += (p.vx + Math.sin(age * 5 + p.sway) * 50) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = clamp((p.life - age) * 2.5, 0, 1); ctx.fillStyle = p.c;
      ctx.beginPath();
      if (p.star) for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, r = j % 2 ? p.s * 0.4 : p.s * 1.1; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      else ctx.ellipse(0, 0, p.s, p.s * 0.45 * Math.abs(Math.cos(age * 6 + p.sway)) + 0.6, 0, 0, 6.3);
      ctx.fill(); ctx.restore();
    }
    if (petals.length) petalRaf = requestAnimationFrame(petalFrame);
    else { petalRaf = 0; petalLast = 0; petalCanvas.remove(); }
  }

  const sky = (x) => css(ramp(SKY_LOW, clamp(x / END, 0, 1)));
  window.EndemicScene = { END, ZONES, zone, follow, strip, confetti, sky };
})();
