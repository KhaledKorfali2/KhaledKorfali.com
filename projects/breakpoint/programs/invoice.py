"""invoice.py: add up an invoice."""


def load_orders(count):
    r = Rng(0x102)
    orders = []
    for i in range(count):
        orders.append({
            "id": i,
            "sku": "SKU%03d" % r.below(40),
            "quantity": 1 + r.below(9),
            "unit_cents": 100 + r.below(900),
        })
    return orders


def line_total(order):
    return order["quanity"] * order["unit_cents"]


def invoice_total(orders):
    total = 0
    for order in orders:
        total += line_total(order)
    return total


def main():
    orders = load_orders(200)
    finish(invoice_total(orders))


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "read_the_traceback"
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
