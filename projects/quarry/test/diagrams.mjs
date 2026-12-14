// Checks every diagram block in the lessons and practice problems against diagram.js's validate().
//   node test/diagrams.mjs
import { ALL } from "../js/challenges/index.js";
import { validate } from "../js/diagram.js";
let n = 0, bad = 0;
for (const c of ALL) for (const text of [c.lesson, c.debrief]) for (const m of String(text || "").matchAll(/^(?:~~~|```)diagram\n([\s\S]*?)\n(?:~~~|```)$/gm)) {
  n++;
  try { validate(JSON.parse(m[1])); } catch (e) { bad++; console.log(`FAIL ${c.id}: ${e.message}`); }
}
console.log(`${n} diagrams, ${bad} failures`);
process.exit(bad ? 1 : 0);
