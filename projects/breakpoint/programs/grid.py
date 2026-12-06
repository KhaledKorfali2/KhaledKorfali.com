"""grid.py: paint points onto a small grid and score it."""

WIDTH = 6
HEIGHT = 4


def make_grid(width, height):
    """A grid of zeros: `height` rows, each with `width` cells."""
    return [[0] * width] * height


def paint(grid, points):
    for x, y, value in points:
        grid[y][x] += value


def score(grid):
    """Lower rows count for more: row 0 has weight 1, row 1 has weight 2..."""
    total = 0
    for y, row in enumerate(grid):
        total += (y + 1) * sum(row)
    return total


def main():
    r = Rng(0x105)
    points = []
    for _ in range(20):
        x = r.below(WIDTH)
        y = r.below(HEIGHT)
        value = 1 + r.below(9)
        points.append((x, y, value))
    grid = make_grid(WIDTH, HEIGHT)
    paint(grid, points)
    finish(score(grid))


# ---------------------------------------------------------------------------
# Harness. Nothing below this line is broken and you never need to edit it.
# It supplies the test data and recognises a correct result.
# ---------------------------------------------------------------------------
SEED = 0x00000000
CHECK = 0x00000000
SLUG = "watch_it_change"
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
