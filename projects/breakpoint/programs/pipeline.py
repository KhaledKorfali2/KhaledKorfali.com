"""pipeline.py: five small stages, one after the other."""


def read_tokens(count):
    """Station ids arrive as text."""
    r = Rng(0x109)
    return [" %d " % (1 + r.below(5000)) for _ in range(count)]


def stage_clean(tokens):
    """Strip whitespace and drop empty tokens."""
    return [t.strip() for t in tokens if t.strip()]


def stage_order(tokens):
    """Put the ids in ascending order, smallest first."""
    return sorted(tokens)


def stage_parse(tokens):
    """Turn each token into a number."""
    return [int(t) for t in tokens]


def stage_gaps(numbers):
    """Gap between each id and the next. The input is ascending, so no gap is negative."""
    return [b - a for a, b in zip(numbers, numbers[1:])]


def stage_score(gaps):
    """Sum of the squared gaps."""
    return sum(g * g for g in gaps)


def main():
    tokens = read_tokens(400)
    cleaned = stage_clean(tokens)
    ordered = stage_order(cleaned)
    numbers = stage_parse(ordered)
    gaps = stage_gaps(numbers)
    finish(stage_score(gaps))


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "halve_the_search"
_M = 0xFFFFFFFF


def _mix(x):
    x ^= x >> 16
    x = (x * 0x45D9F3B) & _M
    x ^= x >> 16
    x = (x * 0x45D9F3B) & _M
    return x ^ (x >> 16)


class Rng:
    """Repeatable pseudo-random numbers, different for every learner."""

    def __init__(self, salt):
        self.x = _mix(SEED ^ salt) | 1

    def next(self):
        x = self.x
        x ^= (x << 13) & _M
        x ^= x >> 17
        x ^= (x << 5) & _M
        self.x = x
        return x

    def below(self, n):
        return self.next() % n


def finish(result):
    result &= _M
    if _mix(result ^ 0x5BD1E995) != CHECK:
        print("Not yet: the program ran, but its result is wrong. No flag.")
        raise SystemExit(1)
    print("Correct. Flag: BP{%s_%08x}" % (SLUG, _mix(((result + 0x9E3779B9) & _M) ^ SEED)))


if __name__ == "__main__":
    main()
