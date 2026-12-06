# The one in fifty thousand

Stepping works when the bug shows up early. It is hopeless when the loop runs 50,000 times and only one pass goes wrong. You would be pressing a key all afternoon.

A **conditional breakpoint** stops only when an expression you supply is true. The program runs at nearly full speed until the moment you care about.

| Tool | How |
|------|-----|
| pdb | `b LINE, condition` or `b function, condition` |
| VS Code | Right-click the margin, **Add Conditional Breakpoint**, choose **Expression** |
| nvim-dap | `<leader>dc`, then type the condition |

### What to use as the condition

You rarely know the loop index in advance. What you usually know is the **symptom**: a rule the data is supposed to obey and doesn't. Make that the condition.

- "The balance never goes below zero" becomes `balance < 0`
- "The list stays sorted" becomes `xs != sorted(xs)`
- "The id is never missing" becomes `user_id is None`

The debugger will stop at the first moment the rule is broken. That is where to start looking.

### A breakpoint stops before its line

A breakpoint pauses **before** the line runs. If your condition notices damage, the line that did the damage has already run: look one step **back**.

### Your task

`ledger.py` replays 50,000 transactions. The rules in `apply` say the balance never goes below zero. The final balance is wrong. Stop the program at the moment the rule is first broken and find out which transaction did it.

## Terminal

Find the line number of `balance = apply(balance, kind, amount)` inside `replay`. In pdb, `ll` lists a function with line numbers:

```bash
python3 -m pdb ledger.py
```

```text
(Pdb) b replay
(Pdb) c
(Pdb) ll
```

Set a conditional breakpoint on that line (use your line number) and continue:

```text
(Pdb) b 43, balance < 0
(Pdb) c
```

It takes a few seconds, then stops. The balance is already negative, so the damage was done on the **previous** pass:

```text
(Pdb) p index, balance
(Pdb) p transactions[index - 1]
```

Which kind of transaction was it, and for how much? Now read `apply` and follow that kind through it.

Type `b` on its own to list breakpoints and how many times each was hit.

## VS Code

1. Right-click in the margin beside `balance = apply(balance, kind, amount)` and choose **Add Conditional Breakpoint...**
2. Leave the type as **Expression**, type `balance < 0`, press Enter. The dot has an `=` in it.
3. `F5`. The run takes a little longer than usual, then stops.
4. In the **Watch** panel add `index` and `transactions[index - 1]`.

The same menu offers **Hit Count** (stop on the Nth time the line runs) and **Log Message** (print something and keep going, without editing the code).

## Neovim

With nvim-dap:

1. Cursor on the `balance = apply(balance, kind, amount)` line.
2. `<leader>dc`, type `balance < 0`, Enter.
3. `F5`, **Launch file**. Wait for it to stop.
4. `<leader>dr` and evaluate `index` and `transactions[index - 1]`.

Without plugins, use the terminal split and the Terminal tab.

## Hints

- The transaction at `index - 1` is a fee, and an enormous one.
- Read the third rule in `apply`'s docstring, then find the line that handles a fee.
- A fee should take the balance to zero at worst. `max(0, ...)` does that.

## Solution

The breakpoint stops one pass after a fee of 5,000,000. `apply` handles deposits and withdrawals carefully, then falls through to:

```python
return balance - amount
```

For a fee, that ignores the rule that the balance never goes below zero. Fix:

```python
return max(0, balance - amount)
```

**Take away:** turn the rule that was broken into the breakpoint's condition and let the program run to it. Then look one step back.
