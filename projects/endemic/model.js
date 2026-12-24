// Endemic rules: answer matching, scoring and prompt selection. No DOM in here.
// window.Endemic.check() in the console tests every accepted spelling in the data.
(function () {
  "use strict";
  const DATA = window.ENDEMIC_DATA;

  const TIERS = [
    { key: "cosmopolitan", name: "Cosmopolitan", pts: 10, dots: 9, emoji: "🟫", note: "Found everywhere. The answer the whole town would give: a few steps from the gate." },
    { key: "widespread", name: "Widespread", pts: 25, dots: 7, emoji: "🟩", note: "Common, but not the first thing to mind. A stroll down the road." },
    { key: "regional", name: "Regional", pts: 45, dots: 5, emoji: "🟦", note: "You have to know the subject a little. A good walk out." },
    { key: "rare", name: "Rare", pts: 65, dots: 3, emoji: "🟪", note: "Few people would think of it. Off the road and uphill." },
    { key: "endemic", name: "Endemic", pts: 85, dots: 2, emoji: "🟧", note: "Lives in one small corner of the subject. A long trek into wild country." },
    { key: "holotype", name: "Holotype", pts: 100, dots: 1, emoji: "⭐", note: "The single least-known answer on the list, one per prompt. The furthest any answer can carry you." }
  ];
  const ROUND = 7;
  const EPOCH = Date.UTC(2026, 11, 23); // Daily #1

  function norm(s) {
    return String(s).replace(/ʻ/g, "").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  }

  // A loose key for transliterated Arabic, so "Abdur-Rahman bin Auf" finds "Abd al-Rahman ibn Awf".
  // tools/build.py has the same function and writes the keys; keep the two in step.
  const DROP = new Set(["al", "el", "ul", "the", "of", "surah", "sura", "surat", "imam", "sheikh", "shaykh"]);
  const SUN = new Set(["ar", "as", "an", "at", "az", "ad", "ash", "adh", "ath"]);
  const SWAPS = [["ch", "sh"], ["ph", "f"], ["ou", "u"], ["oo", "u"], ["ee", "i"], ["ei", "ai"], ["ey", "ai"], ["ay", "ai"],
    ["e", "a"], ["o", "u"], ["y", "i"], ["q", "k"], ["c", "k"], ["dh", "d"]];
  function fold(text) {
    const s = String(text).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’'`ʿʾʻʽ‘]/g, "");
    const toks = s.split(/[^a-z0-9]+/).filter(Boolean), out = [];
    toks.forEach((t, i) => {
      if (DROP.has(t)) return;
      if (SUN.has(t) && i + 1 < toks.length && toks[i + 1].startsWith(t.slice(1))) return;
      if (["ibn", "bin", "ben", "b"].includes(t)) t = "bn";
      else if (["bint", "binti", "bent"].includes(t)) t = "bnt";
      else if (["abu", "abou", "abi", "aba", "abo"].includes(t)) t = "abu";
      else if (["abdullah", "abdallah", "abdillah", "abdollah", "abdulla"].includes(t)) t = "abdallah";
      else {
        const m = /^abd[aeu]([lrsndtz])(.*)$/.exec(t);
        if (m) t = "abd" + (m[1] === "l" || m[2][0] === m[1] ? m[2] : m[1] + m[2]);
        else if (t.length > 3 && (t.endsWith("ah") || t.endsWith("eh"))) t = t.slice(0, -1);
      }
      out.push(t);
    });
    let k = out.join("");
    for (const [a, b] of SWAPS) k = k.split(a).join(b);
    return k.replace(/(.)\1+/g, "$1");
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
    if (p.f) {
      p.loose = new Map(); p.looseTraps = new Map();
      for (const a of p.answers) for (const k of a.k) p.loose.set(k, a);
      for (const t of p.traps) for (const k of t.k) p.looseTraps.set(k, t);
    }
    p.pack = DATA.topics[p.topic].pack;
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
  // Typing slips forgiven for a spelling of this length.
  function slack(n) { return n.length >= 13 ? 3 : n.length >= 8 ? 2 : n.length >= 5 ? 1 : 0; }

  // Returns {kind: "answer", answer, typo} | {kind: "trap", why} | {kind: "none"} | {kind: "empty"}.
  function match(prompt, text) {
    const n = norm(text);
    if (!n) return { kind: "empty" };
    const forms = variants(n);
    for (const f of forms) if (prompt.keys.has(f)) return { kind: "answer", answer: prompt.keys.get(f), typo: false };
    for (const f of forms) if (prompt.trapKeys.has(f)) return { kind: "trap", why: prompt.trapKeys.get(f).why };
    const loose = prompt.f ? fold(text) : "";
    if (loose) {
      if (prompt.loose.has(loose)) return { kind: "answer", answer: prompt.loose.get(loose), typo: false };
      if (prompt.looseTraps.has(loose)) return { kind: "trap", why: prompt.looseTraps.get(loose).why };
    }
    return nearest(prompt.keys, prompt.trapKeys, n) || (loose && nearest(prompt.loose, prompt.looseTraps, loose)) || { kind: "none" };
  }

  // A typo only counts when exactly one answer or trap is closest, and the first letter is right.
  // Traps are in the running so that a slip on a wrong answer is not read as a right one.
  function nearest(keys, traps, n) {
    const max = slack(n);
    if (!max) return null;
    let best = max + 1, found = null, tie = false;
    for (const table of [keys, traps]) {
      for (const [k, a] of table) {
        if (k[0] !== n[0] || k.length < 5) continue;
        const d = distance(n, k, Math.min(max, slack(k)));
        if (d < best) { best = d; found = a; tie = false; }
        else if (d === best && d <= max && a !== found) tie = true;
      }
    }
    if (!found || best > max || tie) return null;
    return found.why ? { kind: "trap", why: found.why } : { kind: "answer", answer: found, typo: true };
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

  // How many of a round's seven prompts each pack supplies: one each, and the rest to the larger packs.
  const byPack = DATA.packs.map((_, i) => DATA.prompts.filter((p) => p.pack === i));
  const QUOTA = byPack.map(() => 1);
  for (let left = ROUND - QUOTA.length; left > 0; left--) {
    let pick = 0;
    byPack.forEach((list, i) => { if (list.length / (QUOTA[i] + 1) > byPack[pick].length / (QUOTA[pick] + 1)) pick = i; });
    QUOTA[pick]++;
  }
  const CYCLE = Math.min(...byPack.map((list, i) => Math.floor(list.length / QUOTA[i])));

  // The same seven prompts for everyone on a given date, drawn from every pack. Each pack is
  // dealt out in turn, so no prompt comes round again until a whole cycle of days has passed.
  function dailyPrompts(key) {
    const n = dayNumber(key) - 1;
    const cycle = Math.floor(n / CYCLE), slot = ((n % CYCLE) + CYCLE) % CYCLE;
    const rand = rng(0x9e3779b1 ^ (cycle * 2654435761));
    const picks = [];
    byPack.forEach((list, i) => picks.push(...shuffle(list, rand).slice(slot * QUOTA[i], (slot + 1) * QUOTA[i])));
    return shuffle(picks, rng(0x85ebca6b ^ (n * 2246822519)));
  }

  // A practice round of up to seven prompts, least-played first. sel is {pack} or {topic},
  // or neither for a mix of every pack in the daily round's proportions.
  function practicePrompts(sel, seen) {
    const fresh = (pool, count) => {
      const mixed = shuffle(pool, Math.random);
      mixed.sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0));
      return mixed.slice(0, count);
    };
    let picks;
    if (sel.topic != null) picks = fresh(DATA.prompts.filter((p) => p.topic === sel.topic), ROUND);
    else if (sel.pack != null) picks = fresh(byPack[sel.pack], ROUND);
    else picks = [].concat(...byPack.map((list, i) => fresh(list, QUOTA[i])));
    return shuffle(picks, Math.random);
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
      ["bone", "femer", "Femur"], ["cranial-nerve", "vagus", "Vagus nerve"], ["scientist", "darwin", "Charles Darwin"],
      ["carbohydrate", "lactase", "trap"], ["amino-acid", "James", "none"],
      ["amino-acid", "lysin", "Lysine"], ["amino-acid", "tryptophane", "Tryptophan"], ["carbohydrate", "lactasse", "trap"], ["organelle", "endoplasmic reticulim", "Endoplasmic reticulum"],
      ["organelle", "mitocondrian", "Mitochondrion"], ["wild-cat", "leppard", "Leopard"], ["wild-cat", "lion", "Lion"], ["wild-cat", "zzzzz", "none"],
      ["surah", "surat al-baqarah", "Al-Baqara"], ["surah", "Yaseen", "Ya-Sin"], ["surah", "the cow", "Al-Baqara"], ["surah", "ayatul kursi", "trap"],
      ["companion", "Abdurrahman bin Auf", "Abd al-Rahman ibn Awf"], ["companion", "abu talib", "trap"], ["companion", "Omar", "Umar"],
      ["prophet", "Moses", "Musa"], ["prophet", "luqman", "trap"], ["leb-city", "Saida", "Sidon"], ["leb-city", "Zahleh", "Zahle"],
      ["leb-food", "tabouli", "Tabbouleh"], ["cattle-breed", "holstein", "Holstein"], ["citrus", "mango", "trap"]
    ];
    for (const [id, text, want] of cases) {
      const m = match(byId.get(id), text);
      const got = m.kind === "answer" ? m.answer.n : m.kind;
      if (got !== want) bad.push("case " + id + " '" + text + "': wanted " + want + ", got " + got);
    }
    for (const [text, want] of DATA.foldTests) if (fold(text) !== want) bad.push("fold('" + text + "') = " + fold(text) + ", build.py has " + want);
    const days = new Set();
    for (let i = 0; i < CYCLE; i++) {
      const key = dateKey(new Date(EPOCH + i * 86400000 + 43200000));
      const ps = dailyPrompts(key);
      if (ps.length !== ROUND) bad.push("daily " + key + " has " + ps.length + " prompts");
      if (new Set(ps.map((p) => p.pack)).size !== DATA.packs.length) bad.push("daily " + key + " misses a pack");
      ps.forEach((p) => days.add(p.id));
    }
    if (days.size !== CYCLE * ROUND) bad.push("daily prompts repeat inside a cycle");
    const report = { quota: QUOTA, cycleDays: CYCLE, prompts: DATA.prompts.length, answers: DATA.prompts.reduce((s, p) => s + p.answers.length, 0), spellings, problems: bad };
    console.log(bad.length ? "Endemic.check: " + bad.length + " problems" : "Endemic.check: all good", report);
    return report;
  }

  window.Endemic = { DATA, TIERS, ROUND, byId, norm, match, rarity, dateKey, dayNumber, dailyPrompts, practicePrompts, fold, check };
})();
