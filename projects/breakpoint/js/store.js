// Saved state: the learner's seed, solved challenges, chosen tool, hints opened.
import { newSeed } from "./core.js";

const KEY = "breakpoint.v1";
let state;

function load() {
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }
  if (!Number.isInteger(state.seed) || state.seed <= 0) state.seed = newSeed();
  state.solved ||= {};
  state.hints ||= {};
  state.tool ||= "Terminal";
  save();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: keep going in memory */ } }

load();

export const seed = () => state.seed >>> 0;
export const isSolved = (id) => Boolean(state.solved[id]);
export const solvedCount = () => Object.keys(state.solved).length;
export const markSolved = (id) => { state.solved[id] = Date.now(); save(); };
export const tool = () => state.tool;
export const setTool = (t) => { state.tool = t; save(); };
export const hintsShown = (id) => state.hints[id] || 0;
export const showHint = (id) => { state.hints[id] = hintsShown(id) + 1; save(); };
export function reset() { state = { seed: newSeed() }; save(); load(); }
