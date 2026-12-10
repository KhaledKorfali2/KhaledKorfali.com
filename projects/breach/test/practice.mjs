// Proves every practice problem is solvable from its target alone, on several seeds:
// runs setup(), hands the result to the problem's reference solver, and checks the answer
// the way the page does. Also checks that junk is rejected and that seeds really vary.
//   node test/practice.mjs [seed...]
import { ALL } from "../js/challenges/index.js";
import { PRACTICE, practiceFor } from "../js/practice/index.js";
import { makeCtx, defaultCheck } from "../js/flags.js";

const seeds = process.argv.slice(2).length ? process.argv.slice(2) : ["0123456789abcdef01234567", "deadbeefdeadbeefdeadbeef", "a1b2c3d4e5f60718293a4b5c", "ffffffff0000000011111111"];
const TYPES = new Set(["files", "sql", "pcap", "browser"]);
let bad = 0, runs = 0;
const fail = (id, msg) => { bad++; console.log(`FAIL ${id}: ${msg}`); };

for (const p of PRACTICE) {
  for (const k of ["title", "objective", "explain", "setup", "solve"]) if (!p[k]) fail(p.id, `missing ${k}`);
  if (!TYPES.has(p.workspace?.type)) fail(p.id, `unknown workspace ${p.workspace?.type}`);
  if (p.hints.length < 2) fail(p.id, "needs at least one authored hint");
  if (p.check && !p.answerLabel) fail(p.id, "a custom check needs an answerLabel");
  const answers = new Set();
  for (const seed of seeds) {
    runs++;
    try {
      const ctx = makeCtx(seed, p), env = await p.setup(ctx);
      const ok = async (v) => (p.check ? !!(await p.check(v, ctx, env)) : defaultCheck(v, ctx));
      const answer = String(await p.solve(env, ctx));
      answers.add(answer);
      if (!(await ok(answer))) fail(p.id, `solver's answer "${answer.slice(0, 60)}" is rejected (seed ${seed.slice(0, 6)})`);
      for (const junk of ["", "x", "0", "BREACH{nope_000000}", "999999999", "definitely wrong", "a b c d e", "abcde"]) if (junk !== answer && await ok(junk)) fail(p.id, `accepts "${junk}"`);
      if (env.files) for (const f of env.files) if (!f.name || f.data == null || !String(f.data.length)) fail(p.id, `bad file ${f.name}`);
      if (p.workspace.type === "sql" && !(env.tables?.length && env.tables.every((t) => t.rows.length && t.rows.every((r) => r.length === t.cols.length)))) fail(p.id, "bad tables");
      if (p.workspace.type === "pcap" && !env.packets?.length) fail(p.id, "no packets");
    } catch (e) { fail(p.id, `threw: ${e.stack || e}`); }
  }
  if (answers.size < 2) fail(p.id, "the answer is the same for every seed");
}
const uncovered = ["crypto", "pkt", "parse", "db", "mem", "asm"].flatMap((t) => ALL.filter((c) => c.track === t && !practiceFor(c.id).length).map((c) => c.id));
console.log(`${PRACTICE.length} problems, ${runs} runs, ${bad} failures${uncovered.length ? `; lessons without practice in the covered tracks: ${uncovered.join(", ")}` : ""}`);
process.exit(bad ? 1 : 0);
