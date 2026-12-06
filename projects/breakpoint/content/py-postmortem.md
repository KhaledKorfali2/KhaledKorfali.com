# After the crash

A traceback tells you where a program died. It does not tell you what the variables held. For that, most people re-run with prints added. There is a faster way.

**Post-mortem debugging** opens the debugger at the moment of the crash, with every frame of the stack still intact. You can inspect the dead program: the values that caused the failure, and the values in each caller.

| Tool | How |
|------|-----|
| pdb | `python3 -m pdb -c continue prog.py` runs normally and drops into pdb if it crashes |
| VS Code | `F5`. It stops on uncaught exceptions by default. |
| nvim-dap | `F5`. It stops on uncaught exceptions by default. |
| Any Python | `python3 -i prog.py`, then `import pdb; pdb.pm()` after the crash |

### Walk up the stack

The frame that crashed often holds only the bad value. The frame that **called** it holds the context: which item, which index, which file. Use `u` (up) to move to the caller and look at its variables, then `d` (down) to come back.

### Your task

`groups.py` scores 1,000 groups of measurements and crashes partway through. Open the crash in a debugger. Find out what value caused it and **which group** it was in. Then read the docstring of the function that crashed and make the code do what it says.

## Terminal

Run it once to see the traceback:

```bash
python3 groups.py
```

Now run it with the debugger waiting:

```bash
python3 -m pdb -c continue groups.py
```

It crashes and you get a `(Pdb)` prompt **inside** `average`, at the failing line:

```text
(Pdb) p values
(Pdb) w
(Pdb) u
(Pdb) p index
(Pdb) p weight
(Pdb) p groups[index - 1], groups[index], groups[index + 1]
```

`u` moved you up into `score`, where `index` says which group this is. Nothing is wrong with the neighbours; this one group is simply different. Quit with `q` (twice if it restarts).

## VS Code

Press `F5`. The debugger stops on the line that raised, with the exception shown below it.

- **Variables** shows `values` in `average`.
- In **Call Stack**, click `score`. The Variables panel switches to that frame: `index`, `weight`, `groups`.
- In the **Debug Console**, type `groups[index]` and `len(groups)`.

## Neovim

With nvim-dap, `F5` and **Launch file**. It stops at the exception.

- **Scopes** shows `values`.
- In **Stacks**, move to the `score` frame and press Enter to see `index`.
- `<leader>dr` opens the console for `groups[index]`.

Without plugins: `:split | terminal python3 -m pdb -c continue %`.

## Hints

- `values` is an empty list, so `len(values)` is 0.
- The docstring of `average` says what an empty group should produce.
- Handle the empty case before dividing.

## Solution

At the crash, `values` is `[]`. One group out of the thousand has no measurements, and:

```python
return sum(values) // len(values)
```

divides by zero. The docstring says an empty group averages 0:

```python
if not values:
    return 0
return sum(values) // len(values)
```

**Take away:** don't re-run a crash with prints. Open it post-mortem, look at the values, and walk up the stack to find out which input it was.
