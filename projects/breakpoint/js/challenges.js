// The course: units, and the challenges in each.
// `id` is permanent (progress is stored under it). `slug` goes in the flag and
// must match SLUG in the program. `file` is the template in programs/.

export const UNITS = [
  {
    id: "setup", title: "Set up", blurb: "Get a debugger working in the terminal, VS Code and Neovim.",
    items: [
      { guide: "setup-terminal", title: "The terminal: Python, gcc and gdb", time: 10 },
      { guide: "setup-vscode", title: "VS Code", time: 10 },
      { guide: "setup-neovim", title: "Neovim", time: 15 },
      { id: "py-hello", slug: "first_run", file: "hello.py", lang: "python", title: "First run", skill: "Download, run, submit a flag", time: 3 },
    ],
  },
  {
    id: "python", title: "Python", blurb: "pdb, VS Code and Neovim on eight broken Python programs.",
    items: [
      { id: "py-traceback", slug: "read_the_traceback", file: "invoice.py", lang: "python", title: "Read the traceback", skill: "Tracebacks", time: 8 },
      { id: "py-breakpoint", slug: "stop_and_look", file: "checksum.py", lang: "python", title: "Stop and look", skill: "Breakpoints, stepping, printing", time: 12 },
      { id: "py-stack", slug: "down_the_stack", file: "readings.py", lang: "python", title: "Down the stack", skill: "Step into, step out, the call stack", time: 12 },
      { id: "py-alias", slug: "watch_it_change", file: "grid.py", lang: "python", title: "Watch it change", skill: "Watch expressions", time: 12 },
      { id: "py-conditional", slug: "the_one_in_fifty_thousand", file: "ledger.py", lang: "python", title: "The one in fifty thousand", skill: "Conditional breakpoints", time: 15 },
      { id: "py-postmortem", slug: "after_the_crash", file: "groups.py", lang: "python", title: "After the crash", skill: "Post-mortem debugging", time: 10 },
      { id: "py-swallow", slug: "the_silent_except", file: "orders.py", lang: "python", title: "The silent except", skill: "Breaking on exceptions", time: 12 },
      { id: "py-pipeline", slug: "halve_the_search", file: "pipeline.py", lang: "python", title: "Halve the search", skill: "Bisecting a pipeline", time: 15 },
    ],
  },
  {
    id: "c", title: "C", blurb: "Compiler warnings, gdb and sanitizers on eight broken C programs.",
    items: [
      { id: "c-warnings", slug: "ask_the_compiler", file: "accounts.c", lang: "c", title: "Ask the compiler first", skill: "Warnings", time: 8 },
      { id: "c-segfault", slug: "where_it_died", file: "rates.c", lang: "c", title: "Where it died", skill: "Running in gdb, backtraces", time: 12 },
      { id: "c-step", slug: "one_line_at_a_time", file: "weights.c", lang: "c", title: "One line at a time", skill: "Breakpoints and stepping in gdb", time: 12 },
      { id: "c-hang", slug: "it_never_ends", file: "gcd.c", lang: "c", title: "It never ends", skill: "Interrupting a hung program", time: 10 },
      { id: "c-watch", slug: "who_changed_it", file: "sensor.c", lang: "c", title: "Who changed it?", skill: "Watchpoints", time: 15 },
      { id: "c-conditional", slug: "stop_on_this_one", file: "rle.c", lang: "c", title: "Stop on this one", skill: "Conditional breakpoints in gdb", time: 15 },
      { id: "c-memory", slug: "look_at_the_bytes", file: "tags.c", lang: "c", title: "Look at the bytes", skill: "Examining memory", time: 15 },
      { id: "c-asan", slug: "past_the_end", file: "series.c", lang: "c", title: "Past the end", skill: "AddressSanitizer", time: 15 },
    ],
  },
];

export const CHALLENGES = UNITS.flatMap((u) => u.items.filter((i) => i.id).map((i) => ({ ...i, unit: u.id })));
export const byId = new Map(CHALLENGES.map((c) => [c.id, c]));
