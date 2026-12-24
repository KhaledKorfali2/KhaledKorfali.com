// Endemic rules: answer matching, scoring and prompt selection. No DOM in here.
// window.Endemic.check() in the console tests every accepted spelling in the data.
(function () {
  "use strict";
  const DATA = window.ENDEMIC_DATA;

  const TIERS = [
    { key: "cosmopolitan", name: "Cosmopolitan", pts: 10, dots: 9, emoji: "🟫", note: "Found everywhere. The answer most people reach for first." },
    { key: "widespread", name: "Widespread", pts: 25, dots: 7, emoji: "🟩", note: "Common, but not the first thing to mind." },
    { key: "regional", name: "Regional", pts: 45, dots: 5, emoji: "🟦", note: "You have to know the subject a little." },
    { key: "rare", name: "Rare", pts: 65, dots: 3, emoji: "🟪", note: "Few people would think of it." },
    { key: "endemic", name: "Endemic", pts: 85, dots: 2, emoji: "🟧", note: "Lives in one small corner of the subject." },
    { key: "holotype", name: "Holotype", pts: 100, dots: 1, emoji: "⭐", note: "The single least-known answer on the list. One per prompt." }
  ];
  const ROUND = 7;
  const EPOCH = Date.UTC(2026, 11, 23); // Daily #1

  function norm(s) {
    return String(s).replace(/ʻ/g, "").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  }

  // Every prompt gets two lookup tables: accepted spellings and known wrong answers.
  const byId = new Map();
  for (const p of DATA.prompts) {
    p.keys = new Map();
    p.trapKeys = new Map();
    p.answers.forEach((a, i) => {
      a.i = i;
      p.keys.set(norm(a.n), a);
      for (const k of a.a) p.keys.set(k, a);
    });
    for (const t of p.traps) for (const k of t.a) p.trapKeys.set(k, t);
    byId.set(p.id, p);
  }

  // Plural and singular forms of what was typed, most literal first.
  function variants(n) {
    const out = [n];
    if (n.length > 4 && n.endsWith("es")) out.push(n.slice(0, -2));
    if (n.length > 3 && n.endsWith("s")) out.push(n.slice(0, -1));
    out.push(n + "s");
    return out;
  }

  // Edit distance where swapping two neighbouring letters counts as one edit.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur.push(v);
        if (v < best) best = v;
      }
      if (best > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }

  // How many typos are forgiven: none in short words, where one letter changes the meaning.
  function slack(n) { return n.length >= 10 ? 2 : n.length >= 6 ? 1 : 0; }

  // Returns {kind: "answer", answer, typo} | {kind: "trap", why} | {kind: "none"} | {kind: "empty"}.
  function match(prompt, text) {
    const n = norm(text);
    if (!n) return { kind: "empty" };
    const forms = variants(n);
    for (const f of forms) if (prompt.keys.has(f)) return { kind: "answer", answer: prompt.keys.get(f), typo: false };
    for (const f of forms) if (prompt.trapKeys.has(f)) return { kind: "trap", why: prompt.trapKeys.get(f).why };
    const max = slack(n);
    if (!max) return { kind: "none" };
    // A typo only counts when exactly one answer is closest, and the first letter is right.
    let best = max + 1, found = null, tie = false;
    for (const [k, a] of prompt.keys) {
      if (k[0] !== n[0] || k.length < 6) continue;
      const d = distance(n, k, Math.min(max, slack(k)));
      if (d < best) { best = d; found = a; tie = false; }
      else if (d === best && d <= max && a !== found) tie = true;
    }
    if (found && best <= max && !tie) return { kind: "answer", answer: found, typo: true };
    return { kind: "none" };
  }

  // Share of the prompt's other answers that are better known than this one, 0..100.
  function rarity(prompt, answer) {
    return prompt.answers.length < 2 ? 0 : Math.round((answer.i / (prompt.answers.length - 1)) * 100);
  }

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function dayNumber(key) {
    const [y, m, d] = key.split("-").map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000) + 1;
  }

  // The same seven prompts for everyone on a given date. The whole pool is dealt
  // out before any prompt comes round again, so nothing repeats for nine days.
  function dailyPrompts(key) {
    const n = dayNumber(key) - 1;
    const perCycle = Math.floor(DATA.prompts.length / ROUND);
    const cycle = Math.floor(n / perCycle), slot = ((n % perCycle) + perCycle) % perCycle;
    const order = shuffle(DATA.prompts, rng(0x9e3779b1 ^ (cycle * 2654435761)));
    return order.slice(slot * ROUND, slot * ROUND + ROUND);
  }

  // A practice round: up to seven prompts from one topic (or all), least-played first.
  function practicePrompts(topic, seen) {
    const pool = DATA.prompts.filter((p) => topic < 0 || p.topic === topic);
    const mixed = shuffle(pool, Math.random);
    mixed.sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0));
    return shuffle(mixed.slice(0, ROUND), Math.random);
  }

  function verdict(score, max) {
    const r = max ? score / max : 0;
    if (r >= 0.85) return "Type specimen";
    if (r >= 0.7) return "Field expert";
    if (r >= 0.55) return "Seasoned naturalist";
    if (r >= 0.4) return "Keen collector";
    if (r >= 0.25) return "Weekend rambler";
    return "Fresh out of the field station";
  }

  // Self-test: every accepted spelling must lead back to its own answer, no trap may
  // shadow an answer, and a few hand-written cases must behave.
  function check() {
    const bad = [];
    let spellings = 0;
    for (const p of DATA.prompts) {
      for (const a of p.answers) {
        for (const k of [a.n].concat(a.a)) {
          spellings++;
          const m = match(p, k);
          if (m.kind !== "answer" || m.answer !== a || m.typo) bad.push(p.id + ": '" + k + "' -> " + (m.answer ? m.answer.n : m.kind));
        }
        if (a.t < 0 || a.t > 5) bad.push(p.id + ": bad tier on " + a.n);
      }
      for (const t of p.traps) for (const k of t.a) if (match(p, k).kind !== "trap") bad.push(p.id + ": trap '" + k + "' is not caught");
      if (p.answers.filter((a) => a.t === 5).length !== 1) bad.push(p.id + ": needs exactly one holotype");
    }
    const cases = [
      ["organelle", "mitochondria", "Mitochondrion"], ["organelle", "Mitocondrion", "Mitochondrion"],
      ["organelle", "ribosomes", "Ribosome"], ["dinosaur", "T. rex", "Tyrannosaurus"],
      ["dinosaur", "pterodactyl", "trap"], ["dinosaur", "banana", "none"], ["dinosaur", "", "empty"],
      ["bone", "femer", "none"], ["cranial-nerve", "vagus", "Vagus nerve"], ["scientist", "darwin", "Charles Darwin"],
      ["carbohydrate", "lactase", "trap"], ["amino-acid", "James", "none"]
    ];
    for (const [id, text, want] of cases) {
      const m = match(byId.get(id), text);
      const got = m.kind === "answer" ? m.answer.n : m.kind;
      if (got !== want) bad.push("case " + id + " '" + text + "': wanted " + want + ", got " + got);
    }
    const days = new Set();
    for (let i = 0; i < 9; i++) {
      const key = dateKey(new Date(EPOCH + i * 86400000 + 43200000));
      const ps = dailyPrompts(key);
      if (ps.length !== ROUND) bad.push("daily " + key + " has " + ps.length + " prompts");
      ps.forEach((p) => days.add(p.id));
    }
    if (days.size !== 9 * ROUND) bad.push("daily prompts repeat inside a cycle");
    const report = { prompts: DATA.prompts.length, answers: DATA.prompts.reduce((s, p) => s + p.answers.length, 0), spellings, problems: bad };
    console.log(bad.length ? "Endemic.check: " + bad.length + " problems" : "Endemic.check: all good", report);
    return report;
  }

  window.Endemic = { DATA, TIERS, ROUND, byId, norm, match, rarity, dateKey, dayNumber, dailyPrompts, practicePrompts, verdict, check };
})();
