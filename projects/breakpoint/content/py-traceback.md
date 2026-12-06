# Read the traceback

When a Python program crashes it prints a **traceback**. People often skim it. It is the single most useful thing the program will ever tell you, and reading it properly is the first debugging skill.

### How to read one

```text
Traceback (most recent call last):
  File "shop.py", line 40, in <module>
    main()
  File "shop.py", line 36, in main
    print(report(cart))
  File "shop.py", line 21, in report
    return fmt(total(cart))
  File "shop.py", line 9, in total
    return sum(i.price for i in items)
AttributeError: 'dict' object has no attribute 'price'
```

Read it **from the bottom up**.

1. **The last line** is the exception type and its message: what went wrong.
2. **The entry just above it** is where it went wrong: file, line number, function, and the line of code itself.
3. **Each entry above that** is the caller of the one below. Together they are the path the program took to get there.

The top of a traceback is almost always boring (`main()` was called). The bottom is where to look first.

### Common exception types

| Exception | Usually means |
|-----------|---------------|
| `NameError` | A variable name that doesn't exist: often a typo |
| `KeyError` | A dictionary has no such key |
| `IndexError` | A list index past the end |
| `TypeError` | An operation on the wrong kind of value, often `None` |
| `AttributeError` | `x.thing` where `x` has no `thing`, often because `x` is `None` |
| `ZeroDivisionError` | Division by zero |

### Your task

`invoice.py` adds up 200 order lines. It crashes. Read the traceback, fix the line it points to, and submit the flag.

## Terminal

```bash
python3 invoice.py
```

Read the output from the last line upward:

- What is the exception type?
- What does the message say, exactly?
- Which function and line is the bottom entry in?

Open the file at that line (`nano +LINE invoice.py`, `vim +LINE invoice.py`, or your editor), compare what the code asks for with what `load_orders` creates, fix it, and run again.

## VS Code

Press `F5` with `invoice.py` open. The debugger stops **on the line that raised the exception** and shows the exception in a box under it. This is the "Uncaught Exceptions" switch in the **Breakpoints** panel, which is on by default.

While stopped:

- Hover over `order` to see the dictionary's real keys.
- Look at the **Call Stack** panel. It is the traceback, most recent call at the top. Click `invoice_total` and `main` to see their variables.

Stop with `Shift+F5`, fix the line, and press `F5` again.

## Neovim

Run it and read the traceback:

```vim
:!python3 %
```

Jump to the line the last entry names with `:LINE` (for example `:21`).

With nvim-dap, `F5` and **Launch file** stops at the exception. The **Scopes** pane shows `order` and its keys; the **Stacks** pane is the traceback.

## Hints

- The last line is `KeyError: '...'`. The text in quotes is the key the code asked for.
- Look at the keys `load_orders` puts in each order. Is that key one of them?
- It is a spelling mistake inside `line_total`.

## Solution

The traceback ends:

```text
  File "invoice.py", line ..., in line_total
    return order["quanity"] * order["unit_cents"]
KeyError: 'quanity'
```

`load_orders` stores the key `"quantity"`. `line_total` asks for `"quanity"`. Fix the spelling:

```python
return order["quantity"] * order["unit_cents"]
```

**Take away:** the last line says what, the entry above it says where. Read those two before anything else.
