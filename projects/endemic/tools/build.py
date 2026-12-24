#!/usr/bin/env python3
"""Build ../data.js for Endemic from prompts.txt.

For every answer it looks up the English Wikipedia article (following
redirects), keeps a one-sentence summary, and fetches two measures of how well
known the subject is: the last sixty days of pageviews, and the number of
language editions that have the article. Within each prompt the answers are
ranked by a blend of the two, from the common answers down to the rare ones.

Network results are cached in cache.json, so a rebuild after a small edit only
fetches what is new. Run with --offline to forbid network access, or --refresh
to throw the cache away. Uses only the Python standard library.
"""
import json, math, re, sys, time, unicodedata, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
SRC, CACHE, OUT = HERE / "prompts.txt", HERE / "cache.json", HERE.parent / "data.js"
UA = "endemic-build/1.0 (static trivia game data build; python-urllib)"
VIEW_DAYS = 60
MIN_ANSWERS = 12
# Share of a prompt's answers in each tier, from most-read to least-read.
# One answer per prompt is the Holotype, on top of these.
TIERS = [("cosmopolitan", 0.20), ("widespread", 0.25), ("regional", 0.25), ("rare", 0.18), ("endemic", 0.12)]


def norm(s):
    s = unicodedata.normalize("NFKD", s.replace("ʻ", "").replace("ß", "ss"))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower().replace("&", "and")
    return re.sub(r"[^a-z0-9]", "", s)


DROP = {"al", "el", "ul", "the", "of", "surah", "sura", "surat", "imam", "sheikh", "shaykh"}
SUN = {"ar", "as", "an", "at", "az", "ad", "ash", "adh", "ath"}
SWAPS = [("ch", "sh"), ("ph", "f"), ("ou", "u"), ("oo", "u"), ("ee", "i"), ("ei", "ai"), ("ey", "ai"), ("ay", "ai"),
         ("e", "a"), ("o", "u"), ("y", "i"), ("q", "k"), ("c", "k"), ("dh", "d")]


def fold(s):
    """A loose key for transliterated Arabic. script.js has the same function; keep them in step."""
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r"[’'`ʿʾʻʽ‘]", "", s)
    toks = [t for t in re.split(r"[^a-z0-9]+", s) if t]
    out = []
    for i, t in enumerate(toks):
        if t in DROP: continue
        if t in SUN and i + 1 < len(toks) and toks[i + 1].startswith(t[1:]): continue
        if t in ("ibn", "bin", "ben", "b"): t = "bn"
        elif t in ("bint", "binti", "bent"): t = "bnt"
        elif t in ("abu", "abou", "abi", "aba", "abo"): t = "abu"
        elif t in ("abdullah", "abdallah", "abdillah", "abdollah", "abdulla"): t = "abdallah"
        else:
            m = re.match(r"^abd[aeu]([lrsndtz])(.*)$", t)
            if m:
                rest = m.group(2)
                t = "abd" + (rest if (m.group(1) == "l" or rest[:1] == m.group(1)) else m.group(1) + rest)
            elif len(t) > 3 and (t.endswith("ah") or t.endswith("eh")):
                t = t[:-1]
        out.append(t)
    k = "".join(out)
    for a, b in SWAPS: k = k.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", k)


