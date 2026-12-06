# Watch it change

Some bugs are about **when** a value changes. You know what a variable should look like at the end, it looks different, and the question is which line did it.

A **watch** is an expression the debugger re-evaluates and shows you after every step. Instead of typing `p grid` again and again, you put `grid` on watch and keep your eyes on it while you step.

| Tool | How to watch |
|------|--------------|
| pdb | `display expr` shows it whenever it changes. `undisplay` stops. |
| VS Code | Add an expression in the **Watch** panel |
| nvim-dap | Add an expression in the **Watches** pane |

### Watch more than variables

A watch can be any expression. Useful ones:

- `len(items)` to see a list grow
- `total == sum(parts)` to see the moment an invariant breaks
- `a is b` to see whether two names point at the **same object**

That last one matters in Python. Two names can refer to one list. Change it through one name and the other "changes" too, because there was only ever one list.

### Your task

`grid.py` paints 20 points onto a 6 by 4 grid, then scores it. The score is wrong. Step through `paint` with the grid on watch. Each point should change **one cell**.

## Terminal

```bash
python3 -m pdb grid.py
```

```text
(Pdb) b paint
(Pdb) c
(Pdb) display str(grid)
(Pdb) n
(Pdb) n
```

After the second `n` the first point has been painted, and pdb prints the new value and the old one. How many cells changed?

Why `str(grid)` and not `grid`? pdb decides whether to print by comparing the new value with the one it remembered. A list changed in place is still the same object, so `display grid` stays silent. Displaying its text form gets round that.

Then ask Python directly:

```text
(Pdb) p grid[0] is grid[1]
(Pdb) p [id(row) for row in grid]
```

`id` is an object's identity. Four different rows should have four different ids.

## VS Code

1. Breakpoint on the `grid[y][x] += value` line in `paint`.
2. `F5`. In the **Watch** panel add `grid`, and expand it so all four rows show.
3. Press `F10` once to paint the first point. Changed values are highlighted.

How many rows changed? Add another watch: `grid[0] is grid[1]`.

You can also type in the **Debug Console** while paused: `[id(row) for row in grid]`.

## Neovim

With nvim-dap:

1. `F9` on the `grid[y][x] += value` line, `F5`, **Launch file**.
2. Go to the **Watches** pane, press `i`, type `grid`, Enter. Expand it with Enter.
3. `F10` to paint one point and watch the rows.
4. Add a second watch: `grid[0] is grid[1]`.

`<leader>dr` opens the console for one-off expressions.

## Hints

- After one point is painted, the same column changes in **every** row.
- `grid[0] is grid[1]` is `True`. The four rows are one list, seen four times.
- Look at how `make_grid` builds the rows.

## Solution

`paint` is fine. `make_grid` is not:

```python
return [[0] * width] * height
```

`[0] * width` makes one row. `[row] * height` makes a list holding **the same row** four times. Painting one cell paints that column in all of them. Build a new row each time:

```python
return [[0] * width for _ in range(height)]
```

**Take away:** put the suspicious value on watch and step. When "one change" shows up in several places, test identity with `is`.
