"""readings.py: summarise batches of sensor readings."""

LIMIT = 70


def tag_readings(readings, flagged=[]):
    """Return the readings above LIMIT.

    A caller that already has a list of flagged readings can pass it in
    and it will be extended.
    """
    for value in readings:
        if value > LIMIT:
            flagged.append(value)
    return flagged


def summarize(batch):
    """Score one batch on its own: how many readings were high, and the highest."""
    high = tag_readings(batch)
    highest = max(high) if high else 0
    return len(high) * 1000 + highest


def main():
    r = Rng(0x104)
    total = 0
    for _ in range(6):
        batch = [r.below(100) for _ in range(8)]
        total += summarize(batch)
    finish(total)


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "down_the_stack"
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
