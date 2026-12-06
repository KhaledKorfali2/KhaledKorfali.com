/* Lumen's rules: how light moves across the board. No drawing in here.
   The game uses this to show the beams, and the puzzle generator uses the same
   code to count every solution to a puzzle, so the two can never disagree.
   Runs in the browser (window.LumenModel) and in Node (module.exports).

   Light travels from cell to cell in one of four directions. Its colour is a
   mix of red, green and blue, stored as three bits (white is all three).

   Pieces the player places:
     mirror    turns the beam a quarter turn; two ways round ("/" or "\")
     splitter  lets the beam through and also reflects a copy, like a mirror
     prism     splits white light: red turns left, green goes straight, blue turns right
     red / green / blue filter   lets only that colour through

   A puzzle is solved when every target is lit by exactly its colour. */
(function (root) {
  "use strict";

  const R = 1, G = 2, B = 4, WHITE = 7;
  // Directions: 0 right, 1 down, 2 left, 3 up.
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // A "/" mirror sends right→up, up→right, left→down, down→left; "\" is the other way.
  const SLASH = [3, 2, 1, 0], BACKSLASH = [1, 0, 3, 2];
  const FILTERS = { red: R, green: G, blue: B };
  const TURNABLE = { mirror: true, splitter: true };       // pieces with two orientations

  const M = { R: R, G: G, B: B, WHITE: WHITE, DX: DX, DY: DY, FILTERS: FILTERS, TURNABLE: TURNABLE };

  /* Build the fixed parts of a level into a grid for fast lookup.
     level = { w, h, emitters: [{x, y, d, c}], targets: [{x, y, c}], walls: [[x, y]], tray: {mirror: 2, ...} } */
  M.board = function (level) {
    const cells = new Array(level.w * level.h).fill(null);
    level.walls.forEach(function (p) { cells[p[0] + p[1] * level.w] = { t: "wall" }; });
    level.emitters.forEach(function (e) { cells[e.x + e.y * level.w] = { t: "emitter", d: e.d, c: e.c }; });
    level.targets.forEach(function (t, i) { cells[t.x + t.y * level.w] = { t: "target", c: t.c, i: i }; });
    return cells;
  };

  /* Follow every beam. `pieces` is a map from cell index to { t, o }.
     Returns { lit: colours reaching each target, seen: colours crossing each cell and direction,
               solved, segments: [[x1, y1, x2, y2, colour], ...] for drawing }. */
  M.trace = function (level, fixed, pieces, wantSegments) {
    const w = level.w, h = level.h;
    const seen = new Uint8Array(w * h * 4);
    const lit = new Uint8Array(level.targets.length);
    const queue = [];
    const segments = wantSegments ? [] : null;
    level.emitters.forEach(function (e) { queue.push(e.x, e.y, e.d, e.c); });

    while (queue.length) {
      const c = queue.pop(), d = queue.pop(), y0 = queue.pop(), x0 = queue.pop();
      let x = x0 + DX[d], y = y0 + DY[d];
      // Step forward until something stops or redirects the beam.
      for (;;) {
        if (x < 0 || y < 0 || x >= w || y >= h) { if (segments) segments.push([x0, y0, x - DX[d] * 0.5, y - DY[d] * 0.5, c]); break; }
        const k = x + y * w, slot = k * 4 + d;
        const fresh = c & ~seen[slot];
        if (!fresh) { if (segments) segments.push([x0, y0, x, y, c]); break; }      // this light has been along here already
        seen[slot] |= c;
        const f = fixed[k], p = pieces[k];
        if (f) {
          if (f.t === "target") { lit[f.i] |= c; }
          else { if (segments) segments.push([x0, y0, x - DX[d] * 0.5, y - DY[d] * 0.5, c]); break; }   // wall or emitter
        }
        if (p) {
          if (segments) segments.push([x0, y0, x, y, c]);
          if (p.t === "mirror") queue.push(x, y, (p.o ? BACKSLASH : SLASH)[d], c);
          else if (p.t === "splitter") { queue.push(x, y, d, c); queue.push(x, y, (p.o ? BACKSLASH : SLASH)[d], c); }
          else if (p.t === "prism") {
            if (c & R) queue.push(x, y, (d + 3) % 4, R);
            if (c & G) queue.push(x, y, d, G);
            if (c & B) queue.push(x, y, (d + 1) % 4, B);
          } else {
            const through = c & FILTERS[p.t];
            if (through) queue.push(x, y, d, through);
          }
          break;
        }
        x += DX[d]; y += DY[d];
      }
    }
    let solved = level.targets.length > 0;
    for (let i = 0; i < lit.length; i++) if (lit[i] !== level.targets[i].c) solved = false;
    return { lit: lit, seen: seen, solved: solved, segments: segments };
  };

  /* Count every way to solve a level with the pieces in its tray.
     Only cells a beam already crosses are tried, because a piece anywhere else
     does nothing. Returns { full: solutions using every piece, partial: solutions
     that leave a piece unused, example: one full solution }. */
  M.solve = function (level, limit) {
    limit = limit || 60;
    const fixed = M.board(level), w = level.w, n = w * level.h;
    const types = Object.keys(level.tray).filter(function (t) { return level.tray[t] > 0; });
    const left = {};
    let total = 0;
    types.forEach(function (t) { left[t] = level.tray[t]; total += left[t]; });
    const pieces = {}, visited = new Set(), full = new Set(), partial = new Set();
    let example = null;

    function key() {
      return Object.keys(pieces).sort(function (a, b) { return a - b; }).map(function (k) { return k + pieces[k].t[0] + (pieces[k].o || 0); }).join("|");
    }
    function go(used) {
      const id = key();
      if (visited.has(id)) return;
      visited.add(id);
      if (full.size + partial.size >= limit || visited.size > (M.SEARCH_CAP || 400000)) return;
      const res = M.trace(level, fixed, pieces, false);
      if (res.solved) {
        if (used === total) { full.add(id); if (!example) example = JSON.parse(JSON.stringify(pieces)); }
        else partial.add(id);
        return;                               // adding more pieces to a solved board isn't a new idea
      }
      if (used === total) return;
      for (let k = 0; k < n; k++) {
        if (fixed[k] || pieces[k]) continue;
        const s = res.seen;
        if (!(s[k * 4] | s[k * 4 + 1] | s[k * 4 + 2] | s[k * 4 + 3])) continue;      // no light here: pointless
        for (let ti = 0; ti < types.length; ti++) {
          const t = types[ti];
          if (!left[t]) continue;
          left[t]--;
          for (let o = 0; o < (TURNABLE[t] ? 2 : 1); o++) {
            pieces[k] = { t: t, o: o };
            go(used + 1);
          }
          delete pieces[k];
          left[t]++;
        }
      }
    }
    go(0);
    return { full: full.size, partial: partial.size, example: example, searched: visited.size };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = M;
  else root.LumenModel = M;
})(typeof window !== "undefined" ? window : globalThis);