def parse():
    packs, topics, prompts, cur, topic = [], [], [], None, None
    for n, raw in enumerate(SRC.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or (line.startswith("#") and not line.startswith("##")):
            continue
        if line.startswith("==="):
            packs.append(line[3:].strip()); continue
        if line.startswith("##"):
            topic = len(topics); topics.append(dict(n=line[2:].strip(), pack=len(packs) - 1)); continue
        if line.startswith("?"):
            pid, text = [p.strip() for p in line[1:].split("|", 1)]
            cur = dict(id=pid, topic=topic, text=text, answers=[], traps=[], strip=[], lastname=False, translit=False,
                       number=None, expect=[], min=MIN_ANSWERS, line=n)
            prompts.append(cur); continue
        if cur is None:
            sys.exit(f"line {n}: answer before any prompt")
        if line.startswith("@strip"):
            cur["strip"] = line.split()[1:]; continue
        if line.startswith("@lastname"):
            cur["lastname"] = True; continue
        if line.startswith("@translit"):
            cur["translit"] = True; continue
        if line.startswith("@number"):
            cur["number"] = line.split(None, 1)[1]; continue
        if line.startswith("@expect"):
            cur["expect"] = line.split()[1:]; continue
        if line.startswith("@min"):
            cur["min"] = int(line.split()[1]); continue
        if line.startswith("x "):
            names, why = line[2:].rsplit(" : ", 1)
            cur["traps"].append(dict(names=[p.strip() for p in names.split("|")], why=why.strip())); continue
        pick, common = line.startswith("*"), line.startswith("+")
        line, _, note = line.lstrip("*+").partition(" ~ ")
        parts = [p.strip() for p in line.split("|")]
        head = parts[0]
        name, title = [p.strip() for p in head.split(" = ", 1)] if " = " in head else (head, head)
        cur["answers"].append(dict(name=name, title=title, aliases=parts[1:], pick=pick, common=common, note=note.strip(), line=n))
    return packs, topics, prompts


def get(url):
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            wait = int(e.headers.get("Retry-After") or 0) or 5 + attempt * 10
            print(f"\n  HTTP {e.code}, waiting {wait}s", flush=True); time.sleep(min(wait, 120))
        except Exception as e:
            print(f"\n  {e}, retrying", flush=True); time.sleep(5 + attempt * 10)
    sys.exit("network failed: " + url)


def fetch_pages(titles, cache):
    """Resolve titles (following redirects) and store extract + flags."""
    for i in range(0, len(titles), 20):
        chunk = titles[i:i + 20]
        q = urllib.parse.urlencode(dict(action="query", format="json", formatversion=2, redirects=1,
                                        prop="extracts|pageprops", exintro=1, explaintext=1, exlimit=20,
                                        ppprop="disambiguation", titles="|".join(chunk)))
        d = get("https://en.wikipedia.org/w/api.php?" + q)["query"]
        hop = {}
        for k in ("normalized", "redirects"):
            for m in d.get(k, []):
                hop[m["from"]] = m["to"]
        pages = {p["title"]: p for p in d.get("pages", [])}
        for t in chunk:
            to = t
            for _ in range(4):
                to = hop.get(to, to)
            p = pages.get(to)
            if not p or p.get("missing") or p.get("invalid"):
                cache[t] = dict(missing=True)
            else:
                cache[t] = dict(to=to, extract=p.get("extract", "")[:600], disambig="disambiguation" in p.get("pageprops", {}))
        if i % 200 == 0: save_cache(cache)
        time.sleep(1.5)
    print(f"  {len(titles)} pages resolved")


def fetch_views(titles, cache):
    """Sum the last VIEW_DAYS days of pageviews, fifty articles to a request."""
    by_to = {}
    for t in titles:
        by_to.setdefault(cache[t]["to"], []).append(t)
    tos, totals = sorted(by_to), {}
    for i in range(0, len(tos), 50):
        chunk, cont = tos[i:i + 50], {}
        while True:
            q = urllib.parse.urlencode(dict(action="query", format="json", formatversion=2, prop="pageviews",
                                            pvipdays=VIEW_DAYS, titles="|".join(chunk), **cont))
            d = get("https://en.wikipedia.org/w/api.php?" + q)
            for p in d["query"]["pages"]:
                totals[p["title"]] = totals.get(p["title"], 0) + sum(v or 0 for v in p.get("pageviews", {}).values())
            cont = d.get("continue", {})
            time.sleep(1.5)
            if not cont: break
        for to in chunk:
            for t in by_to[to]: cache[t]["views"] = totals.get(to, 0)
        save_cache(cache)
        print(f"  views {min(i + 50, len(tos))}/{len(tos)}", flush=True)


def fetch_langs(titles, cache):
    """Count the language editions that have each article, fifty to a request."""
    by_to = {}
    for t in titles:
        by_to.setdefault(cache[t]["to"], []).append(t)
    tos = sorted(by_to)
    for i in range(0, len(tos), 50):
        chunk = tos[i:i + 50]
        q = urllib.parse.urlencode(dict(action="query", format="json", formatversion=2, prop="langlinkscount", titles="|".join(chunk)))
        d = get("https://en.wikipedia.org/w/api.php?" + q)
        counts = {p["title"]: p.get("langlinkscount", 0) for p in d["query"]["pages"]}
        for to in chunk:
            for t in by_to[to]: cache[t]["langs"] = counts.get(to, 0)
        save_cache(cache)
        print(f"  languages {min(i + 50, len(tos))}/{len(tos)}", flush=True)
        time.sleep(1.5)


def save_cache(cache):
    CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")


def sentence(text, limit=170):
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"\s*\((?:[^()]|\([^()]*\))*\)", lambda m: "" if re.search(r"[/ˈːɪəʊ]|listen|pronounced|;|born|\d{4}", m.group()) else m.group(), text, count=2)
    text = re.sub(r"\(\s*[,;]\s*", "(", text)
    text = re.sub(r"\s+([,.;)])", r"\1", text)
    m = re.search(r"(?<![A-Z])(?<!\b[A-Za-z]\.[a-z])(?<! [a-z]{2})(?<!\bsp)(?<!\bSt)(?<!\bDr)(?<!\bc)(?<!\bb)(?<!\bd)(?<!\bca)(?<!\bvs)(?<!\bcf)(?<!\bsyn)(?<!\blit)(?<!\bspp)(?<!\bvar)(?<!\bsubsp)(?<!\bJr)(?<!\betc)[.!?](?= [A-Z0-9\"“]|$)", text)
    s = text[:m.end()] if m else text
    if len(s) > limit:
        s = s[:limit].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    return s


