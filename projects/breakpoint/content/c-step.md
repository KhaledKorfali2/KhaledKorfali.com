# One line at a time

gdb steps through C the way pdb steps through Python. The commands are nearly the same words.

| Command | Short | Does |
|---------|-------|------|
| `break weighted_sum` | `b` | Stop when the function is entered |
| `break 18` | | Stop at a line |
| `run` | `r` | Start |
| `next` | `n` | Run one line, stepping over calls |
| `step` | `s` | Run one line, going into calls |
| `finish` | | Run until the current function returns, and show what it returned |
| `continue` | `c` | Run to the next breakpoint |
| `print expr` | `p` | Evaluate an expression |
| `display expr` | | Print it after every step |
| `info locals` | | Print every local variable |
| `list` | `l` | Show source around the current line |

Enter repeats the last command.

### Printing arrays

In C a function often receives a pointer and a length, not an array. Printing the pointer shows only an address. To see what it points at, use `@`:

```text
(gdb) print v[0]@10
(gdb) print *v@n
```

"Starting at `v[0]`, show 10 items." This works with any pointer.

`print/x` shows hex, `print/d` decimal, `print/c` characters.

### A text interface with source

`gdb -tui ./prog`, or pressing `Ctrl-x a` inside gdb, splits the terminal and shows the source with the current line highlighted. `Ctrl-l` redraws it if the display gets scrambled.

### Your task

`weights.c` computes a weighted sum of ten values and gets it wrong. Break in `weighted_sum`, look at the whole array, and step through the loop watching which elements are added.

## Terminal

```bash
gcc -g -O0 -Wall -Wextra -o weights weights.c
gdb ./weights
```

```text
(gdb) break weighted_sum
(gdb) run
(gdb) print v[0]@10
(gdb) display sum
(gdb) next
(gdb) next
(gdb) display i
(gdb) next
```

`i` only exists inside the loop, so gdb can't display it until you have stepped into it. Keep pressing Enter. `i` and `sum` are printed after every line. Which element is the first to be added? Compare with the first value in the array you printed.

`info locals` shows everything at once. `finish` runs to the end of the function and prints the value returned.

## VS Code

1. Breakpoint on the `uint32_t sum = 0;` line in `weighted_sum`. `F5`.
2. **Variables** shows `v` as a pointer. To see the array, add `*v@10` in the **Watch** panel (with gdb you can also write `(uint32_t[10])*v`).
3. Add `i` and `sum` to Watch.
4. `F10` through the loop.

In the **Debug Console**, `-exec info locals` passes a command straight to gdb.

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
:Termdebug %:r
```

1. Cursor on the `uint32_t sum = 0;` line, then `:Break`.
2. `:Run`.
3. `:Over` to step (or `F10` if you added the mappings).
4. `K` on `i` or `sum` shows its value. In the gdb window type `print v[0]@10` and `display sum`.

## Hints

- The comment says every value counts and the first has weight 1.
- On the first pass through the loop, `i` is not 0.
- Element 0 is never added.

## Solution

`display i` shows the loop starting at 1:

```c
for (int i = 1; i < n; i++) {
```

so `v[0]` is skipped. The weights are right (`i + 1`); only the starting index is wrong:

```c
for (int i = 0; i < n; i++) {
```

**Take away:** `break`, `run`, `display` the variables that matter, and step. Use `v[0]@n` to see an array behind a pointer.
