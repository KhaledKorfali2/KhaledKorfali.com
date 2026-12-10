// Practice for the Memory Safety & C track. See ./index.js for the format.
// Same ground rules as the lessons: read source, dumps and tool reports. Nothing is exploited.
import { norm } from "../flags.js";

const csrc = (name, note, data) => ({ name, kind: "code", label: "C", note, data });
const text = (name, note, data) => ({ name, kind: "text", note, data });
const file = (env, name) => env.files.find((f) => f.name === name).data;
const lineOf = (src, needle) => src.split("\n").findIndex((l) => l.includes(needle)) + 1;
const num = (src, re) => Number(src.match(re)[1]);
const HEADERS = ["/* reviewed: never */", "/* build: gcc -g -O0 */", "", "/* TODO(ops): add tests */"];
const pad = (ctx, first) => [first, ...HEADERS.slice(0, ctx.int(0, 4))];
const FLAG = /BREACH\{[^}]+\}/;

export default [
  /* ── Reading C ── */
  { id: "x-mem-readc-quota", after: "mem-read-c", title: "Does the Upload Fit", objective: "Read the short C program and work out exactly what it prints. Submit that number.",
    answerLabel: "Program output", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const quota = ctx.int(40, 90), used = ctx.int(10, quota - 5), size = ctx.int(4, 60);
      const src = String.raw`#include <stdio.h>

int main(void) {
    int quota    = ${quota};
    int used     = ${used};
    int size     = ${size};
    int accepted = 1;

    used = used + size;

    if (used > quota) {
        accepted = 0;
        used = used - size;
    }

    printf("%d\n", used * 10 + accepted);
    return 0;
}
`;
      return { _out: (used + size > quota ? used : used + size) * 10 + (used + size > quota ? 0 : 1), files: [csrc("quota.c", "A storage-quota check. Trace it by hand.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._out,
    hints: ["Keep a small table of `used` and `accepted` and update it one line at a time.", "The `if` body runs only when the new `used` is greater than `quota`. If it runs, it undoes the addition."],
    explain: "Add `size` to `used`. If the total is over `quota`, the `if` body sets `accepted` to 0 and takes `size` back off; otherwise both stay as they are. The program prints `used * 10 + accepted`, so the last digit tells you whether the upload was accepted.\n\n**Defender's point:** this is a correct bounds check, done *before* anything is stored. Most memory bugs in this track are places where a check like this is missing, wrong by one, or done on a number that has already wrapped.",
    solve: (env) => { const s = file(env, "quota.c"), q = num(s, /quota\s+= (\d+)/), u = num(s, /used\s+= (\d+)/), z = num(s, /size\s+= (\d+)/); return String(u + z > q ? u * 10 : (u + z) * 10 + 1); } },
  { id: "x-mem-readc-else", after: "mem-read-c", title: "Two Ways Out of an If", objective: "Read the short C program and work out exactly what it prints. Submit that number.",
    answerLabel: "Program output", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const fails = ctx.int(1, 9), limit = ctx.int(3, 7), base = ctx.int(2, 6);
      const src = String.raw`#include <stdio.h>

int main(void) {
    int failures = ${fails};
    int limit    = ${limit};
    int delay;

    if (failures >= limit) {
        delay = failures * ${base};
    } else {
        delay = failures + ${base};
    }

    delay = delay - 1;

    printf("%d\n", delay);
    return 0;
}
`;
      return { _out: (fails >= limit ? fails * base : fails + base) - 1, files: [csrc("backoff.c", "A login back-off calculation. Trace it by hand.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._out,
    hints: ["Exactly one of the two branches runs. Decide which by evaluating `failures >= limit`.", "`>=` is true when the two numbers are equal. Don't forget the line after the if/else."],
    explain: "Evaluate the condition first: `failures >= limit` (true when they are equal as well). Only that branch assigns `delay`: multiplication in one, addition in the other. Then the line after the `if`/`else` subtracts 1, whichever branch ran.\n\n**Defender's point:** `>=` against `>` is a one-character difference that decides what happens exactly at the limit. A large share of real bugs live on that boundary, so always test the value *at* the limit.",
    solve: (env) => { const s = file(env, "backoff.c"), f = num(s, /failures = (\d+)/), l = num(s, /limit\s+= (\d+)/), b = num(s, /failures \* (\d+)/); return String((f >= l ? f * b : f + b) - 1); } },

  /* ── Strings ── */
  { id: "x-mem-strings-strlen", after: "mem-strings", title: "What Does strlen See", objective: "A 16-byte buffer was reused without being cleared. Read the memory dump and submit the number strlen(buf) returns.",
    answerLabel: "strlen(buf)", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const cur = (ctx.word() + ctx.word()).slice(0, ctx.int(3, 11)), old = (ctx.word() + ctx.word() + ctx.word()).slice(0, 15);
      const mem = cur + "\x00" + old.slice(cur.length + 1) + "\x00";
      return { files: [{ name: "buf.bin", kind: "hex", note: "The 16 bytes of char buf[16], starting at buf[0]. An earlier, longer string was here before.", data: mem }] };
    },
    check: (input, ctx, env) => norm.num(input) === env.files[0].data.indexOf("\x00"),
    hints: ["`strlen` counts characters from the start until the first byte with value 00. It does not count that byte.", "Ignore everything after the first 00, even though it looks like text."],
    explain: "`strlen` starts at `buf[0]` and counts until it meets the first `00` byte. The readable characters after that byte are the tail of an older, longer string: they are still in memory, but they are not part of the current string.\n\n**Defender's point:** the stale bytes are a leak waiting to happen. Any code that sends the *whole buffer* (16 bytes) instead of `strlen` bytes hands out leftovers of earlier data. Clear buffers that held secrets, and send lengths you computed, not sizes you allocated.",
    solve: (env) => String(env.files[0].data.indexOf("\x00")) },
  { id: "x-mem-strings-badge", after: "mem-strings", title: "The Badge Printed Too Much", objective: "A badge printer copied a 12-character name into a 12-byte field. Read the code and the memory dump, work out what was printed after the name, and submit the flag it leaked.",
    workspace: { type: "files" },
    setup(ctx) {
      const name = (ctx.word() + ctx.word() + ctx.word()).slice(0, 12).toUpperCase(), decoy = `BREACH{practice_mem_strings_badge_${ctx.hex(6)}}`;
      const src = String.raw`#include <stdio.h>
#include <string.h>

struct badge {
    char name[12];
    char door_code[48];      /* directly after name in memory */
    char spare_code[48];
};

void print_badge(struct badge *b, const char *input) {
    strncpy(b->name, input, sizeof(b->name));   /* 12 bytes copied, no terminator */
    printf("VISITOR: %s\n", b->name);
}
`;
      const first = name + ctx.flag + "\x00";
      const mem = first + "\x00".repeat(60 - first.length) + decoy + "\x00";
      return { files: [csrc("badge.c", "The printing function and the struct it fills.", src), { name: "badge.bin", kind: "hex", note: "Memory of the struct, starting at name[0].", data: mem }] };
    },
    hints: ["`%s` prints from `name[0]` until the first 00 byte, wherever that is.", "The name fills all 12 bytes, so printing continues into `door_code`. It stops at the first 00, before `spare_code`."],
    explain: "`strncpy` copied exactly 12 bytes and left no room for a terminator, so `printf(\"%s\")` kept going through `door_code` until the first `00` byte. That is the flag. The second flag-shaped string sits after that `00`, so it was never printed.\n\n**Defender's point:** copy at most `sizeof - 1` bytes and write the terminator yourself, or use `snprintf`, which always terminates. This is an out-of-bounds read (CWE-125) caused by improper termination (CWE-170).",
    solve: (env) => file(env, "badge.bin").slice(12).split("\x00")[0].match(FLAG)[0] },

  /* ── Unbounded calls ── */
  { id: "x-mem-unsafe-report", after: "mem-unsafe-call", title: "Four Calls, One Can't Count", objective: "This function builds a report line from request fields. Exactly one call writes into a buffer with no size limit. Submit its line number.",
    answerLabel: "Line number", answerPlaceholder: "a line number",
    workspace: { type: "files" },
    setup(ctx) {
      const bad = ctx.pick(['    sprintf(title_buf, "[%s]", title);', "    strcat(line, comment);"]);
      const title = bad.includes("sprintf") ? bad : '    snprintf(title_buf, sizeof(title_buf), "[%s]", title);';
      const tail = bad.includes("strcat") ? bad : "    strncat(line, comment, sizeof(line) - strlen(line) - 1);";
      const copies = ctx.shuffle([[title], ["    strncpy(user_buf, user, sizeof(user_buf) - 1);", "    user_buf[sizeof(user_buf) - 1] = '\\0';"], ["    fgets(note_buf, sizeof(note_buf), stdin);"]]).flat();
      const src = [...pad(ctx, "/* report.c: builds one line of the audit report */"), "#include <stdio.h>", "#include <string.h>", "", "/* user, title and comment come from the request. */", "void add_row(const char *user, const char *title, const char *comment) {", "    char user_buf[32];", "    char title_buf[48];", "    char note_buf[64];", "    char line[256];", "", ...copies, "", '    snprintf(line, sizeof(line), "%s %s %s ", user_buf, title_buf, note_buf);', tail, "    puts(line);", "}"].join("\n");
      return { _line: lineOf(src, bad.trim()), files: [csrc("report.c", "Report code from a web backend. Every argument is attacker-controlled.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["For each call that writes to a buffer, ask whether it is told the size of that buffer.", "`snprintf`, `strncpy`, `strncat` and `fgets` all take a size. Look for a call with the same job and no `n`."],
    explain: "Every safe call here is given a size: `snprintf(…, sizeof(…), …)`, `strncpy(…, sizeof - 1)`, `fgets(…, sizeof(…), …)`, `strncat` with the space that is left. One call has the unbounded form (`sprintf` or `strcat`), which writes for as long as the source goes on.\n\n**Defender's point:** ban the unbounded functions outright. Compilers and linters can do it for you (`-Wall`, `-D_FORTIFY_SOURCE=2`, a banned-API header), which is more reliable than review.",
    solve: (env) => String(file(env, "report.c").split("\n").findIndex((l) => /^\s+(sprintf|strcat|strcpy|gets)\(/.test(l)) + 1) },

  /* ── Stack layout ── */
  { id: "x-mem-stack-canary", after: "mem-stack", title: "How Far Did It Get", objective: "A crash report says how many bytes were written into a local buffer. This build has a stack canary. Using the frame layout, name the furthest thing those bytes reached.",
    answerLabel: "Furthest item overwritten", answerPlaceholder: "is_admin, canary, saved rbp or return address",
    workspace: { type: "files" },
    setup(ctx) {
      const B = ctx.pick([24, 40, 56, 72]), target = ctx.pick(["is_admin", "canary", "saved rbp", "return address"]);
      // Upward from the buffer: buf (B), is_admin (4), padding (4), canary (8), saved rbp (8), return address (8).
      const L = target === "is_admin" ? ctx.int(B + 1, B + 4) : target === "canary" ? ctx.int(B + 9, B + 16) : target === "saved rbp" ? ctx.int(B + 17, B + 24) : ctx.int(B + 25, B + 32);
      const hx = (n) => "0x" + n.toString(16).padStart(2, "0");
      const frame = `Stack frame of set_nickname()         (higher addresses at the top)

  location     size   contents
  ---------    ----   ------------------------------------------
  rbp+0x08       8    return address   (back into main)
  rbp+0x00       8    saved rbp        (caller's frame pointer)
  rbp-0x08       8    stack canary     (random, checked before return)
  rbp-0x0c       4    (alignment padding, unused)
  rbp-0x10       4    int  is_admin
  rbp-${hx(B + 16)}      ${String(B).padStart(2)}    char nick[${B}]   <- writes begin here and move UP

Each row starts at the location shown and extends upward by its size.
`;
      const crash = `*** stack smashing detected ***: terminated   (only printed if the canary changed)

Diagnostic from the input logger:
  bytes written starting at nick[0] (including the final NUL): ${L}
  declared size of nick:                                       ${B}
`;
      return { _t: target, files: [text("frame.txt", "Layout of the function's stack frame, as a debugger would show it.", frame), text("crash.txt", "What the input logger recorded.", crash)] };
    },
    check: (input, ctx, env) => { const v = norm.text(input); return (/admin/.test(v) ? "is_admin" : /canary|cookie|guard/.test(v) ? "canary" : /rbp|frame pointer|base pointer/.test(v) ? "saved rbp" : /ret/.test(v) ? "return address" : "") === env._t; },
    hints: ["Walk upward from `nick[0]`: the buffer itself, then each row above it. Add up the sizes as you go.", "Subtract the buffer size from the bytes written. The first 4 extra bytes land in `is_admin`, the next 4 in padding, the next 8 in the canary, and so on."],
    explain: "Start at `nick[0]` and go up: the buffer, then `is_admin` (4 bytes), padding (4), the canary (8), saved rbp (8), the return address (8). Subtract the buffer's size from the bytes written and see how far the remainder reaches.\n\n**Defender's point:** the canary sits between the locals and the saved registers, so any overflow that reaches the return address must change the canary first, and the function aborts before returning. Notice what it does *not* protect: `is_admin` is below the canary, so a short overflow can flip it silently. Compilers reorder locals to reduce that, and the real fix is still a bounded copy.",
    solve: (env) => { const B = num(file(env, "frame.txt"), /char nick\[(\d+)\]/), over = num(file(env, "crash.txt"), /final NUL\): (\d+)/) - B; return over <= 4 ? "is_admin" : over <= 8 ? "padding" : over <= 16 ? "canary" : over <= 24 ? "saved rbp" : "return address"; } },

  /* ── Off by one ── */
  { id: "x-mem-off-by-one-len", after: "mem-off-by-one", title: "Which Loop Steps Off the End", objective: "Five loops walk five arrays of LEN elements. Exactly one touches an index that doesn't exist. Submit the line number of that loop's for statement.",
    answerLabel: "Line number", answerPlaceholder: "a line number",
    workspace: { type: "files" },
    setup(ctx) {
      const bad = ctx.pick(["    for (int i = 0; i <= LEN; i++) {", "    for (int i = 1; i <= LEN; i++) {", "    for (int i = LEN; i >= 0; i--) {"]);
      const body = "        seen[i] = 0;";
      const loops = ctx.shuffle([
        [bad, body, "    }"],
        ["    for (int i = 0; i < LEN; i++) {", "        hits[i] = 0;", "    }"],
        ["    for (int i = 0; i <= LEN - 1; i++) {", "        tags[i] = '-';", "    }"],
        ["    for (int i = 1; i <= LEN; i++) {", "        owner[i - 1] = -1;", "    }"],
        ["    for (int i = LEN - 1; i >= 0; i--) {", "        marks[i] = ' ';", "    }"],
      ]);
      const src = [...pad(ctx, "/* table.c: resets the lookup tables */"), "#define LEN 24", "", "void reset_tables(void) {", "    int  seen[LEN];", "    int  hits[LEN];", "    char tags[LEN];", "    int  owner[LEN];", "    char marks[LEN];", "", ...loops.flatMap((l) => [...l, ""]), "    publish(seen, hits, tags, owner, marks);", "}"].join("\n");
      return { _line: lineOf(src, "seen[i] = 0;") - 1, files: [csrc("table.c", "Each array has LEN (24) elements: valid indexes 0 to 23.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["For each loop, write down the first and last value of `i`, then the index actually used inside the brackets.", "Valid indexes are 0 to LEN − 1. `<= LEN - 1` is fine, and so is `<= LEN` when the body uses `i - 1`.", "One loop uses index LEN itself."],
    explain: "Work out the first and last index each loop uses. Four stay within 0 to 23, including two that look suspicious: `i <= LEN - 1`, and `i <= LEN` with `[i - 1]` in the body. One loop uses index `LEN` (24), which is one element past the end.\n\n**Defender's point:** the operator alone tells you nothing; the set of indexes does. AddressSanitizer and `-fsanitize=bounds` catch this at run time, and a test that fills the array completely is what triggers them.",
    solve: (env) => { const ls = file(env, "table.c").split("\n"); for (let i = 0; i < ls.length; i++) { const m = ls[i].match(/for \(int i = (.+?); i (<=|<|>=) (.+?); i(\+\+|--)\)/); if (!m) continue; const v = (e) => Number(e.replace("LEN - 1", "23").replace("LEN", "24")), sub = /\[i - 1\]/.test(ls[i + 1]) ? 1 : 0; const a = v(m[1]) - sub, b = (m[2] === "<" ? v(m[3]) - 1 : v(m[3])) - sub; if (Math.max(a, b) > 23 || Math.min(a, b) < 0) return String(i + 1); } return ""; } },

  /* ── Integer overflow ── */
  { id: "x-mem-int-u8", after: "mem-int-overflow", title: "Eight Bits of Length", objective: "A packet builder adds two lengths into an 8-bit variable. Work out the value that variable actually holds for this request, and submit it.",
    answerLabel: "Value of total", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const h = ctx.int(20, 60), p = ctx.int(256 - h + 4, 250);
      const src = String.raw`#include <stdint.h>
#include <stdlib.h>
#include <string.h>

/* header_len and payload_len are each validated to be at most 250. */
uint8_t *build_packet(const uint8_t *header, uint8_t header_len,
                      const uint8_t *payload, uint8_t payload_len) {
    uint8_t total = header_len + payload_len;     /* 8 bits: can only hold 0..255 */

    uint8_t *pkt = malloc(total);
    if (pkt == NULL) return NULL;

    memcpy(pkt, header, header_len);
    memcpy(pkt + header_len, payload, payload_len);   /* copies ALL of both */
    return pkt;
}
`;
      return { _n: (h + p) % 256, files: [csrc("packet.c", "The length calculation, the allocation and the copies.", src), text("request.log", "One call, as logged.", `[debug] build_packet(header_len=${h}, payload_len=${p})\n[debug] bytes the two copies will write: ${h + p}\n[debug] malloc(total) ... total = ?`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._n,
    hints: ["An 8-bit unsigned value holds 0 to 255. Anything larger wraps around: it keeps only the remainder after dividing by 256.", "Add the two lengths, then subtract 256."],
    explain: "Each length passed its own check, but their sum is over 255 and `uint8_t` keeps only the low 8 bits: the sum minus 256. `malloc` gets that small number, and the two `memcpy` calls still write the full amount, far past the allocation. Validating each input separately was not enough.\n\n**Defender's point:** check the *result* of size arithmetic, in a type wide enough to hold it (`size_t`), before allocating. Compilers offer `__builtin_add_overflow`, and `-fsanitize=integer` flags the truncation in testing.",
    solve: (env) => { const m = file(env, "request.log").match(/header_len=(\d+), payload_len=(\d+)/); return String((Number(m[1]) + Number(m[2])) % 256); } },

  /* ── Format strings ── */
  { id: "x-mem-format-spot", after: "mem-format", title: "Which Call Trusts the User", objective: "Five lines in this handler print something. One of them lets request input act as the format string. Submit its line number.",
    answerLabel: "Line number", answerPlaceholder: "a line number",
    workspace: { type: "files" },
    setup(ctx) {
      const bad = ctx.pick(["    fprintf(audit, reason);", "    printf(user);", "    syslog(LOG_WARNING, reason);"]);
      const calls = ctx.shuffle([bad, `    printf("%s\\n", ${bad === "    printf(user);" ? "reason" : "user"});`, '    fprintf(audit, "denied user=%s code=%d\\n", user, code);', "    printf(BANNER);", "    puts(reason);"]);
      const src = [...pad(ctx, "/* deny.c: reports a refused login */"), "#include <stdio.h>", "#include <syslog.h>", "", '#define BANNER "access denied\\n"      /* a constant, written by us */', "", "/* user and reason are copied from the HTTP request. */", "void report_denied(FILE *audit, const char *user, const char *reason, int code) {", ...calls, "}"].join("\n");
      return { _line: lineOf(src, bad.trim()), files: [csrc("deny.c", "Error reporting for a login service.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["In the printf family, the format string is the first argument (the second for `fprintf` and `syslog`). It must be a constant.", "`printf(BANNER)` is fine: BANNER is a literal defined in the file. `puts` has no format string at all."],
    explain: "Find the format argument of each call. Three are string literals (one through the `BANNER` macro), and `puts` takes no format. One call passes `user` or `reason`, which came from the request, in the format position. A `%x` or `%s` in that input would make the function read values off the stack, exactly as in the lesson's log.\n\n**Defender's point:** always write the format yourself: `printf(\"%s\", user)`. `-Wformat -Wformat-security` reports the non-literal format at compile time, so this bug class is cheap to eliminate.",
    solve: (env) => String(file(env, "deny.c").split("\n").findIndex((l) => /^\s+(printf\((user|reason)\)|(fprintf|syslog)\([A-Za-z_]+, (user|reason)\));/.test(l)) + 1) },

  /* ── Use after free / double free ── */
  { id: "x-mem-uaf-double", after: "mem-uaf", title: "Freed Twice", objective: "AddressSanitizer stopped this program for freeing the same block twice. Read the report and submit the source line number of the FIRST free.",
    answerLabel: "Line of the first free", answerPlaceholder: "a line number",
    workspace: { type: "files" },
    setup(ctx) {
      const src = [...pad(ctx, "/* job.c: runs one queued job */"), "#include <stdlib.h>", "#include <string.h>", "", "struct job {", "    char name[48];", "    int  retries;", "};", "", "int run_job(struct job *j) {", "    if (j->retries > 3) {", "        free(j);", "        return -1;", "    }", "    return execute(j);", "}", "", "void cleanup(struct job *j) {", "    log_done(j->name);", "    free(j);", "}", "", "int main(void) {", "    struct job *j = malloc(sizeof(struct job));", '    strcpy(j->name, "nightly-export");', `    j->retries = ${ctx.int(4, 9)};`, "", "    run_job(j);", "    cleanup(j);", "    return 0;", "}"].join("\n");
      const first = lineOf(src, "        free(j);"), second = src.split("\n").indexOf("    free(j);") + 1, pid = ctx.int(3000, 9000), addr = "0x6060000000" + ctx.pick(["20", "80", "e0"]);
      const asan = `=================================================================
==${pid}==ERROR: AddressSanitizer: attempting double-free on ${addr} in thread T0:
    #0 0x7f81d2cb4537 in __interceptor_free asan_malloc_linux.cpp:127
    #1 0x55d0c1a3f2b1 in cleanup /srv/app/job.c:${second}
    #2 0x55d0c1a3f33e in main /srv/app/job.c:${lineOf(src, "    cleanup(j);")}
    #3 0x7f81d2829d8f in __libc_start_call_main (/lib/x86_64-linux-gnu/libc.so.6+0x29d8f)

${addr} is located 0 bytes inside of 52-byte region
freed by thread T0 here:
    #0 0x7f81d2cb4537 in __interceptor_free asan_malloc_linux.cpp:127
    #1 0x55d0c1a3f25c in run_job /srv/app/job.c:${first}
    #2 0x55d0c1a3f332 in main /srv/app/job.c:${lineOf(src, "    run_job(j);")}
    #3 0x7f81d2829d8f in __libc_start_call_main (/lib/x86_64-linux-gnu/libc.so.6+0x29d8f)

previously allocated by thread T0 here:
    #0 0x7f81d2cb4887 in __interceptor_malloc asan_malloc_linux.cpp:145
    #1 0x55d0c1a3f2dd in main /srv/app/job.c:${lineOf(src, "malloc(sizeof")}

SUMMARY: AddressSanitizer: double-free asan_malloc_linux.cpp:127 in __interceptor_free
==${pid}==ABORTING
`;
      return { _line: first, files: [text("asan.txt", "What the program printed when it stopped under AddressSanitizer.", asan), csrc("job.c", "The source the report refers to.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["The report has three stack traces: where the error happened, where the block was *freed* before, and where it was allocated.", "The top trace is the second free. The one under `freed by thread T0 here:` is the first. Take the first line of it that names job.c."],
    explain: "An ASan report reads top to bottom as: what just went wrong (the second `free`, in `cleanup`), then `freed by … here:` (the earlier `free`, in `run_job`), then where the block was allocated. The first free is the `job.c` line in the middle trace. `run_job` frees the job on its error path, and `main` doesn't know, so `cleanup` frees it again.\n\n**Defender's point:** decide which function owns each allocation and free it in exactly one place. Setting the pointer to `NULL` after freeing makes a second `free` harmless, and running tests under ASan finds the paths you missed.",
    solve: (env) => file(env, "asan.txt").split("freed by thread T0 here:")[1].match(/job\.c:(\d+)/)[1] },

  /* ── Leaks ── */
  { id: "x-mem-leak-pair", after: "mem-leak", title: "Two Allocations, One Forgotten", objective: "This function allocates two blocks. Valgrind shows one of them leaking. Find the return statement that leaks it and submit its line number.",
    answerLabel: "Line number", answerPlaceholder: "a line number",
    workspace: { type: "files" },
    setup(ctx) {
      const variant = ctx.int(0, 1), blocks = ctx.int(9, 70);
      const src = [...pad(ctx, "/* convert.c: converts one uploaded image */"), "#include <stdlib.h>", "", "#define IN_MAX  8192", "#define OUT_MAX 16384", "", "int convert(int fd) {", "    char *in = malloc(IN_MAX);", "    if (in == NULL) {", "        return -1;", "    }", "", "    char *out = malloc(OUT_MAX);", "    if (out == NULL) {", ...(variant === 0 ? [] : ["        free(in);"]), "        return -2;", "    }", "", "    if (load(fd, in, IN_MAX) < 0) {", "        free(out);", ...(variant === 1 ? [] : ["        free(in);"]), "        return -3;", "    }", "", "    transform(in, out);", "    save(out);", "    free(out);", "    free(in);", "    return 0;", "}"].join("\n");
      const allocL = lineOf(src, "malloc(IN_MAX)"), bytes = (blocks * 8192).toLocaleString("en-US"), pid = ctx.int(2000, 9000);
      const vg = `==${pid}== Memcheck, a memory error detector
==${pid}== Command: ./convertd --queue uploads
==${pid}==
==${pid}== HEAP SUMMARY:
==${pid}==     in use at exit: ${bytes} bytes in ${blocks} blocks
==${pid}==
==${pid}== ${bytes} bytes in ${blocks} blocks are definitely lost in loss record 1 of 1
==${pid}==    at 0x4848899: malloc (vg_replace_malloc.c:381)
==${pid}==    by 0x109276: convert (convert.c:${allocL})
==${pid}==    by 0x1093C4: main (convert.c:${allocL + 52})
==${pid}==
==${pid}== LEAK SUMMARY:
==${pid}==    definitely lost: ${bytes} bytes in ${blocks} blocks
==${pid}==    indirectly lost: 0 bytes in 0 blocks
==${pid}== ERROR SUMMARY: 1 errors from 1 contexts
`;
      return { _line: lineOf(src, variant === 0 ? "return -2;" : "return -3;"), files: [text("valgrind.txt", `Leak report after a test run in which ${blocks} conversions failed.`, vg), csrc("convert.c", "The conversion function. Follow every way out of it.", src)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._line,
    hints: ["Valgrind names the line where the lost blocks were *allocated*. That tells you which pointer leaks: `in` or `out`.", "For each `return`, list which of the two pointers are live at that point and whether each has been freed.", "The first `return -1` is fine: nothing was allocated yet."],
    explain: "The report's allocation line is the `malloc(IN_MAX)`, so the leaked pointer is `in`. Now check each exit: `return -1` happens before anything is allocated; the success path frees both. Of the two error paths in between, one frees `in` and the other forgets it. That `return` is the leak.\n\n**Defender's point:** functions with several allocations and several exits leak easily. The usual C fix is a single cleanup block at the end (`goto cleanup;`) that frees everything, so each early exit can't forget one. Run error paths under Valgrind or LeakSanitizer, because the happy path never shows this.",
    solve: (env) => { const ls = file(env, "convert.c").split("\n"); for (const r of ["return -2;", "return -3;"]) { const i = ls.findIndex((l) => l.includes(r)); if (!ls.slice(i - 2, i).some((l) => l.includes("free(in);"))) return String(i + 1); } return ""; } },
];
