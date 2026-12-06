"""orders.py: total the value of a day's order lines."""

PRICES = {"AX10": 250, "BQ22": 1200, "CM35": 75, "DZ48": 4000}


def make_lines(count):
    r = Rng(0x108)
    skus = list(PRICES)
    lines = []
    for _ in range(count):
        sku = skus[r.below(4)]
        if r.below(5) == 0:
            sku = sku.lower()
        quantity = 1 + r.below(20)
        lines.append("sku=%s;qty=%d" % (sku, quantity))
    return lines


def order_value(line):
    """Value of one line such as "sku=AX10;qty=3".

    SKUs are not case-sensitive: ax10 and AX10 are the same product.
    """
    fields = dict(part.split("=") for part in line.split(";"))
    return PRICES[fields["sku"]] * int(fields["qty"])


def total_value(lines):
    total = 0
    for line in lines:
        try:
            total += order_value(line)
        except Exception:
            continue  # skip lines that are malformed
    return total


def main():
    lines = make_lines(300)
    finish(total_value(lines))


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "the_silent_except"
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
