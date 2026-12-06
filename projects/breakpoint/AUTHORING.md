# Adding challenges to Breakpoint

A challenge is three things:

| Piece | Where | What it is |
|-------|-------|------------|
| The broken program | `programs/<name>.py` or `.c` | A real, runnable file with one bug, ending in the shared harness |
| The reference result | `js/refs.js` | A JavaScript function that computes what the **fixed** program computes |
| The lesson | `content/<id>.md` | Teaching text, three walkthroughs, hints and the solution |

plus one line in `js/challenges.js` and one entry in `tests/fixes.json`.

## How flags work

The site writes the learner's seed and a check value into the `SEED` and `CHECK`
lines of the program. The program builds its data from the seed, computes a
32-bit result and calls `finish(result)`. `finish` prints a flag only when the
result matches `CHECK`. The site computes the same result with `REFS[id](seed)`
and so knows which flag to accept.

So the JavaScript in `refs.js` must mirror the fixed program exactly, including
the order in which random numbers are drawn. `js/core.js` holds the JavaScript
twins of the harness (`mix`, `Rng`, `flagFor`).

## Steps

1. Copy the nearest program in `programs/`. Keep the harness at the bottom
   unchanged apart from `SLUG`. Give `Rng(...)` / `rng_seed(...)` a new salt.
2. Make the bug deterministic: the broken program must crash, hang or give a
   wrong result for **every** seed. Don't leave a comment that names the bug.
3. Add `"<id>"(seed) { ... }` to `REFS` in `js/refs.js`.
4. Add the challenge to a unit in `js/challenges.js`. `id` is permanent;
   `slug` must equal `SLUG` in the program.
5. Add the fix to `tests/fixes.json` as `[text to find, replacement]` pairs.
6. Write `content/<id>.md` with these `##` sections, in this order:
   `Terminal`, `VS Code`, `Neovim`, `Hints` (a bullet list, shown one at a
   time) and `Solution`. Everything before `## Terminal` is the lesson.

## Testing

```bash
node tests/gen.mjs      # writes buggy and fixed copies for several seeds
python3 tests/run.py    # buggy copies must print no flag; fixed copies must print the expected one
```

Needs Node, Python 3 and gcc. Run every debugger command you put in a
walkthrough against the real program before publishing it: several first drafts
of these lessons had commands that did not behave as written.

## Things that will catch you out

- In C, don't draw two random numbers in one expression: the order is unspecified.
- Keep Python results inside 53 bits before the final mask, or mirror the
  wrap-around in JavaScript with `Math.imul` and `>>> 0`.
- The page's Content-Security-Policy blocks inline `style` attributes and inline
  scripts. Set styles through the DOM or a class.
- Lesson Markdown is a small subset: headings, paragraphs, fenced code, inline
  code, bold, links, lists, tables, block quotes. No nested lists.
