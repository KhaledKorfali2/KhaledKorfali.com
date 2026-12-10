// Practice: extra problems that open as lessons are solved. Each has its own
// freshly generated target and its own flag or answer, and no walkthrough.
//
// A problem is written as:
//   { id: "x-…", after: "<lesson id>", title, objective, workspace: { type },
//     setup(ctx),                     // the target, exactly as in a lesson
//     check(input, ctx, env),         // optional, with answerLabel / answerPlaceholder
//     hints: ["…"],                   // nudges; a pointer back to the lesson is added in front
//     explain: `…`,                   // shown once solved: how to get there, and the defender's point
//     solve(env, ctx) }               // a reference solver that works from the target alone (used by test/practice.mjs)
// Track, certifications, level and the flag slug come from the lesson named in `after`.
// Same ground rules as the lessons: read, identify and prevent. Every target is simulated and read-only.
import { ALL, byId } from "../challenges/index.js";
import crypto from "./crypto.js";
import wire from "./wire.js";
import parse from "./parse.js";
import db from "./db.js";
import memory from "./memory.js";
import asm from "./asm.js";

const order = new Map(ALL.map((c, i) => [c.id, i]));

function build(p) {
  const lesson = byId(p.after);
  if (!lesson) throw new Error(`practice ${p.id}: no lesson "${p.after}"`);
  return {
    level: lesson.level, time: 5, certs: lesson.certs, ...p, practice: true, track: lesson.track,
    slug: `practice_${p.id.slice(2).replace(/-/g, "_")}`,
    lesson: `This is practice: a new target and no walkthrough. Everything you need was covered by the lesson **${lesson.title}** or earlier, and the Toolkit is one click away at the top of the target panel.`,
    hints: [`It builds on the lesson **${lesson.title}**. Re-read its *Do it* steps if you're stuck on where to start.`, ...(p.hints || [])],
    debrief: `### How to solve it\n${p.explain}`,
  };
}

export const PRACTICE = [...crypto, ...wire, ...parse, ...db, ...memory, ...asm].map(build).sort((a, b) => order.get(a.after) - order.get(b.after));
const ids = new Set();
for (const p of PRACTICE) { if (!/^x-/.test(p.id) || ids.has(p.id) || byId(p.id)) throw new Error(`practice id "${p.id}" must be unique and start with x-`); ids.add(p.id); }

export const practiceById = (id) => PRACTICE.find((p) => p.id === id);
/** The problems a given lesson opens. */
export const practiceFor = (lessonId) => PRACTICE.filter((p) => p.after === lessonId);
