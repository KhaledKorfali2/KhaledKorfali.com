// Key-value course engine: a Redis-style store with a redis-cli style prompt.
// This is an emulator written for the course, not Redis itself: it covers the
// commands the lessons use (strings, expiry, hashes, lists, sets, sorted sets,
// MULTI/EXEC) and prints replies the way redis-cli does. Two commands are
// lesson-only and are labelled as such wherever they appear: TICK moves the
// console's clock, and DB.GET / DB.SET stand in for the application's SQL
// database in the caching lessons.
import { canon } from "./common.js";
import { shopTables } from "../data/shop.js";

export const meta = { id: "redis", name: "Redis", prompt: "127.0.0.1:6379> ", note: "redis-cli style · key-value store emulator", placeholder: "SET greeting hello\nGET greeting", sidebar: "Keys" };
export async function loadRuntime() { return null; }

class RedisError extends Error {}
const err = (m) => { throw new RedisError(m); };
const WRONGTYPE = "WRONGTYPE Operation against a key holding the wrong kind of value";
const OK = { status: "OK" };
const up = (s) => String(s).toUpperCase();

/** redis-cli splits on spaces; double quotes take escapes, single quotes are literal. */
export function tokens(line) {
  const out = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    while (i < n && /\s/.test(line[i])) i++;
    if (i >= n) break;
    let cur = "";
    if (line[i] === '"' || line[i] === "'") {
      const q = line[i++];
      let closed = false;
      while (i < n) {
        const c = line[i];
        if (c === "\\" && q === '"' && i + 1 < n) { const d = line[i + 1]; cur += d === "n" ? "\n" : d === "t" ? "\t" : d; i += 2; continue; }
        if (c === q) { closed = true; i++; break; }
        cur += c; i++;
      }
      if (!closed || (i < n && !/\s/.test(line[i]))) err("Invalid argument(s): unbalanced quotes");
    } else { while (i < n && !/\s/.test(line[i])) cur += line[i++]; }
    out.push(cur);
  }
  return out;
}
const glob = (p) => new RegExp(`^${p.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
const int = (s, what = "value") => { if (!/^-?\d+$/.test(String(s))) err(`ERR ${what} is not an integer or out of range`); return Number(s); };
const float = (s) => { const t = String(s).toLowerCase(); if (t === "inf" || t === "+inf") return Infinity; if (t === "-inf") return -Infinity; if (t === "" || Number.isNaN(Number(s))) err("ERR value is not a valid float"); return Number(s); };
const num = (x) => (x === Infinity ? "inf" : x === -Infinity ? "-inf" : String(Number(x.toFixed(10))));

/** A store: keys with typed values and optional expiry, on a clock that only TICK moves. */
export function makeStore(rows) {
  const keys = new Map();   // key → { type, v, exp }
  const db = Object.fromEntries(Object.entries(rows).map(([t, list]) => [t, new Map(list.map((r) => [String(r.id), { ...r.row }]))]));
  let now = 0, queue = null;

  const live = (k) => { const e = keys.get(k); if (e && e.exp !== undefined && e.exp <= now) { keys.delete(k); return undefined; } return e; };
  const get = (k, type) => { const e = live(k); if (e && e.type !== type) err(WRONGTYPE); return e; };
  const make = (k, type, v) => { const e = { type, v }; keys.set(k, e); return e; };
  const need = (k, type, init) => get(k, type) || make(k, type, init());
  const prune = (k) => { const e = keys.get(k); if (e && e.type !== "string" && (e.v.size === 0 || e.v.length === 0)) keys.delete(k); };
  const arity = (a, min, max = min) => { if (a.length < min || a.length > max) err(`ERR wrong number of arguments for '${a.cmd}' command`); };
  const zsorted = (e) => [...e.v.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const slice = (arr, start, stop) => { const n = arr.length; let s = int(start), t = int(stop); if (s < 0) s = Math.max(0, n + s); if (t < 0) t = n + t; return arr.slice(s, t + 1); };
  const withScores = (list, on) => (on ? list.flatMap(([m, s]) => [m, num(s)]) : list.map(([m]) => m));
  const bound = (s) => { const ex = String(s).startsWith("("); return { v: float(ex ? String(s).slice(1) : s), ex }; };
  const inRange = (score, lo, hi) => (lo.ex ? score > lo.v : score >= lo.v) && (hi.ex ? score < hi.v : score <= hi.v);
  const ttlOf = (k, unit) => { const e = live(k); return !e ? -2 : e.exp === undefined ? -1 : Math.ceil((e.exp - now) / unit); };
  const expire = (k, ms) => { const e = live(k); if (!e) return 0; if (ms <= 0) { keys.delete(k); return 1; } e.exp = now + ms; return 1; };
  const incr = (k, by) => { const e = get(k, "string"); const cur = e ? int(e.v) : 0; const v = cur + by; if (e) e.v = String(v); else make(k, "string", String(v)); return v; };
  const dbTable = (t) => db[String(t).toLowerCase()] || err(`ERR DB: no table called '${t}'. Tables: ${Object.keys(db).join(", ")}`);

  const C = {
    PING: (a) => (a.length ? a[0] : { status: "PONG" }),
    ECHO: (a) => { arity(a, 1); return a[0]; },
    // ── strings ──
    SET(a) {
      if (a.length < 2) arity(a, 2);
      const [k, v, ...opt] = a;
      let ms, nx = false, xx = false, keep = false;
      for (let i = 0; i < opt.length; i++) {
        const o = up(opt[i]);
        if (o === "EX" || o === "PX") { const n = int(opt[++i] ?? "", "value"); if (n <= 0) err("ERR invalid expire time in 'set' command"); ms = o === "EX" ? n * 1000 : n; }
        else if (o === "NX") nx = true; else if (o === "XX") xx = true; else if (o === "KEEPTTL") keep = true;
        else err("ERR syntax error");
      }
      const old = live(k);
      if ((nx && old) || (xx && !old)) return null;
      const e = make(k, "string", v);
      if (ms !== undefined) e.exp = now + ms; else if (keep && old && old.exp !== undefined) e.exp = old.exp;
      return OK;
    },
    SETNX: (a) => { arity(a, 2); if (live(a[0])) return 0; make(a[0], "string", a[1]); return 1; },
    SETEX: (a) => { arity(a, 3); const n = int(a[1]); if (n <= 0) err("ERR invalid expire time in 'setex' command"); make(a[0], "string", a[2]).exp = now + n * 1000; return OK; },
    GET: (a) => { arity(a, 1); const e = get(a[0], "string"); return e ? e.v : null; },
    GETDEL: (a) => { arity(a, 1); const e = get(a[0], "string"); if (!e) return null; keys.delete(a[0]); return e.v; },
    MSET: (a) => { if (!a.length || a.length % 2) arity(a, -1); for (let i = 0; i < a.length; i += 2) make(a[i], "string", a[i + 1]); return OK; },
    MGET: (a) => { if (!a.length) arity(a, 1); return a.map((k) => { const e = live(k); return e && e.type === "string" ? e.v : null; }); },
    INCR: (a) => { arity(a, 1); return incr(a[0], 1); },
    DECR: (a) => { arity(a, 1); return incr(a[0], -1); },
    INCRBY: (a) => { arity(a, 2); return incr(a[0], int(a[1])); },
    DECRBY: (a) => { arity(a, 2); return incr(a[0], -int(a[1])); },
    APPEND: (a) => { arity(a, 2); const e = need(a[0], "string", () => ""); e.v += a[1]; return e.v.length; },
    STRLEN: (a) => { arity(a, 1); const e = get(a[0], "string"); return e ? e.v.length : 0; },
    // ── keys ──
    DEL: (a) => { if (!a.length) arity(a, 1); let n = 0; for (const k of a) if (live(k)) { keys.delete(k); n++; } return n; },
    EXISTS: (a) => { if (!a.length) arity(a, 1); return a.filter((k) => live(k)).length; },
    TYPE: (a) => { arity(a, 1); const e = live(a[0]); return { status: e ? e.type : "none" }; },
    KEYS: (a) => { arity(a, 1); const re = glob(a[0]); return [...keys.keys()].filter((k) => live(k) && re.test(k)).sort(); },
    SCAN(a) {
      if (!a.length) arity(a, 1);
      int(a[0], "cursor");
      let re = /.*/;
      for (let i = 1; i < a.length; i += 2) { const o = up(a[i]); if (o === "MATCH") re = glob(a[i + 1] ?? ""); else if (o === "COUNT") int(a[i + 1] ?? ""); else err("ERR syntax error"); }
      return ["0", [...keys.keys()].filter((k) => live(k) && re.test(k)).sort()];   // small data: one pass returns everything
    },
    DBSIZE: () => [...keys.keys()].filter((k) => live(k)).length,
    RENAME: (a) => { arity(a, 2); const e = live(a[0]); if (!e) err("ERR no such key"); keys.delete(a[0]); keys.set(a[1], e); return OK; },
    FLUSHDB: () => { keys.clear(); return OK; },
    EXPIRE: (a) => { arity(a, 2); return expire(a[0], int(a[1]) * 1000); },
    PEXPIRE: (a) => { arity(a, 2); return expire(a[0], int(a[1])); },
    TTL: (a) => { arity(a, 1); return ttlOf(a[0], 1000); },
    PTTL: (a) => { arity(a, 1); return ttlOf(a[0], 1); },
    PERSIST: (a) => { arity(a, 1); const e = live(a[0]); if (!e || e.exp === undefined) return 0; delete e.exp; return 1; },
    // ── hashes ──
    HSET(a) { if (a.length < 3 || a.length % 2 === 0) arity(a, -1); const e = need(a[0], "hash", () => new Map()); let n = 0; for (let i = 1; i < a.length; i += 2) { if (!e.v.has(a[i])) n++; e.v.set(a[i], a[i + 1]); } return n; },
    HSETNX: (a) => { arity(a, 3); const e = need(a[0], "hash", () => new Map()); if (e.v.has(a[1])) return 0; e.v.set(a[1], a[2]); return 1; },
    HGET: (a) => { arity(a, 2); const e = get(a[0], "hash"); return e && e.v.has(a[1]) ? e.v.get(a[1]) : null; },
    HMGET: (a) => { if (a.length < 2) arity(a, 2); const e = get(a[0], "hash"); return a.slice(1).map((f) => (e && e.v.has(f) ? e.v.get(f) : null)); },
    HGETALL: (a) => { arity(a, 1); const e = get(a[0], "hash"); return e ? [...e.v.entries()].flat() : []; },
    HKEYS: (a) => { arity(a, 1); const e = get(a[0], "hash"); return e ? [...e.v.keys()] : []; },
    HVALS: (a) => { arity(a, 1); const e = get(a[0], "hash"); return e ? [...e.v.values()] : []; },
    HLEN: (a) => { arity(a, 1); const e = get(a[0], "hash"); return e ? e.v.size : 0; },
    HEXISTS: (a) => { arity(a, 2); const e = get(a[0], "hash"); return e && e.v.has(a[1]) ? 1 : 0; },
    HDEL: (a) => { if (a.length < 2) arity(a, 2); const e = get(a[0], "hash"); if (!e) return 0; let n = 0; for (const f of a.slice(1)) if (e.v.delete(f)) n++; prune(a[0]); return n; },
    HINCRBY(a) { arity(a, 3); const by = int(a[2]); const e = need(a[0], "hash", () => new Map()); const cur = e.v.has(a[1]) ? (/^-?\d+$/.test(e.v.get(a[1])) ? Number(e.v.get(a[1])) : err("ERR hash value is not an integer")) : 0; e.v.set(a[1], String(cur + by)); return cur + by; },
    // ── lists ──
    LPUSH: (a) => { if (a.length < 2) arity(a, 2); const e = need(a[0], "list", () => []); for (const v of a.slice(1)) e.v.unshift(v); return e.v.length; },
    RPUSH: (a) => { if (a.length < 2) arity(a, 2); const e = need(a[0], "list", () => []); e.v.push(...a.slice(1)); return e.v.length; },
    LPOP: (a) => { arity(a, 1); const e = get(a[0], "list"); if (!e) return null; const v = e.v.shift(); prune(a[0]); return v; },
    RPOP: (a) => { arity(a, 1); const e = get(a[0], "list"); if (!e) return null; const v = e.v.pop(); prune(a[0]); return v; },
    LLEN: (a) => { arity(a, 1); const e = get(a[0], "list"); return e ? e.v.length : 0; },
    LRANGE: (a) => { arity(a, 3); const e = get(a[0], "list"); return e ? slice(e.v, a[1], a[2]) : []; },
    LINDEX: (a) => { arity(a, 2); const e = get(a[0], "list"); const i = int(a[1]); return e ? e.v.at(i) ?? null : null; },
    LTRIM: (a) => { arity(a, 3); const e = get(a[0], "list"); if (e) { e.v = slice(e.v, a[1], a[2]); prune(a[0]); } return OK; },
    // ── sets ──
    SADD: (a) => { if (a.length < 2) arity(a, 2); const e = need(a[0], "set", () => new Set()); let n = 0; for (const m of a.slice(1)) if (!e.v.has(m)) { e.v.add(m); n++; } return n; },
    SREM: (a) => { if (a.length < 2) arity(a, 2); const e = get(a[0], "set"); if (!e) return 0; let n = 0; for (const m of a.slice(1)) if (e.v.delete(m)) n++; prune(a[0]); return n; },
    SMEMBERS: (a) => { arity(a, 1); const e = get(a[0], "set"); return e ? [...e.v].sort() : []; },
    SISMEMBER: (a) => { arity(a, 2); const e = get(a[0], "set"); return e && e.v.has(a[1]) ? 1 : 0; },
    SCARD: (a) => { arity(a, 1); const e = get(a[0], "set"); return e ? e.v.size : 0; },
    SINTER: (a) => { if (!a.length) arity(a, 1); const sets = a.map((k) => get(k, "set")?.v || new Set()); return [...sets[0]].filter((m) => sets.every((s) => s.has(m))).sort(); },
    SUNION: (a) => { if (!a.length) arity(a, 1); return [...new Set(a.flatMap((k) => [...(get(k, "set")?.v || [])]))].sort(); },
    SDIFF: (a) => { if (!a.length) arity(a, 1); const rest = a.slice(1).map((k) => get(k, "set")?.v || new Set()); return [...(get(a[0], "set")?.v || [])].filter((m) => !rest.some((s) => s.has(m))).sort(); },
    // ── sorted sets ──
    ZADD(a) {
      if (a.length < 3) arity(a, 3);
      let i = 1, nx = false, xx = false, ch = false;
      for (; i < a.length; i++) { const o = up(a[i]); if (o === "NX") nx = true; else if (o === "XX") xx = true; else if (o === "CH") ch = true; else break; }
      const pairs = a.slice(i);
      if (!pairs.length || pairs.length % 2) err("ERR syntax error");
      const scored = []; for (let j = 0; j < pairs.length; j += 2) scored.push([pairs[j + 1], float(pairs[j])]);
      const e = need(a[0], "zset", () => new Map());
      let added = 0, changed = 0;
      for (const [m, s] of scored) { const had = e.v.has(m); if ((nx && had) || (xx && !had)) continue; if (!had) added++; else if (e.v.get(m) !== s) changed++; e.v.set(m, s); }
      prune(a[0]);
      return ch ? added + changed : added;
    },
    ZINCRBY: (a) => { arity(a, 3); const e = need(a[0], "zset", () => new Map()); const s = (e.v.get(a[2]) || 0) + float(a[1]); e.v.set(a[2], s); return num(s); },
    ZSCORE: (a) => { arity(a, 2); const e = get(a[0], "zset"); return e && e.v.has(a[1]) ? num(e.v.get(a[1])) : null; },
    ZCARD: (a) => { arity(a, 1); const e = get(a[0], "zset"); return e ? e.v.size : 0; },
    ZREM: (a) => { if (a.length < 2) arity(a, 2); const e = get(a[0], "zset"); if (!e) return 0; let n = 0; for (const m of a.slice(1)) if (e.v.delete(m)) n++; prune(a[0]); return n; },
    ZRANK: (a) => { arity(a, 2); const e = get(a[0], "zset"); if (!e) return null; const i = zsorted(e).findIndex(([m]) => m === a[1]); return i < 0 ? null : i; },
    ZREVRANK: (a) => { arity(a, 2); const e = get(a[0], "zset"); if (!e) return null; const i = zsorted(e).reverse().findIndex(([m]) => m === a[1]); return i < 0 ? null : i; },
    ZCOUNT: (a) => { arity(a, 3); const e = get(a[0], "zset"); const lo = bound(a[1]), hi = bound(a[2]); return e ? zsorted(e).filter(([, s]) => inRange(s, lo, hi)).length : 0; },
    ZRANGE(a) {
      if (a.length < 3) arity(a, 3);
      let rev = false, scores = false, by = false;
      for (const o of a.slice(3).map(up)) { if (o === "REV") rev = true; else if (o === "WITHSCORES") scores = true; else if (o === "BYSCORE") by = true; else err("ERR syntax error"); }
      const e = get(a[0], "zset"); if (!e) return [];
      let list = zsorted(e);
      if (by) { const lo = bound(rev ? a[2] : a[1]), hi = bound(rev ? a[1] : a[2]); list = list.filter(([, s]) => inRange(s, lo, hi)); if (rev) list.reverse(); }
      else { if (rev) list.reverse(); list = slice(list, a[1], a[2]); }
      return withScores(list, scores);
    },
    ZREVRANGE: (a) => { if (a.length < 3 || a.length > 4) arity(a, 3); return C.ZRANGE([a[0], a[1], a[2], "REV", ...a.slice(3)]); },
    ZRANGEBYSCORE: (a) => { if (a.length < 3 || a.length > 4) arity(a, 3); return C.ZRANGE([a[0], a[1], a[2], "BYSCORE", ...a.slice(3)]); },
    // ── lesson-only: the console's clock, and a stand-in for the application's SQL database ──
    TICK: (a) => { arity(a, 1); const s = int(a[0]); if (s < 0) err("ERR TICK takes a number of seconds, 0 or more"); now += s * 1000; return { status: `(lesson command) the clock moved forward ${s} second${s === 1 ? "" : "s"}` }; },
    "DB.GET": (a) => { arity(a, 2); const row = dbTable(a[0]).get(String(a[1])); return row ? JSON.stringify(row) : null; },
    "DB.SET": (a) => {
      arity(a, 4);
      const row = dbTable(a[0]).get(String(a[1])); if (!row) err(`ERR DB: no row ${a[1]} in ${a[0]}`);
      if (!(a[2] in row)) err(`ERR DB: no column '${a[2]}'. Columns: ${Object.keys(row).join(", ")}`);
      row[a[2]] = typeof row[a[2]] === "number" ? float(a[3]) : a[3];
      return OK;
    },
  };

  function exec(argv) {
    const name = up(argv[0]);
    if (name === "MULTI") { if (queue) err("ERR MULTI calls can not be nested"); queue = []; return OK; }
    if (name === "DISCARD") { if (!queue) err("ERR DISCARD without MULTI"); queue = null; return OK; }
    if (name === "EXEC") {
      if (!queue) err("ERR EXEC without MULTI");
      const q = queue; queue = null;
      return q.map((cmd) => { try { return call(cmd); } catch (e) { if (e instanceof RedisError) return { error: e.message }; throw e; } });
    }
    if (!C[name]) err(`ERR unknown command '${argv[0]}'${name === "SELECT" || name === "SHOW" ? ". This is a key-value store: there is no SQL here. Try KEYS * or HELP." : ". Try HELP."}`);
    if (queue) { queue.push(argv); return { status: "QUEUED" }; }
    return call(argv);
  }
  function call(argv) { const args = argv.slice(1); args.cmd = argv[0].toLowerCase(); return C[up(argv[0])](args); }

  return {
    exec,
    listKeys: () => [...keys.keys()].filter((k) => live(k)).sort().map((k) => ({ key: k, type: keys.get(k).type, v: keys.get(k).v, ttl: ttlOf(k, 1000) })),
    snapshot: () => ({ now, keys: [...keys.entries()].map(([k, e]) => [k, { type: e.type, exp: e.exp, v: e.type === "string" ? e.v : e.type === "list" ? [...e.v] : e.type === "set" ? [...e.v] : [...e.v.entries()] }]), db: Object.fromEntries(Object.entries(db).map(([t, m]) => [t, [...m.entries()].map(([id, row]) => [id, { ...row }])])) }),
    restore(s) { now = s.now; keys.clear(); for (const [k, e] of s.keys) keys.set(k, { type: e.type, ...(e.exp === undefined ? {} : { exp: e.exp }), v: e.type === "string" ? e.v : e.type === "list" ? [...e.v] : e.type === "set" ? new Set(e.v) : new Map(e.v) }); for (const [t, list] of Object.entries(s.db)) db[t] = new Map(list.map(([id, row]) => [id, { ...row }])); },
    commands: () => Object.keys(C).concat("MULTI", "EXEC", "DISCARD").sort(),
  };
}

/** Replies printed the way redis-cli prints them. */
export function show(v, indent = "") {
  if (v === null || v === undefined) return "(nil)";
  if (typeof v === "number") return `(integer) ${v}`;
  if (typeof v === "string") return JSON.stringify(v);
  if (v.status !== undefined) return v.status;
  if (v.error !== undefined) return `(error) ${v.error}`;
  if (!v.length) return "(empty array)";
  const w = String(v.length).length;
  return v.map((x, i) => { const label = `${String(i + 1).padStart(w)}) `; return `${i ? indent : ""}${label}${show(x, indent + " ".repeat(label.length))}`; }).join("\n");
}
// Redis sends numbers back as integers or as strings depending on the command; compare them as text.
const same = (a, b) => { const t = (v) => (Array.isArray(v) ? v.map(t) : typeof v === "number" ? String(v) : v); return canon(t(a)) === canon(t(b)); };
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? (v.status ?? v.error) : Array.isArray(v) ? v.map(plain) : v);

/** The shop's rows as objects keyed by table, for DB.GET. */
function shopRows(seed) {
  const out = {};
  for (const t of shopTables(seed)) out[t.name] = t.rows.map((r, i) => ({ id: i + 1, row: Object.fromEntries([...(t.id ? [[t.id, i + 1]] : []), ...t.cols.map((c, j) => [c, r[j]])]) }));
  return out;
}
const lines = (text) => text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const HELP = (store) => `This console understands these commands (a subset of Redis):\n${store.commands().filter((c) => c !== "TICK" && !c.startsWith("DB.")).join(" ")}\n\nLesson-only commands, not part of Redis:\n  TICK seconds                    move this console's clock forward, to watch keys expire\n  DB.GET table id                 read a row from the shop's SQL database, as JSON\n  DB.SET table id column value    change one column of a row in that database`;

export async function open({ seed, challenge: c, ctx }) {
  // The caching lessons bring their own small fixed database (c.db), so their answers don't depend on the seed.
  const shop = shopRows(seed), rows = c.db || shop;
  const store = makeStore(rows);
  for (const cmd of c.setup ? c.setup(ctx, shop) : []) store.exec(tokens(cmd));
  const pristine = store.snapshot();
  const fresh = () => { const s = makeStore(rows); s.restore(pristine); return s; };
  const value = (s, cmd) => plain(s.exec(tokens(cmd)));

  function run(text) {
    const out = [];
    for (const stmt of lines(text)) {
      try {
        const argv = tokens(stmt);
        if (!argv.length) continue;
        if (up(argv[0]) === "HELP") { out.push({ kind: "text", stmt, text: HELP(store) }); continue; }
        const v = store.exec(argv);
        out.push({ kind: "docs", stmt, reply: plain(v), text: show(v), checkable: true });
      } catch (e) {
        if (!(e instanceof RedisError)) throw e;
        out.push({ kind: "error", stmt, message: `(error) ${e.message}` });
        break;
      }
    }
    return out;
  }
  const describe = (k) => {
    const ttl = k.ttl >= 0 ? [{ name: "expires in", type: `${k.ttl}s` }] : [];
    const short = (s) => (String(s).length > 28 ? `${String(s).slice(0, 27)}…` : String(s));
    if (k.type === "string") return { cols: [{ name: short(k.v), type: "" }, ...ttl], preview: `GET ${k.key}` };
    if (k.type === "hash") return { cols: [...[...k.v.entries()].slice(0, 12).map(([f, v]) => ({ name: f, type: short(v) })), ...ttl], preview: `HGETALL ${k.key}` };
    if (k.type === "list") return { cols: [{ name: `${k.v.length} items`, type: "" }, ...ttl], preview: `LRANGE ${k.key} 0 -1` };
    if (k.type === "set") return { cols: [{ name: `${k.v.size} members`, type: "" }, ...ttl], preview: `SMEMBERS ${k.key}` };
    return { cols: [{ name: `${k.v.size} members`, type: "" }, ...ttl], preview: `ZRANGE ${k.key} 0 -1 WITHSCORES` };
  };
  return {
    run,
    tables: () => { const list = store.listKeys(); return list.length ? list.slice(0, 80).map((k) => ({ name: k.key, note: k.type, ...describe(k) })) : [{ name: "(no keys yet)", note: "", cols: [], preview: "KEYS *" }]; },
    expected(solution) { const s = fresh(); let last = null; for (const cmd of lines(solution)) last = value(s, cmd); return { reply: last }; },
    compare: (mine, exp) => (same(mine.reply, exp.reply) ? { ok: true } : { ok: false, msg: Array.isArray(exp.reply) && Array.isArray(mine.reply) && mine.reply.length !== exp.reply.length ? `Not there yet: the target reply has ${exp.reply.length} items; yours has ${mine.reply.length}.` : "Not there yet: the reply differs from the target. Re-read the objective." }),
    shape: (exp) => (Array.isArray(exp.reply) ? `a reply of ${exp.reply.length} item${exp.reply.length === 1 ? "" : "s"}` : "a single reply"),
    /** expect: a command (or several, the last one's reply counts) run on the untouched data. */
    resolve: (checks) => checks.map((k) => { if (!("expect" in k)) return k; const s = fresh(); let last = null; for (const cmd of [].concat(k.expect)) last = value(s, cmd); return { ...k, is: last }; }),
    /** Checks only ever run read-only commands, so looking never changes the learner's data. */
    check(k) {
      try {
        if (k.same) { const [a, b] = k.same.map((cmd) => value(store, cmd)); return (k.orNil && a === null) || (a !== null && same(a, b)); }
        const v = value(store, k.cmd);
        if ("min" in k || "max" in k) return typeof v === "number" && v >= (k.min ?? -Infinity) && v <= (k.max ?? Infinity);
        return same(v, k.is);
      } catch { return false; }
    },
    close() {},
  };
}
