# Adding challenges to Quarry

Quarry is organised as **courses** (MySQL, PostgreSQL, SQLite, pandas,
Application Code, Data Warehousing, NoSQL, Key-Value & Caching, vector search),
each made of **tracks**, each a list of **challenges**. Every
challenge runs on a real engine in the browser and ends with a flag.

## Where things are

| Path | What it holds |
|------|---------------|
| `js/challenges/<track>.js` | One file per track, exporting an array of challenges |
| `js/challenges/index.js` | `TRACKS`, `COURSE_TRACKS` and `COURSES` |
| `js/data/shop.js` | Builds each learner's sample database from their seed |
| `js/engine/e-<engine>.js` | One adapter per engine: mysql, sqlite, postgres, mongo, pandas, redis |
| `js/reference.js` | The Reference page, including the honest list of engine differences |
| `test/` | The test suites described below |

## A challenge

```js
{
  id: "q-my-challenge",            // unique, never changes once published
  title: "A Short Title",
  level: 1, time: 5,               // level 1 (easiest) to 5; time in minutes
  slug: "words_for_the_flag",
  tags: ["select", "where"],
  mode: "match",                   // "match", "verify" or "find"
  objective: "One sentence: what the query should return.",
  lesson: `Teaching text.`,
  hints: ["A nudge.", "A stronger nudge.", "Nearly the answer."],   // exactly three
  starter: "SELECT 1;",            // what the editor opens with
  setup: [],                       // extra SQL, or a function (ctx) => [sql, …]
  solution: "SELECT …;",           // a reference answer
  debrief: `What they learned and where it matters.`,
}
```

The three modes decide how an answer is checked:

| Mode | The learner passes when | Extra fields |
|------|-------------------------|--------------|
| `find` | they find the flag planted in the data | `setup` must embed `ctx.flag` |
| `match` | their result set equals the `solution`'s | `ordered: true` if row order matters; `mustUse` is a pattern the query plan must match |
| `verify` | a list of `checks` all pass | `checks`: statements with expected results, things that must be rejected, plan requirements |

Copy an existing challenge of the same mode from the same course. `verify`
checks have several forms and the existing ones show each.

Each engine has its own check vocabulary:

| Engine | Check forms |
|--------|-------------|
| mysql, sqlite, postgres | `{ sql, is }` or `{ sql, expect }`, `{ rejects }`, `{ plan, uses }`, `{ stat, min, max }`, optional `pre` |
| pandas (also the Application Code course) | `{ py }`: a Python expression; `sol` is the namespace where the reference solution ran |
| mongo | `{ js, is }` or `{ js, expect }`, `{ js, min }`, `{ rejects }` / `{ accepts }` (tried, then undone) |
| redis | `{ cmd, is }` or `{ cmd, expect }`, `{ cmd, min, max }`, `{ same: [cmdA, cmdB], orNil }` |

Checks must never change the learner's data. In the Application Code course
they call the learner's function on a copy made by `_copy()`.

## Things that will catch you out

- **Inline code is `~like this~` and code blocks use `~~~`**, not backticks,
  because lessons sit inside JavaScript template literals.
- **Don't put `|` inside a table cell** in a lesson.
- **In the pandas course `~` is the inline-code marker**, so Python's `~`
  operator can only appear inside a fenced block.
- **The starter must not already be a correct answer.** The tests check this.
- **The MySQL course runs on SQLite with a MySQL layer** (`js/engine/mysql.js`).
  If a challenge depends on behaviour that differs from real MySQL, say so in
  the lesson and add it to the table in `js/reference.js`.
- **SQLite has foreign keys off by default**, and one lesson relies on that.
- **Every starter is optional to the learner.** The top bar has a "Blank editor"
  switch that opens lessons with an empty editor, so the lesson text and hints
  must be enough to solve the challenge without reading the starter. A buggy
  function the learner is asked to fix should also be described in the lesson.
