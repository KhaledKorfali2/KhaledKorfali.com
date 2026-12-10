// Practice for the Assembly & Reverse Engineering track. See ./index.js for the format.
// Listings follow gcc -O0 / objdump output. Analysis only: read the disassembly and predict behaviour.
import { norm } from "../flags.js";

const asm = (name, note, data) => ({ name, kind: "code", label: "ASM", note, data });
const text = (name, note, data) => ({ name, kind: "text", note, data });
const file = (env, name) => env.files.find((f) => f.name === name).data;
const hx = (n) => "0x" + n.toString(16);
const hexOf = (s, re) => parseInt(s.match(re)[1], 16);
const name = (input) => norm.text(input).replace(/[<>()]/g, "").trim();

/** One gcc -O0 function that reads into a stack buffer: read(0, buf, n). */
const reader = (addr, fn, frame, buf, n, canary) => {
  let a = addr;
  const out = [`${a.toString(16).padStart(16, "0")} <${fn}>:`];
  const ins = (len, t) => { out.push(`  ${a.toString(16)}:\t${t}`); a += len; };
  ins(1, "push   rbp"); ins(3, "mov    rbp,rsp"); ins(4, `sub    rsp,${hx(frame)}`);
  if (canary) { ins(9, "mov    rax,QWORD PTR fs:0x28"); ins(4, "mov    QWORD PTR [rbp-0x8],rax"); ins(2, "xor    eax,eax"); }
  ins(4, `lea    rax,[rbp-${hx(buf)}]`); ins(5, `mov    edx,${hx(n)}`); ins(3, "mov    rsi,rax"); ins(5, "mov    edi,0x0"); ins(5, "call   401050 <read@plt>");
  if (canary) { ins(4, "mov    rax,QWORD PTR [rbp-0x8]"); ins(9, "sub    rax,QWORD PTR fs:0x28"); ins(2, `je     ${(a + 7).toString(16)} <${fn}+${hx(a + 7 - addr)}>`); ins(5, "call   401040 <__stack_chk_fail@plt>"); } else ins(1, "nop");
  ins(1, "leave"); ins(1, "ret");
  return out.join("\n");
};
const functions = (listing) => listing.split("\n\n").map((b) => ({ fn: b.match(/<(\w+)>:/)[1], body: b }));

