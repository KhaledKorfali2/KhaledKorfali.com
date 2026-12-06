# Where it died

A Python crash prints a traceback. A C crash prints this:

```text
Segmentation fault (core dumped)
```

That is all. No file, no line, no function. A **segmentation fault** means the program touched memory it was not allowed to touch, and the operating system killed it.

To get the equivalent of a traceback, run the program inside **gdb**. When it crashes, gdb catches it and holds the program at the exact instruction, with everything still in place.

### The four commands

| Command | Short | Does |
|---------|-------|------|
| `run` | `r` | Start the program |
| `backtrace` | `bt` | Show the call stack: the C traceback |
| `print x` | `p x` | Show a value |
| `up` / `down` | | Move to the caller's frame, or back |

A backtrace reads the opposite way from a Python traceback: frame `#0` at the **top** is where it died, and `main` is at the bottom.

### Pointers and NULL

The usual cause of a segfault is following a pointer that doesn't point at anything. `NULL` is address 0, and gdb prints it as `0x0`. Reading `p->field` when `p` is `0x0` is an instant crash.

Remember to compile with `-g`. Without it gdb can tell you the function name at best, and no line numbers or variables.

### Your task

`rates.c` prices 500 shipments and crashes. Run it under gdb, find the line and the pointer, and work out which input triggers it. The comment above the crashing function says what should happen for that input.

## Terminal

```bash
gcc -g -O0 -Wall -Wextra -o rates rates.c
./rates
gdb ./rates
```

```text
(gdb) run
```

gdb reports `Program received signal SIGSEGV` and shows the function and line. Now investigate:

```text
(gdb) bt
(gdb) print e
(gdb) print region
(gdb) up
(gdb) print i
(gdb) print region
```

`print e` shows the pointer that was followed. `print region` shows the text it was looking up. `up` moves into `main`. Type `quit` to leave (answer `y`).

`list` shows the source around the current line if you want to read it without leaving gdb.

## VS Code

Open `rates.c` and press `F5`. The program stops on the crashing line with a "Segmentation fault" box.

- **Variables** shows `e` as `0x0` and `region` with its text.
- **Call Stack** shows `rate_for` above `main`. Click `main` to see `i`.
- Hover over any variable in the editor for its value.

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
:packadd termdebug
:Termdebug %:r
```

Then `:Run`. When it crashes the source window jumps to the line. Put the cursor on `e` and press `K` (or `:Evaluate`) to see its value. In the gdb window, type `bt`, `up` and `print region` as in the Terminal tab.

## Hints

- `e` is `0x0`: a NULL pointer.
- `find` returns NULL when the name is not in the table. Which region is not in the table?
- The comment says an unknown region is charged the default rate of 1.

## Solution

gdb stops at:

```c
return e->rate;
```

with `e = 0x0` and `region = "central"`. The table has no entry for "central", so `find` returns NULL and `rate_for` follows it. Handle the missing case as the comment describes:

```c
return e ? e->rate : 1;
```

**Take away:** when a C program dies, run it in gdb, type `bt`, and print the pointers on the crashing line.
