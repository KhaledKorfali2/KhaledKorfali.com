# Look at the bytes

A C variable is a name for some bytes in memory. Most of the time `print` shows those bytes the way the type says to read them, and that is what you want. Sometimes the bug **is** the gap between what the type claims and what is really there. Then you need to look at the raw bytes.

### The x command

`x` means "examine memory". Its form is `x/COUNT FORMAT SIZE address`.

| Example | Shows |
|---------|-------|
| `x/12xb &item` | 12 bytes, in hex, one byte each |
| `x/4xw &item` | 4 words (4 bytes each), in hex |
| `x/s name` | Memory as a C string, up to the first zero byte |
| `x/8cb name` | 8 bytes as characters |

| Format letters | | Size letters | |
|---|---|---|---|
| `x` | hex | `b` | 1 byte |
| `d` | decimal | `h` | 2 bytes |
| `c` | character | `w` | 4 bytes |
| `s` | string | `g` | 8 bytes |

### How C strings end

A C string has no length stored anywhere. It is a run of characters followed by a **zero byte** (`'\0'`). Every function that reads a string, `strlen`, `strcmp`, `printf("%s")`, keeps going until it finds that zero.

So a `char name[8]` can hold at most **seven** characters plus the zero. Put eight characters in and there is no room for the terminator. Anything reading it as a string carries on into whatever comes next in memory.

`strncpy(dst, src, n)` is a well-known trap here: when `src` is `n` characters or longer, it copies `n` characters and **does not add the zero**.

### Your task

`tags.c` hashes the tag of each of 40 parts. The result is wrong. Stop after the items are filled in, print a few of them, and examine the bytes of one whose tag is exactly eight characters long.

## Terminal

```bash
gcc -g -O0 -Wall -Wextra -o tags tags.c
gdb ./tags
```

```text
(gdb) break tag_hash
(gdb) run
(gdb) up
(gdb) print items[0]@8
```

`up` moves into `main`, where `items` is visible. Find an item whose tag is `actuator` or `manifold` and note its index (say it is 3). Compare how gdb prints its tag with how it prints a short one like `pump`.

```text
(gdb) x/12xb &items[3]
(gdb) x/s items[3].tag
(gdb) print/x items[3].weight
```

The first shows the item's 12 bytes: 8 for `tag`, then 4 for `weight`. Is there a `0x00` anywhere in the first 8? Where does `x/s` stop?

## VS Code

1. Breakpoint on the second `for` line in `main` (the one that calls `tag_hash`). `F5`.
2. In **Variables**, expand `items` and a few elements. Compare a short tag with an 8-character one.
3. In the **Debug Console**, using the index of an 8-character tag in place of 3: `-exec x/12xb &items[3]` and `-exec x/s items[3].tag`.

You can also right-click a variable and choose **View Binary Data** to open a memory viewer (it may offer to install the Hex Editor extension).

## Neovim

```vim
:!gcc -g -O0 -Wall -Wextra -o %:r %
:Termdebug %:r
```

Cursor on the second `for` line in `main`, `:Break`, `:Run`. Then in the gdb window use `print items[0]@8`, `x/12xb &items[3]` and `x/s items[3].tag` as in the Terminal tab.

## Hints

- For an 8-character tag, all 8 bytes are letters. There is no zero byte, so the "string" runs on into `weight`.
- `tag_hash` loops until it finds `'\0'`, so it hashes some of the weight's bytes too.
- The comment says tags are up to `TAG_LEN` characters and must be kept whole. The array needs one more byte, and someone has to write the zero.

## Solution

`x/12xb` on an item tagged `actuator` shows eight letter bytes followed immediately by the weight's bytes, with no zero between. `set_tag` uses:

```c
strncpy(it->tag, name, sizeof it->tag);
```

which fills all 8 bytes and adds no terminator. `tag_hash` then reads past the tag into `weight`. Make room for the terminator and write it:

```c
char tag[TAG_LEN + 1];
```

```c
strncpy(it->tag, name, TAG_LEN);
it->tag[TAG_LEN] = '\0';
```

Truncating tags to 7 characters would also stop the overrun, but it changes the data, and the program will not accept the result.

Worth knowing: `gcc -O2 -Wall` warns about this exact `strncpy` call. Some warnings only appear with optimisation on.

**Take away:** when a value looks right through its type and still behaves wrongly, look at the bytes with `x`.
