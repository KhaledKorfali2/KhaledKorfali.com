# Past the end

The worst C bugs are writes outside the memory you own. The write itself usually does nothing visible. The damage shows up later, somewhere else: a crash inside `free`, a different variable with a strange value, a message such as:

```text
malloc(): corrupted top size
Aborted (core dumped)
```

That message comes from the memory allocator noticing its own bookkeeping has been trampled. It tells you the heap is damaged. It does not tell you who damaged it, and a backtrace from the abort points at an innocent call to `malloc` or `printf`.

### AddressSanitizer

**AddressSanitizer** (ASan) is built into gcc and clang. Compile with one extra flag and the program checks every memory access as it runs. The moment it touches memory it doesn't own, it stops and prints a report.

```bash
gcc -g -O0 -fsanitize=address -o series series.c
./series
```

It catches writes and reads past the end of heap, stack and global arrays, use after `free`, and double `free`. The program runs about twice as slowly, which is fine for testing.

### Reading the report

| Part | Meaning |
|------|---------|
| `ERROR: AddressSanitizer: heap-buffer-overflow` | The kind of error |
| `WRITE of size 4` | What the program was doing |
| The first stack trace | **Where the bad access happened** |
| `located 0 bytes to the right of 256-byte region` | How far outside, and how big the block really is |
| `allocated by thread T0 here:` and the second trace | **Where that block was allocated** |

Read the top frame of the first trace and the top frame (below `malloc`) of the second. Those two lines are usually the whole story.

### Related tools

| Tool | Finds |
|------|-------|
| `-fsanitize=undefined` | Integer overflow, bad shifts, out-of-range array indexes |
| `valgrind ./prog` | Similar memory errors, with no recompiling, but much slower |

Sanitizers are for debugging builds. Remove the flag for the build you ship.

### Your task

`series.c` loads two series of numbers and aborts. Build it with AddressSanitizer, read the report, and fix the line where the block is allocated.

## Terminal

See the unhelpful failure first:

```bash
gcc -g -O0 -Wall -Wextra -o series series.c
./series
```

Now with the sanitizer:

```bash
gcc -g -O0 -Wall -Wextra -fsanitize=address -o series series.c
./series 2>&1 | head -20
```

From the report, answer:

1. Which line performed the bad write?
2. How many bytes is the block it wrote past?
3. Which line allocated that block?
4. How many bytes does the program need for `n` values of type `uint32_t`?

After fixing, rebuild **without** `-fsanitize=address` and run it for the flag. (It prints the flag with the sanitizer on as well.)

## VS Code

Add the flag to the build task. In `.vscode/tasks.json`, put `"-fsanitize=address",` in the `args` list after `"-Wextra"`.

Press `F5`. The report appears in the terminal panel, and the debugger stops when ASan aborts. Ctrl-click a `series.c:LINE` reference in the report to jump to it.

Take the flag back out of `tasks.json` afterwards, or keep a second task for sanitizer builds.

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -fsanitize=address -o %:r %
:split | terminal ./%:r
```

Read the report in the terminal window. Put the cursor on a `series.c:20` reference and press `gF` to jump to that file and line.

## Hints

- The block is 256 bytes. The loop writes 256 values of 4 bytes each.
- `malloc` takes a size in **bytes**, not a number of elements.
- Multiply by the size of one element.

## Solution

The report says a 4-byte write in `load_series` landed just past a 256-byte block, allocated on this line:

```c
uint32_t *v = malloc(n);
```

That asks for `n` bytes. The loop then stores `n` four-byte values, writing 768 bytes past the end. Ask for enough:

```c
uint32_t *v = malloc((size_t)n * sizeof *v);
```

`sizeof *v` is the size of whatever `v` points at, so the line stays right even if the type changes.

**Take away:** for any crash or corruption in C that doesn't make sense, rebuild with `-fsanitize=address` before doing anything else.
