"""Step 2 of the test: run every generated program.

A buggy copy must not print its flag; a fixed copy must print exactly the flag
the site expects. Needs python3 and gcc.   python3 tests/run.py
"""
import json, subprocess, sys, os

OUT = os.path.join(os.path.dirname(__file__), ".out")
cases = json.load(open(os.path.join(OUT, "expected.json")))
bad = 0

def run(case, kind):
    d = os.path.join(OUT, str(case["seed"]), case["id"], kind)
    src = os.path.join(d, case["file"])
    if case["lang"] == "c":
        exe = os.path.join(d, "prog")
        cc = subprocess.run(["gcc", "-g", "-O0", "-w", "-o", exe, src], capture_output=True, text=True)
        if cc.returncode:
            return "COMPILE ERROR " + cc.stderr
        cmd = [exe]
    else:
        cmd = [sys.executable, src]
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        return p.stdout + p.stderr
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

for c in cases:
    fixed = run(c, "fixed")
    if c["flag"] not in fixed:
        bad += 1
        print("FAIL fixed  %s seed=%s: %s" % (c["id"], c["seed"], fixed.strip()[-200:]))
    if c["hasBug"]:
        buggy = run(c, "buggy")
        if "Flag:" in buggy:
            bad += 1
            print("FAIL buggy  %s seed=%s printed a flag" % (c["id"], c["seed"]))
print("%d cases, %d failures" % (len(cases), bad))
sys.exit(1 if bad else 0)
