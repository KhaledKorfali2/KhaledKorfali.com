# Adding challenges to Breach

Breach is a set of **tracks**, each a list of **challenges**. A challenge gives
the learner a simulated target, and they extract a flag from it. This guide
covers adding a challenge or a track by hand.

## Ground rules

These shaped the whole course. Keep to them.

- **Analysis and defence only.** Challenges teach by reading, identifying and
  preventing: find the leaked secret, spot the flaw in the code, trace the
  attacker in the log. They don't teach building working exploits against real
  systems.
- **Every target is simulated and read-only.** Nothing talks to the network.
  The page's Content-Security-Policy has `connect-src 'none'`.
- **Untrusted HTML only ever renders inside the sandbox frame** (`js/engines/sandbox.js`),
  which has its own origin and policy. The app itself treats all input as text.
- **End each challenge with the defender's view.** The `debrief` says how the
  problem is prevented or detected in practice.

## Where things are

| Path | What it holds |
|------|---------------|
| `js/challenges/<track>.js` | One file per track, exporting an array of challenges |
| `js/challenges/index.js` | The list of tracks, in order |
| `js/flags.js` | Per-learner flags, from a seed stored in the browser |
| `js/store.js` | Saved progress (`localStorage` key `breach.v1`) |
| `js/main.js` | Screens, and `submit()`, which checks an answer |

## A challenge

Copy the nearest existing challenge and change it. The fields:

```js
{
  id: "web-my-challenge",          // unique, never changes once published
  title: "A Short Title",
  level: 1,                        // 1 (easiest) to 4
  slug: "words_for_the_flag",      // goes inside the flag text
  time: 5,                         // minutes, roughly
  certs: ["Security+"],            // certifications it maps to
  objective: "One sentence: what to find.",
  lesson: `Markdown teaching text.`,
  hints: ["A nudge.", "A stronger nudge.", "Nearly the answer."],
  workspace: { type: "browser" },  // or "files", "pcap", "sql", …
  setup(ctx) { return { /* the simulated target, containing ctx.flag */ }; },
  debrief: `What happened, and how defenders stop it.`,
}
```

Optional: `check(value, ctx, env)` for answers that aren't the flag itself,
with `answerLabel` and `answerPlaceholder` for the input box.

Look at an existing challenge with the same `workspace.type` to see what
`setup` must return for it.

## Things that will catch you out

- **Lessons are JavaScript template literals.** A backtick inside one ends the
  string. Escape code fences and inline code as the existing lessons do.
- **`ctx` is created once and shared.** If `check()` needs a value that
  `setup()` generated, store it on what `setup` returns and read it from `env`.
  Don't call `ctx.rng` again in `check`: it won't produce the same numbers.
- **Flags differ per learner.** Always put `ctx.flag` into the target. Never
  hard-code a flag.
- **`id` is permanent.** Progress and review cards are stored under it.
- Unlocking is in order within a track, so put a new challenge where its
  difficulty fits.

## Adding a track

1. Create `js/challenges/<name>.js` that default-exports an array of challenges.
2. In `js/challenges/index.js`, import it and add an entry to `TRACKS`:
   `{ id, title, icon, blurb, list }`.

## Testing

The lessons have no automated suite (practice problems do, see below), so play each new challenge through:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/projects/breach/`, then for each new challenge:

1. Solve it as a learner would, using only what the lesson teaches.
2. Check that each hint helps without giving the next step away.
3. Reset progress (which changes your flags) and solve it again, to confirm
   nothing depends on one particular seed.
4. Keep the browser console open. The strict security policy reports anything
   it blocks there.

## Review cards

When a challenge is solved, `remember()` at the bottom of `js/main.js` sends a
flashcard to the site's Review page: the title as the question and the start
of the `debrief` as the answer. So write the first paragraph of each debrief
as a summary that stands on its own.

## Diagrams in lessons

A fenced block with the language `diagram` and a JSON body draws a figure. The renderer is `js/diagram.js` and its styles are `css/diagram.css`; both files are identical in Quarry and Breach, so change them together. The full spec for each type is in the comment at the top of `js/diagram.js`.

| Type | Use it for |
|---|---|
| `join` | two tables, a line per matching pair of rows, and the computed result (`kind` inner, left or full) |
| `chain` | a column of boxes with one relationship per connection |
| `group` | rows collapsing into one computed row per group (GROUP BY) |
| `window` | the same rows with one computed column added (rank, running total) |
| `sequence` | who sends what to whom, top to bottom (transactions, caches, handshakes) |
| `tree` | an index: a root pointing at sorted leaves, with the path to one key |
| `points` | vectors as dots, with the query joined to its nearest neighbours |
| `stack` | memory laid out top to bottom, with the cells an overflow reaches marked |
| `bytes` | strips of labelled bytes or fields (packet layers, byte order, tokens) |
| `tables` | small before and after tables with an arrow between them |

Rules:
- Every diagram needs a `caption` that tells the reader what to notice.
- Results of `join`, `group` and `window` are computed from the rows, so they can't disagree with them.
- Keep tables to 2 or 3 columns and about 5 rows, and sequence text to 70 characters (about 25 for a message between neighbours of three actors).
- Don't put a double quote inside a string value: the lesson is a JS template literal, so `\"` arrives as a bare quote and breaks the JSON. Use single quotes.

A spec that fails to parse is shown as plain text. `node test/diagrams.mjs` checks every diagram in the lessons. To look at one, open its lesson; a diagram should be checked as a screenshot at lesson-pane width (about 560px).

In Breach a diagram shows how something works or what a defender sees in the evidence. It never lays out working attack steps.

## Practice problems

`js/practice/` holds extra problems that open once a lesson is solved (`#/practice`, `#/p/<id>`). Each is a challenge with a new target and no walkthrough:

```js
{ id: "x-crypto-b64-cookie",   // must start with x-
  after: "crypto-base64",      // the lesson that unlocks it; track, certs and level come from it
  title, objective, workspace: { type: "files" },
  setup(ctx) { … },            // same as a lesson; may be async
  check(input, ctx, env) { … },// optional, with answerLabel / answerPlaceholder
  hints: ["…"],                // nudges; a pointer back to the lesson is added in front
  explain: `…`,                // shown once solved: the method, then a "Defender's point"
  solve(env, ctx) { … } }      // reference solver that reads only the target
```

- Add the problem to the file for its track (`crypto.js`, `wire.js`, `parse.js`, `db.js`, `memory.js`, `asm.js`); a new file must be imported in `practice/index.js` and preloaded in `index.html`.
- The ground rules are unchanged: read, identify, prevent. No working exploit, nothing injectable, flags from `ctx.flag`.
- Ids starting `x-` are kept out of the "N / M flags" score and out of Review; `store.practiceCount()` counts them.
- Decoy flags in a target should use the problem's own slug (`BREACH{practice_<id with underscores>_<hex>}`) so they look real.
- A check that accepts a letter must compare the whole answer, not strip to the allowed letters ("definitely wrong" contains a d).

Test with `node test/practice.mjs`: every problem is set up on four seeds, its `solve` must produce an answer the check accepts, junk must be rejected, and the answer must vary by seed. `test/e2e.js` (instructions at its top) solves them all through the real page in headless Chrome and exercises the Practice page.