export default [
  /* ── Registers ── */
  { id: "x-asm-reg-seven", after: "asm-registers", title: "Multiply Without a Multiply", objective: "Trace the short x86-64 function and submit the value left in eax when it returns.",
    answerLabel: "Value in eax", answerPlaceholder: "decimal or 0x hex",
    workspace: { type: "files" },
    setup(ctx) {
      const a = ctx.int(0x11, 0x3f), b = ctx.int(0x5, 0x2f);
      return { _v: a * 7 + b, files: [asm("scale.s", "objdump output, Intel syntax.", `0000000000401106 <scale>:\n  401106:\tmov    ecx,${hx(a)}\n  40110b:\tmov    eax,ecx\n  40110d:\tshl    eax,0x3\n  401110:\tsub    eax,ecx\n  401112:\tadd    eax,${hx(b)}\n  401115:\tret\n`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["Keep two columns, eax and ecx. `mov eax,ecx` copies; ecx keeps its value.", "`shl eax,0x3` shifts left three bits, which multiplies by 8. Then one copy of the original is subtracted."],
    explain: "`ecx` holds the starting value throughout. `eax` gets a copy, is shifted left by 3 (× 8), and then has `ecx` subtracted, leaving the original × 7. The last `add` puts a constant on top. Convert the hex constants to decimal before you start.\n\n**Defender's point:** compilers turn multiplication by constants into shifts and adds because they are faster. Recognising `shl` then `sub` as \"times 7\" is the kind of pattern that makes disassembly readable when you are triaging an unknown binary.",
    solve: (env) => { const s = file(env, "scale.s"); return String(hexOf(s, /mov    ecx,0x([0-9a-f]+)/) * 7 + hexOf(s, /add    eax,0x([0-9a-f]+)/)); } },
  { id: "x-asm-reg-swap", after: "asm-registers", title: "Three Moves and a Subtraction", objective: "Trace the function and submit the value left in eax when it returns.",
    answerLabel: "Value in eax", answerPlaceholder: "decimal or 0x hex",
    workspace: { type: "files" },
    setup(ctx) {
      const a = ctx.int(0x8, 0x2f), b = a + ctx.int(0x6, 0x40);
      return { _v: (b - a) * 2, files: [asm("swap.s", "objdump output, Intel syntax.", `0000000000401106 <swap_sub>:\n  401106:\tmov    eax,${hx(a)}\n  40110b:\tmov    ecx,${hx(b)}\n  401110:\tmov    edx,eax\n  401112:\tmov    eax,ecx\n  401114:\tmov    ecx,edx\n  401116:\tsub    eax,ecx\n  401118:\tshl    eax,0x1\n  40111a:\txor    edx,edx\n  40111c:\tret\n`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["Three columns this time: eax, ecx, edx. The three `mov`s in the middle swap eax and ecx, using edx as a spare.", "After the swap, `sub eax,ecx` is (second constant − first constant). `shl eax,0x1` doubles it."],
    explain: "The three middle `mov`s swap `eax` and `ecx` through `edx`. After the swap `eax` holds the second constant and `ecx` the first, so `sub eax,ecx` leaves their difference and `shl eax,0x1` doubles it. The final `xor edx,edx` only clears `edx`.\n\n**Defender's point:** in Intel syntax the destination is always first. Most tracing mistakes are a `mov` or `sub` read in the wrong direction, so say each line aloud as \"destination gets…\".",
    solve: (env) => { const s = file(env, "swap.s"); return String((hexOf(s, /mov    ecx,0x([0-9a-f]+)/) - hexOf(s, /mov    eax,0x([0-9a-f]+)/)) * 2); } },

  /* ── AT&T ── */
  { id: "x-asm-att-locals", after: "asm-att", title: "Backwards, With Locals", objective: "This listing uses AT&T syntax and keeps its values in local variables. Trace it and submit the value left in eax.",
    answerLabel: "Value in eax", answerPlaceholder: "decimal or 0x hex",
    workspace: { type: "files" },
    setup(ctx) {
      const a = ctx.int(0x5, 0x2f), b = a + ctx.int(0x4, 0x50), c = ctx.int(0x2, 0x3f);
      return { _v: b - a + c, files: [asm("delta.s", "objdump output in its default AT&T syntax.", `0000000000401106 <delta>:\n  401106:\tpush   %rbp\n  401107:\tmov    %rsp,%rbp\n  40110a:\tmovl   $${hx(a)},-0x4(%rbp)\n  401111:\tmovl   $${hx(b)},-0x8(%rbp)\n  401118:\tmovl   -0x8(%rbp),%edx\n  40111b:\tmovl   -0x4(%rbp),%eax\n  40111e:\tsubl   %eax,%edx\n  401120:\tmovl   %edx,%eax\n  401122:\taddl   $${hx(c)},%eax\n  401125:\tpop    %rbp\n  401126:\tret\n`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["In AT&T the LAST operand is the destination. `-0x4(%rbp)` and `-0x8(%rbp)` are two local variables.", "`subl %eax,%edx` means edx = edx − eax. Then edx is copied into eax."],
    explain: "Two constants are stored in locals, then loaded: `edx` gets the one at `-0x8`, `eax` the one at `-0x4`. `subl %eax,%edx` is `edx = edx − eax` (destination last), that result is copied to `eax`, and a constant is added. Read in Intel order by mistake and you get a negative number.\n\n**Defender's point:** Linux tools (`objdump`, `gdb`) print AT&T by default and most write-ups use Intel. Check which one you are looking at before trusting a trace; `%` and `$` signs mean AT&T.",
    solve: (env) => { const s = file(env, "delta.s"); return String(hexOf(s, /\$0x([0-9a-f]+),-0x8/) - hexOf(s, /\$0x([0-9a-f]+),-0x4/) + hexOf(s, /addl   \$0x([0-9a-f]+)/)); } },
  { id: "x-asm-att-match", after: "asm-att", title: "Same Instruction, Other Dialect", objective: "One AT&T instruction and four Intel candidates. Submit the letter of the Intel line that means exactly the same thing.",
    answerLabel: "Letter", answerPlaceholder: "A, B, C or D",
    workspace: { type: "files" },
    setup(ctx) {
      const k = ctx.int(0x11, 0x7f), off = ctx.pick([0x4, 0x8, 0xc, 0x10, 0x14]), reg = ctx.pick(["eax", "ecx", "edx"]);
      const opts = ctx.shuffle([[`sub    ${reg},DWORD PTR [rbp-${hx(off)}]`, true], [`sub    DWORD PTR [rbp-${hx(off)}],${reg}`, false], [`sub    ${reg},[rbp+${hx(off)}]`, false], [`sub    ${reg},${hx(off)}`, false]]);
      return { _l: "abcd"[opts.findIndex((o) => o[1])], files: [text("dialects.txt", "Pick the Intel line that does what the AT&T line does.", `AT&T:\n    movl   $${hx(k)},%${reg}\n    subl   -${hx(off)}(%rbp),%${reg}        <- this one\n\nIntel candidates:\n${opts.map((o, i) => `    ${"ABCD"[i]}   ${o[0]}`).join("\n")}\n`)] };
    },
    check: (input, ctx, env) => norm.text(input).replace(/^(line|option)\s*/, "").replace(/[^a-z0-9]/g, "") === env._l,
    hints: ["In AT&T the destination is last; in Intel it is first. Which operand is being changed?", "`-0x8(%rbp)` in AT&T is `[rbp-0x8]` in Intel: memory 8 bytes *below* rbp. The `l` suffix becomes `DWORD PTR`."],
    explain: "The AT&T line subtracts the local variable from the register and stores the result in the register (the last operand). In Intel the destination moves to the front and the memory operand is written `DWORD PTR [rbp-…]`. The wrong candidates each change one thing: the direction, the sign of the offset, or memory into a plain constant.\n\n**Defender's point:** being able to convert in your head matters because tools disagree. `objdump -M intel` and gdb's `set disassembly-flavor intel` switch dialect if you prefer one.",
    solve: (env) => { const s = file(env, "dialects.txt"), m = s.match(/subl   -(0x[0-9a-f]+)\(%rbp\),%(\w+)/); return s.split("\n").find((l) => l.includes(`sub    ${m[2]},DWORD PTR [rbp-${m[1]}]`)).trim()[0]; } },

  /* ── Frames ── */
  { id: "x-asm-frame-inner", after: "asm-frame", title: "The Buffer Isn't at the Bottom", objective: "This function reads a line into a stack buffer with gets(). The frame holds other locals too. Submit how many bytes lie between the start of the buffer and the saved rbp, in decimal.",
    answerLabel: "Bytes from buffer start to saved rbp", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const B = ctx.pick([0x20, 0x30, 0x40, 0x50, 0x60]), F = B + ctx.pick([0x10, 0x20, 0x30]);
      return { _n: B, files: [asm("read_line.s", "Disassembly from a stripped binary, Intel syntax.", `0000000000401176 <read_line>:\n  401176:\tpush   rbp\n  401177:\tmov    rbp,rsp\n  40117a:\tsub    rsp,${hx(F)}\n  401181:\tmov    DWORD PTR [rbp-${hx(F - 4)}],edi\n  401187:\tmov    DWORD PTR [rbp-0x4],0x0\n  40118e:\tlea    rax,[rbp-${hx(B)}]\n  401192:\tmov    rdi,rax\n  401195:\tmov    eax,0x0\n  40119a:\tcall   401060 <gets@plt>\n  40119f:\tmov    eax,DWORD PTR [rbp-0x4]\n  4011a2:\tleave\n  4011a3:\tret\n`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._n,
    hints: ["`sub rsp,…` is the size of the whole frame, which is not the question.", "The buffer's address is whatever is loaded into `rdi` just before the call to gets. Find the `lea`."],
    explain: "`sub rsp` reserves the whole frame, including other locals, so it is a decoy here. The buffer is the address passed to `gets`: `lea rax,[rbp-…]` followed by `mov rdi,rax`. That offset is the distance from the buffer's first byte up to the saved `rbp`. Note the local at `[rbp-0x4]`: it lies inside that distance, above the buffer.\n\n**Defender's point:** this is how an auditor sizes a stack buffer without source. Anything that writes more than that many bytes has left the function's own storage. `gets` has no limit at all, which is why it was removed from the C standard.",
    solve: (env) => String(hexOf(file(env, "read_line.s"), /lea    rax,\[rbp-0x([0-9a-f]+)\]/)) },

  /* ── Calls ── */
  { id: "x-asm-calls-three", after: "asm-calls", title: "Three Readers, One Too Greedy", objective: "Three functions each call read() into a stack buffer. In one of them the size passed to read() is larger than the space between the buffer and the saved rbp. Submit that function's name.",
    answerLabel: "Function name", answerPlaceholder: "e.g. read_title",
    workspace: { type: "files" },
    setup(ctx) {
      const fns = ctx.shuffle(["read_title", "read_body", "read_tag", "read_note", "read_key"]).slice(0, 3), bad = ctx.int(0, 2);
      const blocks = fns.map((fn, i) => { const B = ctx.pick([0x20, 0x40, 0x60, 0x80]); return reader(0x401196 + i * 0x40, fn, B, B, i === bad ? B * ctx.pick([2, 4]) : ctx.pick([B, B - 1, B / 2]), false); });
      return { _fn: fns[bad], files: [asm("readers.s", "Three input functions from one service. Intel syntax; read(fd, buf, count) takes its arguments in edi, rsi, edx.", blocks.join("\n\n") + "\n")] };
    },
    check: (input, ctx, env) => name(input) === env._fn,
    hints: ["For each function note two numbers: the buffer offset in the `lea rax,[rbp-…]`, and the count in `mov edx,…`.", "The third argument travels in `edx`. Compare it with the buffer offset, both in hex."],
    explain: "`read(fd, buf, count)` gets `count` in `edx` (third argument) and the buffer address in `rsi` (second), which came from `lea rax,[rbp-…]`. In two functions the count is no larger than that offset. In one it is several times bigger, so `read` can write well past the saved `rbp` and the return address.\n\n**Defender's point:** `read` is a *bounded* call, and it is still a bug when the bound is wrong. The size must come from the destination (`sizeof buf`), not from a constant someone typed.",
    solve: (env) => functions(file(env, "readers.s").trim()).find((f) => hexOf(f.body, /mov    edx,0x([0-9a-f]+)/) > hexOf(f.body, /lea    rax,\[rbp-0x([0-9a-f]+)\]/)).fn },
  { id: "x-asm-calls-third", after: "asm-calls", title: "What Was the Third Argument", objective: "Just before a call to memcpy(dst, src, n), several values are set up. Submit the value of n that memcpy receives, in decimal.",
    answerLabel: "n", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const n = ctx.int(0x41, 0x3ff), junk = ctx.int(0x41, 0x3ff);
      const lines = [[10, `mov    DWORD PTR [rbp-0x98],${hx(junk)}`], ...ctx.shuffle([[5, `mov    edx,${hx(n)}`], [7, "lea    rsi,[rbp-0x90]"], [4, "lea    rdi,[rbp-0x40]"]]), [5, "call   401070 <memcpy@plt>"], [6, "mov    eax,DWORD PTR [rbp-0x98]"]];
      let a = 0x4011b9;
      return { _v: n, files: [asm("copy.s", "A fragment around one call. System V calling convention, Intel syntax.", lines.map(([len, t]) => { const l = `  ${a.toString(16)}:\t${t}`; a += len; return l; }).join("\n") + "\n")] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["Argument order on x86-64 Linux: rdi, rsi, rdx. The order the instructions appear in doesn't matter.", "The third argument is in `edx` (the low half of rdx). The other constant is written to a local variable, not to an argument register."],
    explain: "Arguments go in `rdi`, `rsi`, `rdx`, in that order, no matter which instruction comes first in the listing. `memcpy` takes three, so `n` is whatever is in `edx`. The other constant is stored into a local at `[rbp-0x98]` and has nothing to do with the call.\n\n**Defender's point:** in this fragment the destination sits at `rbp-0x40`, 64 bytes below the saved `rbp`. Compare that with the `n` you found: this is how you confirm from a binary alone whether a copy fits.",
    solve: (env) => String(hexOf(file(env, "copy.s"), /mov    edx,0x([0-9a-f]+)/)) },

  /* ── Branches ── */
  { id: "x-asm-branch-sub", after: "asm-branch", title: "The Check, Inverted", objective: "Another PIN check from a binary. The argument arrives in edi. Work out the PIN for which the function returns 1 and submit it in decimal.",
    answerLabel: "PIN", answerPlaceholder: "a decimal number",
    workspace: { type: "files" },
    setup(ctx) {
      const sub = ctx.int(0x21, 0xff), k = ctx.int(0x300, 0x7ff0);
      return { _v: k + sub, files: [asm("verify.s", "A PIN check from a kiosk application. Intel syntax.", `0000000000401106 <verify>:\n  401106:\tpush   rbp\n  401107:\tmov    rbp,rsp\n  40110a:\tmov    DWORD PTR [rbp-0x14],edi\n  40110d:\tmov    eax,DWORD PTR [rbp-0x14]\n  401110:\tsub    eax,${hx(sub)}\n  401115:\tcmp    eax,${hx(k)}\n  40111a:\tjne    401123 <verify+0x1d>\n  40111c:\tmov    eax,0x1\n  401121:\tjmp    401128 <verify+0x22>\n  401123:\tmov    eax,0x0\n  401128:\tpop    rbp\n  401129:\tret\n`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["This time the jump is `jne`, and it goes to the code that returns 0. Returning 1 means the jump is NOT taken.", "So (PIN − first constant) must equal the second constant. Add them."],
    explain: "The PIN has a constant subtracted, then is compared with another constant. `jne` jumps to the failure code, so success is the fall-through case: the two must be equal. PIN − a = b, so PIN = a + b (add the hex values, then convert).\n\n**Defender's point:** a secret compared inside a program the user holds is not a secret; anyone can read the comparison. Checks like this belong on a server, against a salted hash, with rate limiting.",
    solve: (env) => { const s = file(env, "verify.s"); return String(hexOf(s, /sub    eax,0x([0-9a-f]+)/) + hexOf(s, /cmp    eax,0x([0-9a-f]+)/)); } },
  { id: "x-asm-branch-min", after: "asm-branch", title: "The Lowest Level That Passes", objective: "This function decides whether a clearance level may open a door. The level arrives in edi. Submit the smallest level for which it returns 1.",
    answerLabel: "Smallest passing level", answerPlaceholder: "a decimal number",
    workspace: { type: "files" },
    setup(ctx) {
      const k = ctx.int(0x12, 0xfe), strict = ctx.rng() > 0.5;
      return { _v: strict ? k + 1 : k, files: [asm("may_open.s", "An access check from door-controller firmware. Intel syntax.", `0000000000401106 <may_open>:\n  401106:\tpush   rbp\n  401107:\tmov    rbp,rsp\n  40110a:\tmov    DWORD PTR [rbp-0x4],edi\n  40110d:\tcmp    DWORD PTR [rbp-0x4],${hx(k)}\n  401111:\t${strict ? "jle" : "jl "}    40111a <may_open+0x14>\n  401113:\tmov    eax,0x1\n  401118:\tjmp    40111f <may_open+0x19>\n  40111a:\tmov    eax,0x0\n  40111f:\tpop    rbp\n  401120:\tret\n`)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["The jump goes to the code that returns 0. Is it `jl` (less than) or `jle` (less than or equal)?", "If the jump is taken when level <= K, the smallest level that falls through is K + 1. With `jl`, K itself passes."],
    explain: "`cmp level, K` followed by a jump to the \"return 0\" code. With `jl` the jump is taken for levels below K, so K itself passes. With `jle` it is also taken when they are equal, so the smallest passing level is K + 1. Convert K from hex first.\n\n**Defender's point:** `jl`/`jle` are *signed* comparisons. That suits a small clearance level, but the same instruction guarding a length would treat a huge unsigned value as negative and wave it through, which is how many length checks are bypassed.",
    solve: (env) => { const s = file(env, "may_open.s"); return String(hexOf(s, /cmp    DWORD PTR \[rbp-0x4\],0x([0-9a-f]+)/) + (/\tjle/.test(s) ? 1 : 0)); } },

  /* ── Loops ── */
  { id: "x-asm-loop-local", after: "asm-loop", title: "The Key Is in a Local", objective: "Another decoding loop from a suspicious binary. Find the single-byte key, decode the data and submit the flag.",
    workspace: { type: "files" },
    setup(ctx) {
      const key = ctx.pick([0x13, 0x29, 0x37, 0x4b, 0x5e, 0x6d, 0x72, 0x95, 0xa3, 0xc6]), decoy = ctx.flag.length;
      const enc = [...ctx.flag].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, "0")), rows = [];
      for (let i = 0; i < enc.length; i += 16) rows.push(` ${(0x404060 + i).toString(16)}  ${enc.slice(i, i + 16).join(" ")}`);
      const listing = `0000000000401136 <unmask>:\n  401136:\tpush   rbp\n  401137:\tmov    rbp,rsp\n  40113a:\tmov    QWORD PTR [rbp-0x18],rdi\n  40113e:\tmov    BYTE PTR [rbp-0x5],${hx(key)}\n  401142:\tmov    DWORD PTR [rbp-0x4],0x0\n  401149:\tjmp    401167 <unmask+0x31>\n  40114b:\tmov    eax,DWORD PTR [rbp-0x4]\n  40114e:\tmovsxd rdx,eax\n  401151:\tmov    rax,QWORD PTR [rbp-0x18]\n  401155:\tadd    rax,rdx\n  401158:\tmovzx  edx,BYTE PTR [rax]\n  40115b:\tmovzx  ecx,BYTE PTR [rbp-0x5]\n  40115f:\txor    edx,ecx\n  401161:\tmov    BYTE PTR [rax],dl\n  401163:\tadd    DWORD PTR [rbp-0x4],0x1\n  401167:\tcmp    DWORD PTR [rbp-0x4],${hx(decoy)}\n  40116b:\tjl     40114b <unmask+0x15>\n  40116d:\tpop    rbp\n  40116e:\tret\n`;
      return { files: [asm("unmask.s", "The decoding function. Intel syntax.", listing), text("data.txt", "The scrambled bytes the function is called on (address, then hex).", rows.join("\n"))] };
    },
    hints: ["The `xor` in the loop body uses a register this time. Trace back: where was that register loaded from?", "`movzx ecx,BYTE PTR [rbp-0x5]` loads a local. Near the top, one instruction stores a constant into that same local. That is the key.", "The constant in the `cmp` is the loop's length, not the key."],
    explain: "The body XORs each byte with `ecx`, and `ecx` is loaded from the local at `[rbp-0x5]`. That local is set once, near the top: `mov BYTE PTR [rbp-0x5], 0x..`. That constant is the key. The other constant, in the `cmp` before the backward `jl`, is only how many bytes the loop processes. XOR the bytes in `data.txt` with the key in the Toolkit.\n\n**Defender's point:** when a constant isn't sitting next to the operation, follow the data backwards from the instruction that uses it. Malware authors move keys into variables and arguments precisely so that a glance at the loop body doesn't show them.",
    solve: (env) => { const key = hexOf(file(env, "unmask.s"), /BYTE PTR \[rbp-0x5\],0x([0-9a-f]+)/); return file(env, "data.txt").split("\n").flatMap((l) => l.trim().split(/\s+/).slice(1)).map((b) => String.fromCharCode(parseInt(b, 16) ^ key)).join(""); } },

  /* ── Canaries ── */
  { id: "x-asm-canary-fn", after: "asm-canary", title: "Which Function Has No Guard", objective: "Three functions from one binary each read into a stack buffer. Two are protected by a stack canary. Submit the name of the one that is not.",
    answerLabel: "Function name", answerPlaceholder: "e.g. load_cfg",
    workspace: { type: "files" },
    setup(ctx) {
      const fns = ctx.shuffle(["load_cfg", "recv_cmd", "parse_hdr", "get_token", "read_reply"]).slice(0, 3), bad = ctx.int(0, 2);
      const blocks = fns.map((fn, i) => { const B = ctx.pick([0x30, 0x50, 0x70]); return reader(0x401196 + i * 0x60, fn, B, B, ctx.pick([0x100, 0x200, 0x400]), i !== bad); });
      return { _fn: fns[bad], files: [asm("handlers.s", "Three functions from a network daemon. Intel syntax.", blocks.join("\n\n") + "\n")] };
    },
    check: (input, ctx, env) => name(input) === env._fn,
    hints: ["A protected function loads the canary from `fs:0x28` at the start and stores it on the stack.", "Before returning, it compares the stored copy and calls `__stack_chk_fail` if it changed. One function does neither."],
    explain: "Two functions begin with `mov rax,QWORD PTR fs:0x28` and store that value at `[rbp-0x8]`, then check it before `leave` and call `__stack_chk_fail` on a mismatch. The third goes straight from the prologue to the `read` and straight from the call to `leave; ret`. All three read far more than their buffers hold, so the unguarded one can have its return address overwritten with nothing to notice.\n\n**Defender's point:** build everything with `-fstack-protector-strong` and verify with `checksec`. A canary turns a silent hijack into a crash, but the real fix is still to pass `read` the buffer's true size.",
    solve: (env) => functions(file(env, "handlers.s").trim()).find((f) => !/fs:0x28/.test(f.body)).fn },

  /* ── ARM ── */
  { id: "x-asm-arm-mix", after: "asm-arm", title: "ARM, a Little Further", objective: "This AArch64 code calls mix(a, b). Trace it and submit the value returned in w0.",
    answerLabel: "Value in w0", answerPlaceholder: "decimal or 0x hex",
    workspace: { type: "files" },
    setup(ctx) {
      const a = ctx.int(0x11, 0x3f), b = ctx.int(0x5, 0x2f), c = ctx.int(0x3, 0x1f);
      const listing = `0000000000400580 <mix>:\n  400580:\tsub\tsp, sp, #0x10\n  400584:\tstr\tw0, [sp, #12]\n  400588:\tstr\tw1, [sp, #8]\n  40058c:\tldr\tw1, [sp, #12]\n  400590:\tldr\tw0, [sp, #8]\n  400594:\tadd\tw0, w1, w0\n  400598:\tlsl\tw0, w0, #2\n  40059c:\tsub\tw0, w0, #${hx(c)}\n  4005a0:\tadd\tsp, sp, #0x10\n  4005a4:\tret\n\n00000000004005a8 <main>:\n  4005a8:\tstp\tx29, x30, [sp, #-16]!\n  4005ac:\tmov\tx29, sp\n  4005b0:\tmov\tw1, #${hx(b)}\n  4005b4:\tmov\tw0, #${hx(a)}\n  4005b8:\tbl\t400580 <mix>\n  4005bc:\tldp\tx29, x30, [sp], #16\n  4005c0:\tret\n`;
      return { _v: (a + b) * 4 - c, files: [asm("mix.s", "AArch64 disassembly from a camera firmware image.", listing)] };
    },
    check: (input, ctx, env) => norm.num(input) === env._v,
    hints: ["Start in main: the two `mov`s before `bl` set w0 (first argument) and w1 (second).", "ARM instructions name the destination first, then two sources. `lsl w0, w0, #2` multiplies by 4; `sub w0, w0, #…` subtracts a constant."],
    explain: "`main` puts the arguments in `w0` and `w1` and branches with `bl`. `mix` stores both, loads them back, adds them, shifts left by 2 (× 4) and subtracts a constant; the result is in `w0` at `ret`. Three-operand form means the destination is written first and the sources are left alone.\n\n**Defender's point:** routers, cameras and phones run ARM, and their firmware is where a lot of unpatched code lives. The skills transfer directly: same bug classes, same mitigations, different register names.",
    solve: (env) => { const s = file(env, "mix.s"); return String((hexOf(s, /mov\tw0, #0x([0-9a-f]+)/) + hexOf(s, /mov\tw1, #0x([0-9a-f]+)/)) * 4 - hexOf(s, /sub\tw0, w0, #0x([0-9a-f]+)/)); } },
];