def main():
    offline, refresh = "--offline" in sys.argv, "--refresh" in sys.argv
    packs, topics, prompts = parse()
    cache = {} if refresh or not CACHE.exists() else json.loads(CACHE.read_text(encoding="utf-8"))
    titles = sorted({a["title"] for p in prompts for a in p["answers"]})
    need = [t for t in titles if t not in cache]
    if need:
        if offline: sys.exit(f"--offline, but {len(need)} titles are not cached")
        print(f"resolving {len(need)} articles"); fetch_pages(need, cache)
        CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    need = [t for t in titles if not cache[t].get("missing") and "views" not in cache[t]]
    if need:
        if offline: sys.exit(f"--offline, but {len(need)} view counts are not cached")
        print(f"fetching pageviews for {len(need)} articles"); fetch_views(need, cache)

    need = [t for t in titles if not cache[t].get("missing") and "langs" not in cache[t]]
    if need:
        if offline: sys.exit(f"--offline, but {len(need)} language counts are not cached")
        print(f"fetching language counts for {len(need)} articles"); fetch_langs(need, cache)

    problems, out = [], []
    for p in prompts:
        keys, seen_to = {}, {}
        def claim(key, who, line):
            if not key: return
            if key in keys and keys[key] != who:
                problems.append(f"{p['id']}: '{key}' is claimed by both '{keys[key]}' and '{who}' (line {line})")
            keys[key] = who
        if len(p["answers"]) < p["min"]:
            problems.append(f"{p['id']}: only {len(p['answers'])} answers")
        rows, auto = [], {}
        for num, a in enumerate(p["answers"], 1):
            c = cache[a["title"]]
            if c.get("missing"):
                problems.append(f"{p['id']}: no Wikipedia article '{a['title']}' (line {a['line']})"); continue
            if c["disambig"]:
                problems.append(f"{p['id']}: '{a['title']}' is a disambiguation page (line {a['line']})")
            if c["to"] in seen_to:
                problems.append(f"{p['id']}: '{a['name']}' and '{seen_to[c['to']]}' are the same article '{c['to']}' (line {a['line']})")
            seen_to[c["to"]] = a["name"]
            if c["views"] < 25:
                problems.append(f"{p['id']}: '{c['to']}' has only {c['views']} views; check the title (line {a['line']})")
            if p["expect"] and not any(w in c["extract"].lower() for w in p["expect"]):
                problems.append(f"{p['id']}: '{c['to']}' does not look right: {c['extract'][:90]!r} (line {a['line']})")
            bare = lambda t: re.sub(r"\s*\(.*\)$", "", t)
            raw = [a["name"], bare(c["to"]), bare(a["title"])] + a["aliases"]
            al = {norm(x) for x in raw}
            al.discard("")
            for k in al: claim(k, a["name"], a["line"])
            # Shortened forms are a convenience: one that two answers share is simply not offered.
            short = set()
            for base in al:
                for w in p["strip"]:
                    if base.endswith(w) and len(base) - len(w) >= 4: short.add(base[:-len(w)])
            if p["lastname"]: short.add(norm(a["name"].split()[-1]))
            for k in short - al: auto.setdefault(k, []).append(len(rows))
            note = a["note"] or (f"{p['number']} {num}" if p["number"] else "")
            row = dict(n=a["name"], w=c["to"], v=c["views"], l=c["langs"], f=sentence(c["extract"]), a=al - {norm(a["name"])},
                       pick=a["pick"], common=a["common"], raw=raw)
            if note: row["o"] = note
            rows.append(row)
        for k, owners in auto.items():
            if len(owners) == 1 and k not in keys:
                rows[owners[0]]["a"].add(k); keys[k] = rows[owners[0]]["n"]
        traps = []
        for t in p["traps"]:
            ks = sorted({norm(x) for x in t["names"]})
            for k in ks: claim(k, "trap: " + t["names"][0], p["line"])
            trap = dict(a=ks, why=t["why"])
            if p["translit"]: trap["raw"] = t["names"]
            traps.append(trap)
        if p["translit"]:
            # Loose keys: one that would lead to two different answers, or to an answer and a trap, is dropped.
            owner = {}
            for i, r in enumerate(rows):
                for x in r["raw"]:
                    k = fold(x)
                    if len(k) >= 3: owner.setdefault(k, set()).add(i)
            for j, t in enumerate(traps):
                for x in t["raw"]:
                    k = fold(x)
                    if len(k) >= 3: owner.setdefault(k, set()).add(-1 - j)
            for r in rows: r["k"] = []
            for t in traps: t["k"] = []
            for k, who in sorted(owner.items()):
                if len(who) > 1: continue
                i = next(iter(who))
                (rows[i] if i >= 0 else traps[-1 - i])["k"].append(k)
            for t in traps: del t["raw"]
        for r in rows:
            r["a"] = sorted(r["a"]); del r["raw"]
        # Familiarity blends two signals, each standardised within the prompt: how much the
        # article is read, and how many language editions bother to have it.
        def z(vals):
            m = sum(vals) / len(vals)
            sd = (sum((v - m) ** 2 for v in vals) / len(vals)) ** 0.5 or 1
            return [(v - m) / sd for v in vals]
        zv, zl = z([math.log(r["v"] + 1) for r in rows]), z([math.log(r["l"] + 1) for r in rows])
        for r, a, b in zip(rows, zv, zl): r["fam"] = a + b
        rows.sort(key=lambda r: (not r["common"], -r["fam"]))
        picks = [r for r in rows if r["pick"]]
        if len(picks) > 1: problems.append(f"{p['id']}: more than one * pick")
        holo = picks[0] if picks else (rows[-1] if rows else None)
        rest = [r for r in rows if r is not holo]
        cuts, acc = [], 0.0
        for _, share in TIERS:
            acc += share; cuts.append(round(acc * len(rest)))
        for i, r in enumerate(rest):
            r["t"] = next(ti for ti, c in enumerate(cuts) if i < c or ti == len(cuts) - 1)
        if holo: holo["t"] = len(TIERS)
        for r in rows:
            del r["pick"], r["common"], r["fam"]
        entry = dict(id=p["id"], topic=p["topic"], q=p["text"], answers=rows, traps=traps)
        if p["translit"]: entry["f"] = 1
        out.append(entry)

    if problems:
        print(f"{len(problems)} problems:"); print("\n".join("  " + x for x in problems))
        if "--force" not in sys.argv: sys.exit(1)
    tests = ["Al-Baqarah", "Surat ar-Rahman", "Abdur Rahman ibn Awf", "Abd al-Rahman bin Auf", "Abdullah ibn Mas'ood", "Achrafieh",
             "Zahlé", "Mu'awiyah", "Sa‘d ibn Abī Waqqāṣ", "Abou Hurayrah", "Jumada al-Akhirah", "Ibn Qayyim al-Jawziyyah", "Chouf", "Abdulaziz"]
    data = dict(built=time.strftime("%Y-%m-%d"), viewDays=VIEW_DAYS, packs=packs, topics=topics, prompts=out,
                foldTests=[[t, fold(t)] for t in tests])
    OUT.write_text("// Generated by tools/build.py from tools/prompts.txt. Do not edit by hand.\n"
                   "// Summaries are from English Wikipedia (CC BY-SA 4.0); v is 60 days of article pageviews, l is the number of language editions.\n"
                   "window.ENDEMIC_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"wrote {OUT.name}: {len(out)} prompts, {sum(len(p['answers']) for p in out)} answers, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
