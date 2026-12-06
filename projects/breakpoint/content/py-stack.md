# Down the stack

Programs are functions calling functions. When you step, you choose whether to follow a call or not.

| Action | pdb | What it does |
|--------|-----|--------------|
| **Step over** | `n` | Runs the whole line, including any function it calls, and stops on the next line |
| **Step into** | `s` | Goes inside the function called on this line and stops at its first line |
| **Step out** | `r` | Runs until the current function returns, then stops in the caller |

Step over the calls you trust. Step into the one you suspect.

### The call stack

The **call stack** is the list of functions currently in progress: `main` called `summarize`, which called `tag_readings`. Each entry is a **frame**, with its own local variables. While paused you can move between frames and look at each one's variables. This is how you answer "who called this, and with what?"

| Action | pdb |
|--------|-----|
| Show the stack | `w` |
| Move to the caller's frame | `u` |
| Move back down | `d` |
| Show the arguments of this function | `a` |

### Look at the arguments on the way in

A cheap, powerful habit: when you step into a function, look at its arguments **before it does anything**. If an argument already looks wrong, the bug is in the caller. If the arguments are right and the return value is wrong, the bug is inside.

### Your task

`readings.py` scores six batches of sensor readings. Each batch should be scored **on its own**. The total is wrong. Step into `tag_readings` for several batches and look at what it starts with each time.

## Terminal

```bash
python3 -m pdb readings.py
```

```text
(Pdb) b summarize
(Pdb) c
```

You are stopped in `summarize` for the first batch, on the line that calls `tag_readings`. Step **into** the call:

```text
(Pdb) s
(Pdb) a
```

`a` prints the arguments: `readings` and `flagged`. Note what `flagged` is. Type `r` to run to the end of the function and see what it returns, then `c` to reach the next batch and do the same again:

```text
(Pdb) r
(Pdb) c
(Pdb) s
(Pdb) a
```

Is `flagged` what you expected the second time? Type `w` to see the stack, and `u` to look at the caller's frame.

## VS Code

1. Set a breakpoint on the `high = tag_readings(batch)` line in `summarize`.
2. `F5`. When it stops, press `F11` to step **into** `tag_readings`.
3. Look at `flagged` in the **Variables** panel before the loop runs.
4. Press `Shift+F11` to step out. Back in `summarize`, `high` now holds the result.
5. Press `F5` to run to the breakpoint again for the next batch, and `F11` into the function again.

Look at `flagged` on entry this time. The **Call Stack** panel shows `tag_readings`, `summarize`, `main`; click `summarize` to see which `batch` it is working on.

## Neovim

With nvim-dap:

1. `F9` on the `high = tag_readings(batch)` line.
2. `F5`, **Launch file**.
3. `F11` steps into `tag_readings`. Check `flagged` in the **Scopes** pane.
4. `F12` steps out. `F5` continues to the next batch. `F11` again.

The **Stacks** pane lists the frames; press Enter on one to jump to it.

## Hints

- On the first batch `flagged` starts as `[]`. What does it start as on the second batch?
- Nobody passes a second argument, so `flagged` comes from the default in the `def` line.
- A default value is created **once**, when the function is defined, and shared by every call that uses it.

## Solution

On the second call `flagged` already holds the first batch's readings. The default list is created once and reused:

```python
def tag_readings(readings, flagged=[]):
```

Every call without a second argument appends to that same list, so each batch's "high readings" include all the earlier ones. The standard fix:

```python
def tag_readings(readings, flagged=None):
    if flagged is None:
        flagged = []
```

**Take away:** step into the suspect function and check its arguments on entry. A value that is wrong before the function has done anything points at the caller, or, as here, at the `def` line itself.
