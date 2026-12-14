// Checks every ~~~diagram block in the lessons: it must parse, and a join diagram must model cleanly.
//   node test/diagrams.mjs
import { ALL } from "../js/challenges/index.js";
import { joinModel } from "../js/diagram.js";
let n = 0, bad = 0;
for (const c of ALL) for (const text of [c.lesson, c.debrief]) for (const m of String(text || "").matchAll(/^~~~diagram\n([\s\S]*?)\n~~~$/gm)) {
  n++;
  try {
    const spec = JSON.parse(m[1]);
    if (spec.type === "join") { const r = joinModel(spec); if (!r.result.length) throw new Error("empty result"); }
    else if (spec.type === "chain") { if (!(spec.nodes?.length > 1) || spec.links?.length !== spec.nodes.length - 1) throw new Error("chain needs n nodes and n-1 links"); }
    else throw new Error(`unknown type ${spec.type}`);
  } catch (e) { bad++; console.log(`FAIL ${c.id}: ${e.message}`); }
}
console.log(`${n} diagrams, ${bad} failures`);
process.exit(bad ? 1 : 0);
