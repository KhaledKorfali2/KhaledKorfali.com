# The silent except

The most misleading programs are the ones that hide their own errors:

```python
try:
    do_something(item)
except Exception:
    continue
```

This says "if anything at all goes wrong, say nothing and move on". It was meant for one kind of bad input. It also swallows typos, wrong types and missing keys, so a real bug produces no traceback, only a quietly wrong answer.

### Make the debugger stop on raised exceptions

Debuggers can pause the moment **any** exception is raised, even one that is about to be caught.

| Tool | How |
|------|-----|
| VS Code | In the **Breakpoints** panel, tick **Raised Exceptions** |
| nvim-dap | `<leader>de` (from the setup page), which calls `set_exception_breakpoints({"raised", "uncaught"})` |
| pdb | No switch for this. Put `breakpoint()` in the `except` block, or print the traceback there |

### In the terminal: make the except talk

When you can't break on raise, make the handler report what it caught. Temporarily:

```python
except Exception:
    import traceback; traceback.print_exc()
    continue
```

or drop into the debugger right there:

```python
except Exception:
    breakpoint()
    continue
```

`breakpoint()` is a built-in that starts pdb at that line. Remove it when you are done.

### Your task

`orders.py` totals 300 order lines. The total is too low, and nothing is reported. Find out which exception is being swallowed and why, then fix the cause. Leave the `try`/`except` in place.

## Terminal

Edit `total_value` so the handler tells you what it caught:

```python
        except Exception:
            import traceback; traceback.print_exc()
            continue
```

```bash
python3 orders.py 2>&1 | head -20
```

Read one traceback as you learned earlier: type, message, line. To look at a live example, use `breakpoint()` in the handler instead and run `python3 orders.py`:

```text
(Pdb) p line
(Pdb) import sys
(Pdb) p sys.exc_info()[1]
```

Compare the `sku` in `line` with the keys of `PRICES`. Remove your edits to the handler once you have fixed the real problem.

## VS Code

1. In the **Run and Debug** view, find the **Breakpoints** panel at the bottom and tick **Raised Exceptions**.
2. `F5`. The program stops inside `order_value` at the line that raises, showing the exception.
3. Look at `fields` in **Variables**. In the **Debug Console**, type `list(PRICES)`.
4. Press `F5` a few more times. Is it always the same kind of line?

Untick **Raised Exceptions** when you are done; with it on, the debugger stops on exceptions that libraries raise and handle on purpose.

## Neovim

With nvim-dap:

1. `<leader>de` to stop on every raised exception.
2. `F5`, **Launch file**. It stops in `order_value`.
3. **Scopes** shows `fields`. `<leader>dr`, then `list(PRICES)`.

Without plugins, edit the handler as in the Terminal tab and run `:!python3 %`.

## Hints

- The swallowed exception is a `KeyError`.
- Look at the case of the SKU in the lines that fail.
- The docstring of `order_value` says SKUs are not case-sensitive. The lookup is.

## Solution

About one line in five has a lower-case SKU such as `sku=ax10`. `PRICES` has only upper-case keys, so:

```python
return PRICES[fields["sku"]] * int(fields["qty"])
```

raises `KeyError: 'ax10'`, and the `except Exception: continue` throws the line away. Fix the lookup:

```python
return PRICES[fields["sku"].upper()] * int(fields["qty"])
```

**Take away:** when a program is wrong and silent, look for a broad `except`. Break on raised exceptions, or make the handler print what it caught. In your own code, catch the narrowest exception you can.
