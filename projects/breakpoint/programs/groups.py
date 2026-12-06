"""groups.py: score 1,000 groups of measurements."""


def make_groups(count):
    r = Rng(0x107)
    quiet = 400 + r.below(500)
    groups = []
    for g in range(count):
        size = 0 if g == quiet else 1 + r.below(6)
        groups.append([r.below(1000) for _ in range(size)])
    return groups


def average(values):
    """Whole-number average. A group with no measurements averages 0."""
    return sum(values) // len(values)


def score(groups):
    total = 0
    for index, values in enumerate(groups):
        weight = index % 7 + 1
        total += average(values) * weight
    return total


def main():
    groups = make_groups(1000)
    finish(score(groups))


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "after_the_crash"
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
