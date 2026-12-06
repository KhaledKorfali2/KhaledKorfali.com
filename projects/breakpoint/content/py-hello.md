# First run

Nothing is broken in this one. It checks that the loop you will repeat sixteen more times works on your machine:

1. Download the program.
2. Run it.
3. Paste the flag it prints into the box.

### How flags work here

Each program does a calculation and knows a fingerprint of the right answer. When the answer is right it prints a flag; when it is wrong it prints `Not yet` and no flag. So you can't get a flag by reading the file, and a program that merely stops crashing is not enough: it has to be **correct**.

The flag is built from your personal seed, so it is different for every learner.

### The bottom of every file

Scroll down in `hello.py` and you will find a section marked **Harness**. It makes the test data and checks the result. It is never where the bug is, and you never need to change it.

### Your task

Run `hello.py` and submit the flag.

## Terminal

```bash
cd ~/breakpoint
python3 hello.py
```

You should see one line starting `Correct. Flag: BP{first_run_`. Copy from `BP{` to the closing `}`.

If you get `python3: command not found`, go back to the [terminal setup](#/guide/setup-terminal).

## VS Code

1. `File > Open Folder` and choose your course folder.
2. Open `hello.py`.
3. Press `F5`, choose **Python Debugger**, then **Python File**.

The output appears in the **Terminal** panel at the bottom. `Ctrl+F5` runs without the debugger attached.

## Neovim

Open the file and run it without leaving the editor:

```vim
:!python3 %
```

If you set up nvim-dap, also try `F5` and **Launch file**. The output appears in the console pane.

## Hints

- The flag is everything from `BP{` to `}`, with no spaces.
- If it says `Not yet`, the file was probably edited. Download a fresh copy.

## Solution

There is no bug. Run the file and paste the flag. If the flag is refused, check that you downloaded the file in this browser: the seed in the file must match the seed this page holds.
