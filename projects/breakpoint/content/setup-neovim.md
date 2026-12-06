# Neovim

There are two ways to debug from Neovim, and this course uses both.

| Way | Needs | Used here for |
|-----|-------|---------------|
| A debugger in a terminal split | Nothing | A fallback that always works |
| **Termdebug** | Nothing: it ships with Neovim | C, with gdb |
| **nvim-dap** | Plugins | Python |

Do the [terminal setup](#/guide/setup-terminal) first.

## No plugins: a terminal split

Neovim can run any terminal program in a window:

```vim
:split | terminal python3 -m pdb %
```

`%` is the current file. You get pdb below your source. Press `i` to type into it, and `Ctrl-\ Ctrl-n` to get back to normal mode so you can scroll or switch windows with `Ctrl-w w`. Everything in the **Terminal** tab of each challenge works this way.

## Termdebug, for C

Termdebug is built in. It opens gdb in one window, your program's output in another, and marks the current line in your source.

Compile first, from Neovim's command line:

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
```

`%:r` is the file name without its extension. Then:

```vim
:packadd termdebug
:Termdebug %:r
```

| Command | Action |
|---------|--------|
| `:Break` | Breakpoint on the cursor line |
| `:Clear` | Remove it |
| `:Run` | Start the program |
| `:Over` | Step over (gdb `next`) |
| `:Step` | Step into (gdb `step`) |
| `:Finish` | Run until this function returns |
| `:Continue` | Carry on to the next breakpoint |
| `:Stop` | Interrupt a running program |
| `:Evaluate` | Show the value of the word under the cursor. `K` does the same. |
| `:Gdb` | Jump to the gdb window |
| `:Source` | Jump back to the source window |

The gdb window is real gdb, so anything from the Terminal tab can be typed there too.

To load Termdebug every time and get function-key shortcuts, add this to your `init.lua`:

```lua
vim.cmd.packadd("termdebug")
vim.keymap.set("n", "<F9>", "<cmd>Break<cr>")
vim.keymap.set("n", "<F10>", "<cmd>Over<cr>")
vim.keymap.set("n", "<F11>", "<cmd>Step<cr>")
vim.keymap.set("n", "<F12>", "<cmd>Finish<cr>")
```

## nvim-dap, for Python

nvim-dap speaks the same protocol VS Code uses, so you get breakpoints in the sign column, a variables pane and a call stack.

First install the Python debug adapter:

```bash
python3 -m pip install --user debugpy
```

On recent Debian and Ubuntu, `pip install --user` is refused. Use `sudo apt install python3-debugpy`, or make a virtual environment and point the config below at its `python`.

Then add the plugins. With **lazy.nvim**:

```lua
{
  "mfussenegger/nvim-dap",
  dependencies = {
    "rcarriga/nvim-dap-ui",
    "nvim-neotest/nvim-nio",
    "mfussenegger/nvim-dap-python",
  },
  config = function()
    local dap, dapui = require("dap"), require("dapui")
    dapui.setup()
    -- A python that can "import debugpy":
    require("dap-python").setup("python3")

    -- Open the panes when a session starts, close them when it ends.
    dap.listeners.after.event_initialized["dapui"] = function() dapui.open() end
    dap.listeners.before.event_terminated["dapui"] = function() dapui.close() end
    dap.listeners.before.event_exited["dapui"] = function() dapui.close() end

    local map = vim.keymap.set
    map("n", "<F5>", dap.continue, { desc = "Debug: start or continue" })
    map("n", "<F9>", dap.toggle_breakpoint, { desc = "Debug: toggle breakpoint" })
    map("n", "<F10>", dap.step_over, { desc = "Debug: step over" })
    map("n", "<F11>", dap.step_into, { desc = "Debug: step into" })
    map("n", "<F12>", dap.step_out, { desc = "Debug: step out" })
    map("n", "<leader>dc", function()
      dap.set_breakpoint(vim.fn.input("Break when: "))
    end, { desc = "Debug: conditional breakpoint" })
    map("n", "<leader>de", function()
      dap.set_exception_breakpoints({ "raised", "uncaught" })
    end, { desc = "Debug: stop on every exception" })
    map({ "n", "v" }, "<leader>dh", function()
      require("dap.ui.widgets").hover()
    end, { desc = "Debug: value under cursor" })
    map("n", "<leader>dr", dap.repl.open, { desc = "Debug: open the console" })
    map("n", "<leader>dx", dap.terminate, { desc = "Debug: stop" })
  end,
}
```

The Neovim tab of each Python challenge uses exactly these keys. If you choose different ones, translate as you go.

To check it works: open a `.py` file, press `F9` on a line, press `F5` and pick **Launch file**. The panes should open with the program stopped on your line.

| Pane | What it shows |
|------|---------------|
| Scopes | Local and global variables |
| Watches | Expressions you add (press `i` in the pane, type one, Enter) |
| Stacks | The call stack. Enter on a frame jumps to it. |
| Breakpoints | All breakpoints |
| REPL | A console: type any expression |

If you would sooner not install plugins, skip this section and use the terminal split for Python.

Next: [First run](#/c/py-hello).
