# VS Code

VS Code drives the same debuggers you would use in a terminal: `debugpy` for Python and `gdb` for C. It adds a picture of what they know: the source with the current line marked, the variables, the call stack.

Do the [terminal setup](#/guide/setup-terminal) first. VS Code needs Python, gcc and gdb to be installed.

## Extensions

Open the Extensions view (`Ctrl+Shift+X`) and install:

| Extension | Publisher | For |
|-----------|-----------|-----|
| Python | Microsoft | Running Python files |
| Python Debugger | Microsoft | Debugging Python (usually installed with the one above) |
| C/C++ | Microsoft | Debugging C with gdb |
| WSL | Microsoft | Windows only: lets VS Code work inside WSL |

On Windows, open your course folder **inside WSL**: in a WSL terminal run `code ~/breakpoint`. The bottom-left corner of the window should say "WSL". Install the Python and C/C++ extensions again when VS Code offers to install them "in WSL".

## Debugging a Python file

1. Open the folder (`File > Open Folder`), then open the `.py` file.
2. Click in the margin left of a line number to set a **breakpoint**. A red dot appears. `F9` does the same for the current line.
3. Press `F5` and choose **Python Debugger**, then **Python File**.

The program runs and stops at the breakpoint.

## Debugging a C file

C needs two small files so that VS Code knows how to build and launch. Create a `.vscode` folder inside your course folder with these two files. They work for every C program in the course.

`.vscode/tasks.json`:

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "build with gcc",
      "type": "shell",
      "command": "gcc",
      "args": ["-g", "-O0", "-Wall", "-Wextra", "-o",
               "${fileDirname}/${fileBasenameNoExtension}", "${file}"],
      "group": "build",
      "problemMatcher": ["$gcc"]
    }
  ]
}
```

`.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug this C file",
      "type": "cppdbg",
      "request": "launch",
      "program": "${fileDirname}/${fileBasenameNoExtension}",
      "cwd": "${fileDirname}",
      "MIMode": "gdb",
      "preLaunchTask": "build with gcc"
    }
  ]
}
```

Now open a `.c` file and press `F5`. VS Code compiles it, then starts it under gdb. Compiler warnings appear in the **Problems** panel (`Ctrl+Shift+M`).

On macOS, change `"MIMode": "gdb"` to `"MIMode": "lldb"`.

## The debug view

| Part | What it shows |
|------|---------------|
| Yellow arrow in the editor | The line about to run |
| **Variables** | Locals and globals in the current function. Changed values flash. |
| **Watch** | Expressions you add, re-evaluated after every step |
| **Call Stack** | The chain of calls that led here. Click a frame to look at its variables. |
| **Breakpoints** | Every breakpoint, plus switches for stopping on exceptions |
| **Debug Console** | Type any expression to evaluate it. With C, prefix gdb commands with `-exec`, as in `-exec x/8xb &s` |

## The keys

| Key | Action |
|-----|--------|
| `F5` | Start, or continue to the next breakpoint |
| `F9` | Toggle a breakpoint on this line |
| `F10` | Step over: run this line, including any calls on it |
| `F11` | Step into: go inside the call on this line |
| `Shift+F11` | Step out: run until this function returns |
| `Shift+F5` | Stop |
| `Ctrl+Shift+F5` | Restart |

Right-click a breakpoint's red dot and choose **Edit Breakpoint** to give it a condition. Hover over any variable in the editor to see its value.

Next: [First run](#/c/py-hello).
