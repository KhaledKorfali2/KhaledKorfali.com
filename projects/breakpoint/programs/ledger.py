"""ledger.py: replay 50,000 transactions against one account."""

DEPOSIT, WITHDRAW, FEE = 0, 1, 2


def make_transactions(count):
    r = Rng(0x106)
    penalty_at = 30000 + r.below(15000)
    transactions = []
    for i in range(count):
        roll = r.below(10)
        if i == penalty_at:
            transactions.append((FEE, 5000000))
        elif roll < 5:
            transactions.append((DEPOSIT, 1 + r.below(500)))
        elif roll < 9:
            transactions.append((WITHDRAW, 1 + r.below(500)))
        else:
            transactions.append((FEE, 1 + r.below(3)))
    return transactions


def apply(balance, kind, amount):
    """Return the balance after one transaction.

    Rules:
      - a deposit adds its amount
      - a withdrawal bigger than the balance is refused
      - a fee takes what it can, but the balance never goes below zero
    """
    if kind == DEPOSIT:
        return balance + amount
    if kind == WITHDRAW:
        if amount > balance:
            return balance
        return balance - amount
    return balance - amount


def replay(transactions):
    balance = 1000
    for index, (kind, amount) in enumerate(transactions):
        balance = apply(balance, kind, amount)
    return balance


def main():
    transactions = make_transactions(50000)
    finish(replay(transactions))


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "the_one_in_fifty_thousand"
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
