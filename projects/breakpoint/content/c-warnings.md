# Ask the compiler first

Before you reach for a debugger on a C program, ask the compiler what it thinks. It reads every line, and it knows a long list of patterns that are legal C and almost always a mistake. It only tells you if you ask.

```bash
gcc -g -O0 -Wall -Wextra -o accounts accounts.c
```

| Flag | Meaning |
|------|---------|
| `-Wall` | The common warnings |
| `-Wextra` | More of them |
| `-Werror` | Treat every warning as an error, so the build fails until it is fixed |

### Reading a warning

```text
shop.c:41:17: warning: unused variable 'count' [-Wunused-variable]
```

| Part | Meaning |
|------|---------|
| `shop.c:41:17` | File, line, column |
| `warning:` | Not fatal: the program is still built |
| the text | What the compiler noticed |
| `[-Wunused-variable]` | The name of the check. Search for it to read more. |

A warning is the cheapest bug report you will ever get: it costs nothing to produce and points at an exact column. Fix warnings until there are none, and keep it that way. A build with forty warnings hides the forty-first.

### Your task

`accounts.c` counts the accounts that are active and not locked. It runs and gives the wrong answer. Compile it with warnings on, read what the compiler says, and fix that line.

## Terminal

First build it the careless way and run it:

```bash
gcc -o accounts accounts.c
./accounts
```

No complaints, wrong result. Now ask properly:

```bash
gcc -g -O0 -Wall -Wextra -o accounts accounts.c
```

Read the warning: the line, the column, and the suggestion. Open the file at that line. The caret `^` under the code marks the exact spot.

In C, `==` binds more tightly than `&`. So how does the compiler read `a & b == 0`?

## VS Code

With the `tasks.json` from the setup page, press `Ctrl+Shift+B` to build (or `F5` to build and debug).

- The warning appears in the **Problems** panel (`Ctrl+Shift+M`). Click it to jump to the line.
- The spot is underlined with a squiggle in the editor. Hover over it to read the message.

## Neovim

Neovim can run the compiler and collect its messages into the **quickfix list**:

```vim
:set makeprg=gcc\ -g\ -O0\ -Wall\ -Wextra\ -o\ %:r\ %
:make
:copen
```

| Command | Action |
|---------|--------|
| `:copen` | Open the list of messages |
| `:cnext`, `:cprev` | Jump to the next or previous one |
| Enter on a line in the list | Jump to that place in the source |

## Hints

- The warning is `suggest parentheses around comparison in operand of '&'`.
- The compiler reads `flags[i] & FLAG_LOCKED == 0` as `flags[i] & (FLAG_LOCKED == 0)`.
- `FLAG_LOCKED == 0` is false, which is 0, and anything `& 0` is 0.

## Solution

```text
accounts.c:20:50: warning: suggest parentheses around comparison in operand of '&' [-Wparentheses]
```

`==` has higher precedence than `&`, so the test is `flags[i] & (FLAG_LOCKED == 0)`, which is always 0. No account is ever counted. Add the parentheses the compiler asked for:

```c
if ((flags[i] & FLAG_ACTIVE) && (flags[i] & FLAG_LOCKED) == 0) {
```

**Take away:** always compile with `-Wall -Wextra` and read the output before you run anything.
