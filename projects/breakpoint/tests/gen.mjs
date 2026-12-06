// Step 1 of the test: write a buggy and a fixed copy of every program for a few
// seeds, plus the flag each fixed copy should print. tests/run.py does step 2.
//   node tests/gen.mjs      (from projects/breakpoint)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { CHALLENGES } from "../js/challenges.js";
import { REFS } from "../js/refs.js";
import { personalize, flagFor } from "../js/core.js";

const SEEDS = [1, 42, 123456789, 0xdeadbeef, 0xffffffff, 0x80000000, 2026];
const fixes = JSON.parse(readFileSync("tests/fixes.json", "utf8"));
rmSync("tests/.out", { recursive: true, force: true });
const expected = [];
for (const ch of CHALLENGES) {
  const template = readFileSync(`programs/${ch.file}`, "utf8");
  if (!template.includes(`"${ch.slug}"`)) throw new Error(`${ch.id}: slug not in ${ch.file}`);
  if (!REFS[ch.id]) throw new Error(`${ch.id}: no reference result`);
  for (const seed of SEEDS) {
    const result = REFS[ch.id](seed);
    const buggy = personalize(template, seed, result);
    let fixed = buggy;
    for (const [from, to] of fixes[ch.id]) {
      if (!fixed.includes(from)) throw new Error(`${ch.id}: fix text not found: ${from}`);
      fixed = fixed.replace(from, to);
    }
    for (const [kind, src] of [["buggy", buggy], ["fixed", fixed]]) {
      const dir = `tests/.out/${seed}/${ch.id}/${kind}`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/${ch.file}`, src);
    }
    expected.push({ id: ch.id, seed, file: ch.file, lang: ch.lang, flag: flagFor(ch.slug, seed, result), hasBug: fixes[ch.id].length > 0 });
  }
}
writeFileSync("tests/.out/expected.json", JSON.stringify(expected));
console.log(`wrote ${expected.length} cases`);
