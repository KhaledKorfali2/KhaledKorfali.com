# It never ends

Some programs neither crash nor finish. The cursor sits there. You don't know if it is slow or stuck, and you don't know where.

A debugger can **interrupt** a running program and show you where it is right now. If it is stuck in a loop, that is where you will land.

| Tool | How to interrupt |
|------|------------------|
| gdb | Press `Ctrl-C` while the program runs |
| VS Code | The pause button on the debug toolbar, or `F6` |
| Termdebug | `:Stop` |
| pdb | `Ctrl-C` when running under `python3 -m pdb` |

### After you interrupt

1. `bt` to see which function you are in and how you got there.
2. Print the variables the loop condition depends on.
3. `next` a few times and print them again. If they don't move toward the exit condition, you have found an infinite loop.
4. `up` to the caller to see which input it was given.

You can also attach to a program that is already running, without restarting it: `gdb -p PID`, where `PID` comes from `pgrep name`. On Ubuntu this needs `sudo` unless the process is your own child.

### Your task

`gcd.c` computes 200 greatest common divisors and never finishes. Run it under gdb, interrupt it, and find the loop and the values that keep it spinning. The comment above the function tells you what the right answer is for those values.

## Terminal

```bash
gcc -g -O0 -Wall -Wextra -o gcd gcd.c
./gcd
```

Wait a few seconds, then stop it with `Ctrl-C`. Now under gdb:

```bash
gdb ./gcd
```

```text
(gdb) run
```

Wait a moment and press `Ctrl-C`. gdb prints `Program received signal SIGINT` and the line it was on.

```text
(gdb) bt
(gdb) info locals
(gdb) next
(gdb) next
(gdb) next
(gdb) info locals
(gdb) up
(gdb) print i
```

Are `a` and `b` changing? Will `a != b` ever become false? `up` moves into `main`, where `i` says which pair this is.

## VS Code

1. `F5` with `gcd.c` open. Nothing seems to happen.
2. Click the **pause** button in the debug toolbar (or press `F6`).
3. The editor shows the line it was on. **Variables** shows `a` and `b`.
4. Press `F10` several times and watch them.
5. Click `main` in **Call Stack** to see `i`.

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
:Termdebug %:r
```

`:Run`, wait, then `:Stop`. The source window shows where it was. `K` on `a` and on `b`, `:Over` a few times, and look again. In the gdb window, `up` then `print i`.

## Hints

- One of the two values is 0.
- Subtracting 0 from a number does not change it, so the loop makes no progress.
- The comment says gcd(x, 0) is x. Handle a zero before the loop.

## Solution

Interrupting lands in the `while (a != b)` loop with `b = 0`. Each pass does `a -= b`, which subtracts nothing, forever. One pair in the data has a zero. Return early for it:

```c
if (a == 0 || b == 0) {
    return a + b;
}
```

(`a + b` is whichever of the two is not zero.)

**Take away:** a hung program is not a mystery. Interrupt it, `bt`, and print the loop's variables twice.