- **Python namespaces share one interpreter.** A pandas or Application Code
  challenge that writes files should set `_cwd` to a fresh temp folder in its
  `setup`, so the reference solution's files don't satisfy the learner's checks.
- **PGlite can crash** on a join against an HNSW index scan inside `INSERT` or
  `EXPLAIN`. Keep such queries out of solutions and check SQL.
- **`id` is permanent.** Progress and review cards are stored under it.

## Adding a track or a course

- A track for the MySQL course: create the file, import it in `index.js`, add
  it to `TRACKS`.
- A track for another course: add it to `COURSE_TRACKS`, then list it in that
  course's `tracks` in `COURSES`. The course's `engine` decides which adapter
  runs it.

## Testing

The suites run on Node.js. Run them from `projects/quarry/`.

```bash
node test/run.mjs
```

Runs every MySQL-course challenge on the real engine. For each one it checks
that the starter runs without error and isn't already correct, that the
reference `solution` passes, and that `verify` checks fail before the solution
and pass after it. Pass seeds as arguments to try several learners:
`node test/run.mjs a1b2c3d4 deadbeef`.

```bash
node test/courses.mjs
```

Does the same for the other five courses on their real engines (this one
loads PostgreSQL and Python, so it takes longer). It also checks for duplicate
ids and missing fields. Name engines to limit it: `node test/courses.mjs postgres`.

```bash
node test/dump.mjs a1b2c3d4 > dump.json
```

```bash
python3 test/validate.py dump.json
```

Cross-checks the MySQL course against Python's own SQLite, as a second opinion.

`test/e2e.js` plays every challenge through the real page in headless Chrome.
The instructions are at the top of that file.

Always run at least two seeds after adding a challenge. A challenge that
passes for one learner's data and fails for another's is the most common bug.

## Review cards

When a challenge is solved, `remember()` at the bottom of `js/main.js` sends a
flashcard to the site's Review page: the title as the question and the start
of the `debrief` as the answer. Write the first paragraph of each debrief as a
summary that stands on its own.

## Diagrams in lessons

A fenced block with the language `diagram` and a JSON body draws a figure. The renderer is `js/diagram.js` and its styles are `css/diagram.css`; both files are identical in Quarry and Breach, so change them together. The full spec for each type is in the comment at the top of `js/diagram.js`.

| Type | Use it for |
|---|---|
| `join` | two tables, a line per matching pair of rows, and the computed result (`kind` inner, left or full) |
| `chain` | a column of boxes with one relationship per connection |
| `group` | rows collapsing into one computed row per group (GROUP BY, groupby) |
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

## Practice problems

Homework lives in `js/practice/` (`mysql.js` and `mysql2.js` for the MySQL course, `others.js`, `others2.js` and `others3.js` for the rest; `index.js` fills in the rest of each problem). A problem opens when the lesson named in `after` is solved, has no starter, and earns its own flag. Practice flags are counted on the Practice page, not in the "N / M flags" score.

```js
{ id: "x-join-labels",          // must start with x- and be unique
  after: "j-inner",             // the lesson that opens it; engine and track come from here
  title, objective, solution,
  mode: "verify", checks: [],   // optional; the default is "match"
  ordered, mustUse, setup,      // as in a lesson
  like: "g-arrays",             // optional: borrow that lesson's setup tables (and db)
  context: "…",                 // optional extra paragraph, e.g. to announce a table
  hints: ["…"] }                // optional nudges; a pointer to the lesson and the solution are added around them
```

Rules: use only what the course has taught up to `after`; ask a new question rather than the lesson's again; keep the answer the same for every learner's seed where a check hard-codes a value (category names, statuses, product names and job titles are fixed; people, cities and countries are not).

Test with `node test/courses.mjs practice` (or `practice-<engine>`): every solution runs on three seeds, must return rows, and a verify problem must not pass before its solution. `test/e2e.js` plays them all in the browser after the lessons.
