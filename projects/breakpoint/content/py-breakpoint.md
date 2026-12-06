# Stop and look

A crash at least tells you where it happened. The harder kind of bug runs to the end and gives the **wrong answer**. There is no traceback to read.

The slow way to investigate is to add `print` calls, run, read, add more, run again. A **debugger** does the same job without editing the program: it stops the program wherever you like and lets you look at everything.

### Three ideas

| Idea | Meaning |
|------|---------|
| **Breakpoint** | A line where the program will pause. It stops **before** running that line. |
| **Step** | Run one line, then pause again. |
| **Inspect** | Look at any variable, or evaluate any expression, while paused. |

That is most of debugging: stop, look, step, look again, and compare what you see with what you expected.

### Make a prediction first

Before each step, decide what you expect to happen. The bug is at the first place where the program does something different. Stepping without a prediction is just watching.

### Your task

`checksum.py` folds 12 values into a checksum. It runs, but the result is wrong. Use a debugger to watch the loop in `checksum` and find what it does differently from its docstring.

## Terminal

Start the program under pdb:

```bash
python3 -m pdb checksum.py
```

It stops on the first line of the file. Set a breakpoint on the function and continue to it:

```text
(Pdb) b checksum
(Pdb) c
```

Now look around and step:

| Command | Does |
|---------|------|
| `ll` | Lists the whole current function, with an arrow on the next line |
| `n` | Runs the next line |
| `p i` | Prints `i` |
| `p len(values)` | Prints any expression |
| `display i` | Shows `i` automatically whenever it changes |
| Enter | Repeats the last command |

Try this: `display i`, then `n` and keep pressing Enter. (pdb complains that `i` does not exist yet; it starts showing it as soon as the loop begins.) Watch `i` count up. What is the last value it reaches? What is the last index of `values`?

Quit with `q`.

## VS Code

1. Click in the margin beside the `acc = 7` line inside `checksum`. A red dot appears.
2. Press `F5` and choose **Python File**. The program stops there.
3. Look at the **Variables** panel: `values` can be expanded to show all 12 items.
4. Press `F10` to run one line at a time. Watch `i` and `acc` change in the Variables panel.
5. In the **Watch** panel, click `+` and add `len(values)`. Add `i` as well so both sit together.

Keep pressing `F10` until the loop ends. What was `i` on the last pass?

## Neovim

With nvim-dap:

1. Put the cursor on the `acc = 7` line in `checksum` and press `F9`.
2. Press `F5` and pick **Launch file**.
3. `F10` steps a line at a time. The **Scopes** pane shows `i`, `acc` and `values`.
4. Put the cursor on a variable and press `<leader>dh` to see its value in a float.
5. `<leader>dr` opens the console, where you can type `len(values)`.

Without plugins: `:split | terminal python3 -m pdb %` and follow the Terminal tab.

## Hints

- The docstring says **every** value is folded in. Count how many times the loop body runs.
- `values` has 12 items, at indexes 0 to 11. What is the largest `i` you see?
- Look closely at the `range(...)` call.

## Solution

Stepping shows `i` going from 0 to 10 and the loop ending. Index 11, the last value, is never used:

```python
for i in range(len(values) - 1):
```

`range(n)` already stops at `n - 1`, so the extra `- 1` drops the last item. Fix:

```python
for i in range(len(values)):
```

**Take away:** set a breakpoint, predict, step, compare. Off-by-one errors show up the moment you watch the loop counter against the size of the data.
