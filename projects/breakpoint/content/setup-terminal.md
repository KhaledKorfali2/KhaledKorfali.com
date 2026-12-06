# The terminal: Python, gcc and gdb

Every challenge in this course is a small broken program that you download and fix on your own machine. This page gets the command-line tools in place. The next two pages add VS Code and Neovim on top of them.

## What you need

| Tool | For | Check it with |
|------|-----|---------------|
| Python 3.8 or newer | The Python unit. Its debugger, `pdb`, is built in. | `python3 --version` |
| gcc | Compiling the C programs | `gcc --version` |
| gdb | Debugging the C programs | `gdb --version` |

### Linux, or Windows with WSL

The C unit assumes Linux. On Windows, install WSL (run `wsl --install` in an administrator PowerShell, then restart) and do everything inside it.

On Debian or Ubuntu:

```bash
sudo apt update
sudo apt install python3 gcc gdb
```

### macOS

Install the command-line tools with `xcode-select --install`. That gives you `python3` and a `gcc` command (really clang). There is no gdb; macOS uses **lldb**. The ideas are identical and most commands have a twin:

| gdb | lldb |
|-----|------|
| `break main` | `breakpoint set --name main` (or `b main`) |
| `run` | `run` |
| `next`, `step`, `finish`, `continue` | the same |
| `backtrace` | `bt` |
| `print x` | `p x` or `frame variable x` |
| `watch x` | `watchpoint set variable x` |
| `x/8xb &v` | `memory read --size 1 --format x --count 8 &v` |

## A folder to work in

Make one folder for the course and download each program into it:

```bash
mkdir -p ~/breakpoint
cd ~/breakpoint
```

On WSL, your Windows Downloads folder is at `/mnt/c/Users/<you>/Downloads`. Copy a file over with `cp /mnt/c/Users/<you>/Downloads/hello.py .`

## Running a program

Python:

```bash
python3 hello.py
```

C needs compiling first. Use these flags every time:

```bash
gcc -g -O0 -Wall -Wextra -o rates rates.c
./rates
```

| Flag | Why |
|------|-----|
| `-g` | Adds debug information, so the debugger can show source lines and variable names |
| `-O0` | No optimisation, so the program does exactly what the source says, in order |
| `-Wall -Wextra` | Turns on the compiler's warnings |
| `-o rates` | Names the output file |

## The debuggers in one screen

Start one:

```bash
python3 -m pdb checksum.py     # Python
gdb ./rates                    # C (compile with -g first)
```

| I want to... | pdb | gdb |
|--------------|-----|-----|
| Stop at a function | `b checksum` | `break weighted_sum` |
| Stop at a line | `b 12` | `break 12` |
| Stop only when something is true | `b 12, x < 0` | `break 12 if x < 0` |
| Start or carry on | `c` | `run`, then `continue` |
| Run one line, stepping over calls | `n` | `next` |
| Run one line, going into calls | `s` | `step` |
| Run until this function returns | `r` | `finish` |
| Print a value | `p x` | `print x` |
| Show where I am | `l` or `ll` | `list` |
| Show the call stack | `w` | `backtrace` |
| Move up or down the stack | `u`, `d` | `up`, `down` |
| Show a value after every step | `display x` | `display x` |
| Quit | `q` | `quit` |

Pressing Enter on an empty line repeats the last command in both. That makes stepping quick: type `n` once, then keep pressing Enter.

## Your seed

Each program you download from this site has your personal seed written into it, so your data and your flags are your own. Don't edit the `SEED` or `CHECK` lines, and download again if you change browser.

Next: set up [VS Code](#/guide/setup-vscode) or [Neovim](#/guide/setup-neovim), or go straight to [First run](#/c/py-hello).
