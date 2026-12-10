// Practice for the Databases & SQL track. See ./index.js for the format.
// The SQL problems' reference solvers compute the answer from the table rows directly.
import { norm } from "../flags.js";

const FIRST = ["ana", "ben", "chloe", "dev", "elif", "farid", "grace", "hugo", "ines", "jonas", "kira", "liam", "maya", "noor", "omar", "priya", "quinn", "rosa", "sami", "tess", "uma", "viktor", "wren", "yusuf", "zoe"];
const two = (n) => String(n).padStart(2, "0");
const table = (env, name) => env.tables.find((t) => t.name === name).rows;
const stamp = (ctx, day = 7) => `2026-11-${two(day)} ${two(ctx.int(7, 19))}:${two(ctx.int(0, 59))}:${two(ctx.int(0, 59))}`;
const tally = (rows, key, val = () => 1) => { const m = {}; for (const r of rows) m[key(r)] = (m[key(r)] || 0) + val(r); return Object.entries(m).sort((a, b) => b[1] - a[1]); };

export default [
  { id: "x-db-select-laptop", after: "db-select", title: "The Unencrypted Laptop", objective: "Exactly one Windows laptop in the finance department has disk encryption turned off. Query the devices table to find it and submit its asset code.",
    workspace: { type: "sql" },
    setup(ctx) {
      const n = 48, target = ctx.int(8, n - 5), rows = [];
      for (let i = 0; i < n; i++) {
        let os = ctx.pick(["windows", "macos", "linux"]), dept = ctx.pick(["finance", "eng", "sales", "support"]), enc = ctx.rng() > 0.3;
        if (os === "windows" && dept === "finance") enc = true;
        if (i === target) { os = "windows"; dept = "finance"; enc = false; }
        rows.push([i + 1, `${dept.slice(0, 3)}-${os.slice(0, 3)}-${ctx.hex(4)}`, os, dept, enc, i === target ? ctx.flag : `BREACH{practice_db_select_laptop_${ctx.hex(6)}}`]);
      }
      return { tables: [{ name: "devices", cols: [["id", "int"], ["hostname", "text"], ["os", "text"], ["dept", "text"], ["encrypted", "bool"], ["asset_code", "text"]], rows }], query: "SELECT * FROM devices LIMIT 5;" };
    },
    hints: ["Three conditions joined with AND: the os, the dept, and encrypted.", "`SELECT * FROM devices WHERE os = 'windows' AND dept = 'finance' AND encrypted = false;`"],
    explain: "Three conditions and two `AND`s: `WHERE os = 'windows' AND dept = 'finance' AND encrypted = false`. One row comes back, and its `asset_code` is the flag. Every other row has a flag-shaped code too, so reading the table by eye doesn't work; the query does.\n\n**Defender's point:** this is a compliance query. An asset inventory that can answer \"which machines holding sensitive data are unencrypted?\" in one line is one of the most useful things a security team owns.",
    solve: (env) => table(env, "devices").find((r) => r[2] === "windows" && r[3] === "finance" && r[4] === false)[5] },
  { id: "x-db-select-key", after: "db-select", title: "The Key Nobody Revoked", objective: "One API key with the admin scope has not been revoked. Query the api_keys table to find it and submit its secret.",
    workspace: { type: "sql" },
    setup(ctx) {
      const n = 40, target = ctx.int(6, n - 4), rows = [];
      for (let i = 0; i < n; i++) {
        let scope = ctx.pick(["read", "read", "write", "admin", "billing"]), revoked = ctx.rng() > 0.6;
        if (scope === "admin") revoked = true;
        if (i === target) { scope = "admin"; revoked = false; }
        rows.push([i + 1, `${ctx.word()}-${ctx.pick(["ci", "etl", "bot", "cron", "app"])}`, scope, revoked, i === target ? ctx.flag : `BREACH{practice_db_select_key_${ctx.hex(6)}}`]);
      }
      return { tables: [{ name: "api_keys", cols: [["id", "int"], ["name", "text"], ["scope", "text"], ["revoked", "bool"], ["secret", "text"]], rows }], query: "SELECT * FROM api_keys LIMIT 5;" };
    },
    hints: ["Filter on two columns: scope and revoked.", "`SELECT name, secret FROM api_keys WHERE scope = 'admin' AND revoked = false;`"],
    explain: "`WHERE scope = 'admin' AND revoked = false` returns the single live admin key. Asking for only `name, secret` instead of `*` keeps the result to what you need.\n\n**Defender's point:** powerful credentials should be few, short-lived and reviewed. A query like this, run on a schedule, is a cheap access review. Also, real systems store only a hash of an API key, never the secret itself.",
    solve: (env) => table(env, "api_keys").find((r) => r[2] === "admin" && r[3] === false)[4] },
  { id: "x-db-agg-target", after: "db-aggregate", title: "Which Account Is Under Attack", objective: "Failed logins are coming from many addresses, but they are aimed at one account. Summarise the logins table to find the username with the most failed logins and submit it.",
    answerLabel: "Username", answerPlaceholder: "a username",
    workspace: { type: "sql" },
    setup(ctx) {
      const users = ctx.shuffle(FIRST).slice(0, 12), victim = ctx.pick(users), ev = [];
      for (let i = 0; i < 110; i++) ev.push([ctx.pick(users), "198.51.100." + ctx.int(2, 60), ctx.rng() > 0.1]);
      for (let i = 0, n = ctx.int(34, 48); i < n; i++) ev.push([victim, `203.0.113.${ctx.int(2, 250)}`, false]);
      const rows = ctx.shuffle(ev).map((e, i) => [i + 1, stamp(ctx), e[0], e[1], e[2]]);
      return { _user: victim, tables: [{ name: "logins", cols: [["id", "int"], ["at", "timestamp"], ["username", "text"], ["src_ip", "text"], ["success", "bool"]], rows }], query: "SELECT COUNT(*) FROM logins WHERE success = false;" };
    },
    check: (input, ctx, env) => norm.text(input) === env._user,
    hints: ["Keep only the failures with WHERE, then GROUP BY username and COUNT.", "`SELECT username, COUNT(*) AS fails FROM logins WHERE success = false GROUP BY username ORDER BY fails DESC;`"],
    explain: "`WHERE success = false` keeps the failures, `GROUP BY username` makes one row per account, `COUNT(*)` counts them and `ORDER BY … DESC` puts the target first. Grouping by `src_ip` instead shows nothing unusual, because the attempts are spread across many addresses.\n\n**Defender's point:** this is password spraying in reverse: many sources, one account. Rate limits and lockouts keyed only on source IP miss it; key them on the account as well, and alert on failure counts per username.",
    solve: (env) => tally(table(env, "logins").filter((r) => r[4] === false), (r) => r[2])[0][0] },
  { id: "x-db-agg-bytes", after: "db-aggregate", title: "Who Sent the Most Out", objective: "The transfers table records every upload. Find the user who sent the largest TOTAL number of bytes to the destination 'external' and submit the username.",
    answerLabel: "Username", answerPlaceholder: "a username",
    workspace: { type: "sql" },
    setup(ctx) {
      const users = ctx.shuffle(FIRST).slice(0, 10), [culprit, decoy] = users, ev = [];
      for (const u of users) for (let i = 0, n = ctx.int(6, 12); i < n; i++) ev.push([u, ctx.pick(["internal", "internal", "backup", "external"]), ctx.int(20000, 4000000)]);
      for (let i = 0; i < 14; i++) ev.push([culprit, "external", ctx.int(38000000, 61000000)]);
      ev.push([decoy, "external", ctx.int(180000000, 240000000)]);
      ev.push([users[2], "backup", ctx.int(900000000, 990000000)]);
      const rows = ctx.shuffle(ev).map((e, i) => [i + 1, stamp(ctx, ctx.int(3, 7)), e[0], e[1], e[2]]);
      return { _user: culprit, tables: [{ name: "transfers", cols: [["id", "int"], ["at", "timestamp"], ["username", "text"], ["dest", "text"], ["bytes", "int"]], rows }], query: "SELECT * FROM transfers ORDER BY bytes DESC LIMIT 5;" };
    },
    check: (input, ctx, env) => norm.text(input) === env._user,
    hints: ["The starter query shows the biggest single transfers. The question is about totals, and only to 'external'.", "`SELECT username, SUM(bytes) AS total FROM transfers WHERE dest = 'external' GROUP BY username ORDER BY total DESC;`"],
    explain: "The largest single row is a backup job, and the largest single external upload belongs to someone else. The answer needs `WHERE dest = 'external'`, `GROUP BY username` and `SUM(bytes)`: one user sent many medium-sized uploads that add up to far more than anyone else.\n\n**Defender's point:** exfiltration is often done in pieces that are each unremarkable. Alert on totals per user per day, not only on single large transfers.",
    solve: (env) => tally(table(env, "transfers").filter((r) => r[3] === "external"), (r) => r[2], (r) => r[4])[0][0] },
  { id: "x-db-join-badge", after: "db-join", title: "A Badge That Should Be Dead", objective: "One person who has left the company (active is false) still has door events after their account was closed. Join employees to door_events to find them and submit the username.",
    answerLabel: "Username", answerPlaceholder: "a username",
    workspace: { type: "sql" },
    setup(ctx) {
      const names = ctx.shuffle(FIRST).slice(0, 18), gone = new Set(ctx.shuffle([...names.keys()]).slice(0, 4)), culprit = [...gone][ctx.int(0, 3)];
      const employees = names.map((n, i) => [i + 1, n, ctx.pick(["finance", "eng", "sales", "support"]), !gone.has(i)]), ev = [];
      for (let i = 0; i < 130; i++) { let e; do e = ctx.int(0, names.length - 1); while (gone.has(e)); ev.push([e + 1, ctx.pick(["lobby", "floor-2", "floor-3", "car-park"])]); }
      for (let i = 0, n = ctx.int(3, 6); i < n; i++) ev.push([culprit + 1, ctx.pick(["server-room", "lobby", "floor-3"])]);
      const door_events = ctx.shuffle(ev).map((e, i) => [i + 1, e[0], e[1], stamp(ctx, ctx.int(3, 7))]);
      return { _user: names[culprit], tables: [{ name: "employees", cols: [["id", "int"], ["username", "text"], ["dept", "text"], ["active", "bool"]], rows: employees }, { name: "door_events", cols: [["id", "int"], ["employee_id", "int"], ["door", "text"], ["at", "timestamp"]], rows: door_events }], query: "SELECT * FROM door_events LIMIT 5;" };
    },
    check: (input, ctx, env) => norm.text(input) === env._user,
    hints: ["door_events has only an employee_id. The name and the active flag are in employees, so you need a JOIN on `employees.id = door_events.employee_id`.", "`SELECT e.username, d.door, d.at FROM door_events d JOIN employees e ON e.id = d.employee_id WHERE e.active = false;`"],
    explain: "Neither table answers the question alone: door events know an ID, and only `employees` knows who is inactive. `JOIN employees e ON e.id = d.employee_id WHERE e.active = false` returns a handful of rows, all for one person, including a door they had no reason to use.\n\n**Defender's point:** leaving the company has to revoke every kind of access on the same day: accounts, badges, keys, VPN. Joining HR status against access logs is the standard check that it really happened.",
    solve: (env) => { const off = new Map(table(env, "employees").filter((r) => r[3] === false).map((r) => [r[0], r[1]])); return off.get(table(env, "door_events").find((r) => off.has(r[1]))[1]); } },
  { id: "x-db-injection-js", after: "db-injection", title: "The Same Bug in JavaScript", objective: "Four functions in a Node.js data layer run queries. One puts request input straight into the SQL text. Submit the number of the line where that happens.",
    answerLabel: "Line number", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const fns = ctx.shuffle([
        ["async function getUser(db, id) {", '  return db.query("SELECT id, name, email FROM users WHERE id = $1", [id]);', "}"],
        ["async function findByEmail(db, email) {", "  return db.query(`SELECT id, name, email FROM users WHERE email = '${email}'`);", "}"],
        ["async function listTeam(db, team) {", "  // COLUMNS is the constant above, not request input", "  return db.query(`SELECT ${COLUMNS} FROM users WHERE team = $1`, [team]);", "}"],
        ["async function recentLogins(db, userId, limit) {", '  const sql = "SELECT at, src_ip FROM logins WHERE user_id = $1 " +', '              "ORDER BY at DESC LIMIT $2";', "  return db.query(sql, [userId, limit]);", "}"],
      ]);
      const lines = ["// users.js: data access for the accounts service (node-postgres)", 'const COLUMNS = "id, name, team";', ""];
      for (const f of fns) lines.push(...f, "");
      lines.push("module.exports = { getUser, findByEmail, listTeam, recentLogins };");
      return { _line: lines.findIndex((l) => l.includes("'${email}'")) + 1, files: [{ name: "users.js", kind: "code", label: "JS", note: "Data access layer of a web API (Node.js, node-postgres).", data: lines.join("\n") }] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["`$1`, `$2` are placeholders: the values travel separately, in the array. Those calls are safe.", "Two functions use a template literal with `${…}`. One interpolates a constant defined in the file. The other interpolates a function parameter, between quote marks."],
    explain: "`findByEmail` builds its SQL with a template literal that drops the `email` parameter between two quotes. Whatever the request sends becomes part of the statement. `listTeam` also uses `${…}`, but with a constant written in the file, and its user input still goes through `$1`; the other two use placeholders throughout.\n\n**Defender's point:** the rule is the same in every language: SQL text is fixed, and values travel as parameters. Here that means `WHERE email = $1` with `[email]`. Linters can flag template literals passed to `query()`.",
    solve: (env) => String(env.files[0].data.split("\n").findIndex((l) => /'\$\{/.test(l)) + 1) },
  { id: "x-db-sqli-count", after: "db-sqli-log", title: "How Many Times Did They Ask", objective: "This statement log covers an injection attack on a product search. Submit how many logged statements contain a UNION SELECT that the application never wrote.",
    answerLabel: "Injected UNION statements", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const cats = ["garden", "tools", "kitchen", "lighting", "outdoor", "storage"], lines = [];
      let sec = 20 * 60 + ctx.int(0, 40);
      const ts = () => { sec += ctx.int(1, 7); return `2026-11-05 03:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)} UTC`; };
      const add = (q) => lines.push(`${ts()} [${ctx.int(5100, 5130)}] shop_app@shop LOG:  statement: ${q}`);
      const normal = () => add(ctx.pick([`SELECT id, name, price FROM products WHERE category = '${ctx.pick(cats)}'`, `SELECT id, name, price FROM products WHERE name LIKE '%${ctx.pick(["hose", "lamp", "shelf", "pan", "drill"])}%'`, `SELECT COUNT(*) FROM cart_items WHERE cart_id = ${ctx.int(100, 999)}`]));
      const base = "SELECT id, name, price FROM products WHERE name LIKE '%";
      for (let i = 0, n = ctx.int(4, 7); i < n; i++) normal();
      add(`${base}'%'`); normal();
      add(`${base}' ORDER BY 3-- %'`); add(`${base}' ORDER BY 4-- %'`); normal();
      const n = ctx.int(4, 8), probes = ["NULL, NULL, NULL", "1, version(), 3", "1, current_user, 3", "1, table_name, 3 FROM information_schema.tables", "1, column_name, 3 FROM information_schema.columns WHERE table_name = 'customers'", "id, email, 3 FROM customers", "id, password_hash, 3 FROM customers", "id, card_last4, 3 FROM customers"];
      for (let i = 0; i < n; i++) { add(`${base}' UNION SELECT ${probes[i]}-- %'`); if (ctx.rng() > 0.5) normal(); }
      for (let i = 0, m = ctx.int(3, 6); i < m; i++) normal();
      return { _n: n, files: [{ name: "postgresql.log", kind: "log", note: "PostgreSQL statement log (log_statement = 'all') for the shop database.", data: lines.join("\n") }] };
    },
    check: (input, ctx, env) => norm.num(input) === env._n,
    hints: ["The application's own queries never contain UNION. Filter the log for it.", "The `ORDER BY 3` and `ORDER BY 4` lines are the attacker counting columns first. They are part of the attack but not UNION statements."],
    explain: "Filter for `UNION SELECT` and count. The lines before them show the method: a lone quote to see whether input reaches the SQL, `ORDER BY 3` then `ORDER BY 4` to learn the query has three columns, and then one UNION after another, first reading version and user, then table and column names, then the customer data itself.\n\n**Defender's point:** the fix is a parameterised query, which makes every one of these inputs a harmless search string. For detection, `UNION SELECT` and `information_schema` in a statement log from an application that never uses them is as clear an alert as you will get.",
    solve: (env) => String(env.files[0].data.split("\n").filter((l) => /UNION SELECT/.test(l)).length) },
  { id: "x-db-priv-grants", after: "db-privileges", title: "One Grant Too Many", objective: "Review the privilege grants for the shop database. One statement gives every role on the server full access to every table. Submit its line number.",
    answerLabel: "Line number", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const rules = ctx.shuffle(["GRANT SELECT ON ALL TABLES IN SCHEMA public TO reporting_ro;", "GRANT SELECT, INSERT, UPDATE ON orders TO shop_app;", "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO PUBLIC;", "GRANT SELECT ON products TO shop_app;", "GRANT SELECT, INSERT ON audit_log TO shop_app;", "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO shop_owner;"]);
      const lines = ["-- grants.sql: privileges for the shop database", "-- applied by the deploy pipeline after every migration", "", "REVOKE CREATE ON SCHEMA public FROM PUBLIC;", "GRANT USAGE ON SCHEMA public TO shop_app, reporting_ro;", "", ...rules, "", "-- end"];
      return { _line: lines.findIndex((l) => /TO PUBLIC;/.test(l) && /^GRANT ALL/.test(l)) + 1, files: [{ name: "grants.sql", kind: "code", label: "SQL", note: "PostgreSQL privilege grants. PUBLIC is a built-in name meaning every role.", data: lines.join("\n") }] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["Read who each GRANT is *to*. Most name one role.", "`PUBLIC` is not a role someone created: it means everyone, including roles added later."],
    explain: "One line grants `ALL PRIVILEGES … TO PUBLIC`. `PUBLIC` is PostgreSQL's built-in name for every role, present and future, so that statement lets any account that can connect read, change and delete every table. The line granting ALL to `shop_owner` looks similar but names one role, the owner.\n\n**Defender's point:** least privilege: grant each role only the operations it needs on the tables it needs, never grant to `PUBLIC`, and review grants with `\\dp` or `information_schema.role_table_grants` as part of every deploy.",
    solve: (env) => String(env.files[0].data.split("\n").findIndex((l) => /^GRANT ALL.*TO PUBLIC;/.test(l)) + 1) },
];
