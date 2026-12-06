# Who changed it?

Here is a situation that plain stepping handles badly. A variable has the wrong value at the end. You search the source for every line that assigns to it and find one, and that one is correct. Something else is changing it.

In C that is possible, because a write through a bad pointer or a bad array index lands on whatever happens to be next in memory.

A **watchpoint** is a breakpoint on **data** instead of on a line. You tell the debugger "stop when this variable's value changes", and it stops on whichever line does it, anywhere in the program.

| Command | Stops when |
|---------|------------|
| `watch x` | `x` is written with a new value |
| `watch -l p->field` | The memory location `p->field` refers to **right now** changes, even after `p` goes out of scope |
| `rwatch x` | `x` is read |
| `info watchpoints` | (lists them) |

gdb uses the processor's debug registers for this, so the program still runs at full speed.

When it triggers, gdb prints the old value, the new value, and the line **after** the one that made the change. `bt` shows who was responsible.

### Your task

`sensor.c` keeps the last eight samples and multiplies their sum by a calibration value. The result is wrong. `calibration` is assigned once, in `main`. Put a watchpoint on it and find out what else writes to it.

## Terminal

```bash
gcc -g -O0 -Wall -Wextra -o sensor sensor.c
gdb ./sensor
```

Stop in `main`, step past the line that sets `calibration`, and watch it. Use `list` and `next` to get just past the assignment:

```text
(gdb) break main
(gdb) run
(gdb) next
(gdb) next
(gdb) next
(gdb) next
(gdb) print s.calibration
(gdb) watch s.calibration
(gdb) continue
```

If `print s.calibration` still shows 0, `next` once more before setting the watch. After `continue`, gdb stops and reports:

```text
Hardware watchpoint 2: s.calibration
Old value = ...
New value = ...
```

Now ask where you are and why:

```text
(gdb) bt
(gdb) info args
(gdb) print reading_no % 9
```

`info args` prints the arguments of the current function. Which element of `samples` was that write aimed at, and how many elements does `samples` have?

## VS Code

1. Breakpoint on the `for` line in `main`, just after `calibration` is set. `F5`.
2. In **Variables**, expand `s`, right-click `calibration` and choose **Break on Value Change**. This is a data breakpoint; it appears in the **Breakpoints** panel.
3. `F5` to continue. The program stops just after the line that changed it.
4. Look at `reading_no` and `value` in **Variables**, and at the **Call Stack**.

If the menu item is missing, use the **Debug Console**: `-exec watch s.calibration`.

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
:Termdebug %:r
```

Put the cursor on the `for` line in `main`, `:Break`, `:Run`. Then in the gdb window:

```text
(gdb) watch s.calibration
(gdb) continue
(gdb) bt
(gdb) info args
```

The source window follows along and shows the line.

## Hints

- The write that changes `calibration` happens inside `record`.
- `samples` has 8 elements, with indexes 0 to 7. What index does `reading_no % (KEEP + 1)` produce when `reading_no` is 8?
- In the struct, `calibration` sits directly after `samples`. Index 8 of `samples` **is** `calibration`.

## Solution

The watchpoint triggers in `record` with `reading_no = 8`:

```c
s->samples[reading_no % (KEEP + 1)] = value;
```

`% 9` yields indexes 0 to 8, but the array has only 0 to 7. Index 8 is one past the end, and the next thing in the struct is `calibration`, so the sample overwrites it. A ring of `KEEP` slots needs `% KEEP`:

```c
s->samples[reading_no % KEEP] = value;
```

Another tool finds this too: compile with `-fsanitize=undefined` and the program reports `index 8 out of bounds for type 'int32_t [8]'` when it runs.

**Take away:** when a value changes and you can't see who changed it, stop asking where and ask the debugger to watch the data.
