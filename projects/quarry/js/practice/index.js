// Practice: homework problems that open as lessons are solved. Each one is a
// small challenge with its own flag, no starter and no walkthrough, using only
// what the course has covered up to the lesson named in `after`.
//
// A problem is written as:
//   { id: "x-…", after: "<lesson id>", title, objective, solution,
//     mode ("match" unless given), ordered, mustUse, checks, setup, hints: [extra nudges],
//     like: "<lesson id>"   // borrow that lesson's setup tables (and its database, for the caching lessons)
//   }
// Everything else (engine, track, flag slug, lesson text, hints, debrief) is filled in here.
import { ALL, byId } from "../challenges/index.js";
import mysql from "./mysql.js";
import others from "./others.js";
import mysql2 from "./mysql2.js";
import others2 from "./others2.js";
import others3 from "./others3.js";

const FENCE = { mysql: "sql", sqlite: "sql", postgres: "sql", pandas: "python", mongo: "js", redis: "" };
const order = new Map(ALL.map((c, i) => [c.id, i]));

function build(p) {
  const lesson = byId(p.after);
  if (!lesson) throw new Error(`practice ${p.id}: no lesson "${p.after}"`);
  const like = p.like ? byId(p.like) : null;
  if (p.like && !like) throw new Error(`practice ${p.id}: no lesson "${p.like}" to borrow a setup from`);
  const shown = `~~~${FENCE[lesson.engine] ?? ""}\n${p.solution}\n~~~`;
  const mode = p.mode || "match";
  return {
    level: lesson.level, time: 5, ...p, mode, practice: true,
    engine: lesson.engine, track: lesson.track,
    slug: `practice_${p.id.slice(2).replace(/-/g, "_")}`,
    tags: ["practice", ...(p.tags || [])],
    setup: p.setup || like?.setup, db: p.db || like?.db,
    lesson: `This is homework. There is no starter and no walkthrough: work it out in the console with what you've covered up to **${lesson.title}**.${mode === "verify" ? " The checklist under the editor shows what has to be true when you're done." : mode === "match" ? " The line under the editor tells you the shape of the target result, and what's off when yours doesn't match." : ""}${p.context ? `\n\n${p.context}` : ""}`,
    hints: [`It builds on the lesson **${lesson.title}**. The sidebar lists the tables and columns you can use.`, ...(p.hints || []), `One way to do it:\n${shown}`],
    debrief: `### One way to do it\n${shown}\n${p.why || "There is usually more than one correct answer. If yours looks different and it passed, it is just as right; compare the two and see which you find easier to read."}`,
  };
}

export const PRACTICE = [...mysql, ...mysql2, ...others, ...others2, ...others3].map(build).sort((a, b) => order.get(a.after) - order.get(b.after));
const ids = new Set();
for (const p of PRACTICE) { if (!/^x-/.test(p.id) || ids.has(p.id) || byId(p.id)) throw new Error(`practice id "${p.id}" must be unique and start with x-`); ids.add(p.id); }

export const practiceById = (id) => PRACTICE.find((p) => p.id === id);
/** The problems a given lesson opens. */
export const practiceFor = (lessonId) => PRACTICE.filter((p) => p.after === lessonId);
