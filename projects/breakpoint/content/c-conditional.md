# Stop on this one

`rle.c` processes 20,000 records and helpfully tells you which one went wrong. You want to be standing inside the program when it handles **that** record, not the 16,000 before it.

gdb's conditional breakpoints do that:

```text
(gdb) break check_record if rec == 16404
```

| Command | Does |
|---------|------|
| `break WHERE if COND` | Stop there only when the condition is true |
| `condition 2 x > 5` | Add or change the condition on breakpoint 2 |
| `ignore 2 100` | Skip the next 100 hits of breakpoint 2 |
| `tbreak WHERE` | A one-shot breakpoint: deleted after its first hit |
| `until` | Run until a line past the current one, useful for getting out of a loop |
| `info breakpoints` | List them, with hit counts |

The condition is any C expression using variables visible at that line.

### Once you are there

Check the function's inputs and outputs before reading its insides. If what goes in is right and what comes out is wrong, the bug is inside. Here the program encodes, then decodes, then compares. Find out which of the two halves loses the data.

`print/d` forces decimal, which you need for bytes: gdb likes to show `uint8_t` values as characters.

### Your task

`rle.c` run-length encodes each record as (count, value) pairs and decodes it again. One record does not survive. Run it to learn the record number, stop on exactly that record, and compare the lengths before and after.

## Terminal

```bash
gcc -g -O0 -Wall -Wextra -o rle rle.c
./rle
```

Note the record number it prints. Use it below in place of `N`:

```bash
gdb ./rle
```

```text
(gdb) break check_record if rec == N
(gdb) run
(gdb) next
(gdb) next
(gdb) next
(gdb) next
(gdb) next
(gdb) info locals
```

Step until `len`, `packed_len` and `back` have all been assigned (watch the line shown after each `next`). Then:

```text
(gdb) print len
(gdb) print back
(gdb) print len - back
(gdb) print/d packed[0]@packed_len
```

`packed` holds pairs: count, value, count, value. The ordinary data uses only the values 0, 1 and 2. Find the pair whose value is 7 and look at its count. How long is that run in `original`? What is the largest number one byte can hold?

```text
(gdb) print/d (uint8_t)300
```

## VS Code

1. Run the program once in the terminal to get the record number.
2. Right-click the margin beside the first line inside `check_record`, **Add Conditional Breakpoint**, **Expression**: `rec == N`.
3. `F5`, then `F10` until `back` is assigned.
4. Compare `len` and `back` in **Variables**.
5. In the **Debug Console**, type `-exec print/d packed[0]@packed_len` and look for the pair whose value is 7.

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
:!./%:r
:Termdebug %:r
```

In the gdb window:

```text
(gdb) break check_record if rec == N
(gdb) run
```

`:Over` until `back` is assigned, `K` on `len` and on `back`, then `print/d packed[0]@packed_len` in the gdb window.

## Hints

- `len` is 400 and `back` is 144. Exactly 256 bytes went missing.
- The comment on `rle_encode` says each count is one byte. One byte holds 0 to 255.
- A run of 300 is stored as `(uint8_t)300`, which is 44. Stop a run when it reaches 255 and start a new pair.

## Solution

The long record has a run of 300 identical bytes. `rle_encode` counts it correctly in `run`, then stores it in one byte:

```c
out[o++] = (uint8_t)run;
```

300 does not fit, so it becomes 44, and the decoder writes 44 bytes where 300 belong. Cap each run at 255, so a longer run becomes several pairs:

```c
while (run < 255 && i + run < n && in[i + run] == in[i]) {
```

**Take away:** when you know which case fails, don't step to it. Put the case in the breakpoint's condition.
