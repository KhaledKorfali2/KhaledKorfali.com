# Halve the search

So far you have known roughly where to look. Often you don't. The output is wrong, and the program is five stages, or fifty functions, long.

Don't read it top to bottom hoping to spot the mistake. **Bisect** it.

### The method

1. Pick a point about halfway through.
2. Check whether the data is still **correct** at that point.
3. If it is, the bug is after that point. If it isn't, the bug is before.
4. Repeat on the half that contains the bug.

Each check halves what is left. Five stages take at most three checks. A thousand lines take about ten.

### You need something to check against

To say "the data is correct here" you need a rule that correct data obeys: an **invariant**. Docstrings and comments often state one. For this program:

| After stage | What should be true |
|-------------|---------------------|
| `stage_clean` | No token has spaces; none is empty |
| `stage_order` | Ids are in ascending order |
| `stage_parse` | Every item is an `int` |
| `stage_gaps` | No gap is negative |

While paused, test a rule with one expression:

```python
all(g >= 0 for g in gaps)
numbers == sorted(numbers)
```

### The same idea elsewhere

- **In history:** `git bisect` finds the commit that introduced a bug by testing the midpoint of a range of commits.
- **In input:** if a 10,000-line file breaks the program, try half of it.

### Your task

`pipeline.py` runs five stages and gets the wrong score. Stop in `main` after the stages have run, and test the invariants to find the first stage whose output breaks its rule. Fix that stage.

## Terminal

Break on the last line of `main`, after every stage has run. Use `ll` to find its line number:

```bash
python3 -m pdb pipeline.py
```

```text
(Pdb) b main
(Pdb) c
(Pdb) ll
(Pdb) until 41
```

`until LINE` runs until that line is reached (use the number of the `finish(...)` line). Everything is now computed. Check the middle first:

```text
(Pdb) p numbers == sorted(numbers)
(Pdb) p all(g >= 0 for g in gaps)
(Pdb) p ordered[:4], ordered[-4:]
(Pdb) p cleaned[:5]
```

Which is the first variable that breaks its rule? Compare the start of it with the end of it.

## VS Code

1. Breakpoint on the `finish(stage_score(gaps))` line. `F5`.
2. Every stage's output is in **Variables**: `tokens`, `cleaned`, `ordered`, `numbers`, `gaps`.
3. In the **Watch** panel add `numbers == sorted(numbers)` and `all(g >= 0 for g in gaps)`.
4. Expand `ordered` and compare its first few entries with its last few.

## Neovim

With nvim-dap:

1. `F9` on the `finish(stage_score(gaps))` line, `F5`, **Launch file**.
2. `<leader>dr`, then evaluate `numbers == sorted(numbers)`, `ordered[:4]` and `ordered[-4:]`.
3. Or add them in the **Watches** pane.

## Hints

- `numbers == sorted(numbers)` is `False`, so the data is already wrong after `stage_parse`. `cleaned` looks fine. That leaves one stage.
- `ordered` starts with ids like `'1002'` and ends with ids like `'998'`. What kind of ordering puts 1002 before 998?
- The tokens are still text when they are sorted.

## Solution

`cleaned` is fine and `numbers` is not ascending, so the fault is `stage_order` or `stage_parse`. `ordered` begins with ids like `'1002'` and ends with ids like `'998'`: they are sorted **as text**, character by character, where `'1002'` comes before `'998'` because `'1'` comes before `'9'`.

```python
return sorted(tokens)
```

Sort by numeric value:

```python
return sorted(tokens, key=int)
```

**Take away:** when you don't know where the bug is, don't read everything. Find a rule the data should obey, test it in the middle, and halve the search.
