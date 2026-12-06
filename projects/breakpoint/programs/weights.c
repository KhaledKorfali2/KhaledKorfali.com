/* weights.c: a position-weighted sum of ten values. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

#define COUNT 10

/* Every value counts. The first is weighted 1, the second 2, and so on. */
static uint32_t weighted_sum(const uint32_t *v, int n) {
    uint32_t sum = 0;
    for (int i = 1; i < n; i++) {
        sum += v[i] * (uint32_t)(i + 1);
    }
    return sum;
}

int main(void) {
    uint32_t values[COUNT];
    rng_seed(0x203);
    for (int i = 0; i < COUNT; i++) {
        values[i] = 1 + rng_below(99);
    }
    return finish(weighted_sum(values, COUNT));
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "one_line_at_a_time"

static uint32_t rng_state;

static uint32_t mix(uint32_t x) {
    x ^= x >> 16;
    x *= 0x45D9F3Bu;
    x ^= x >> 16;
    x *= 0x45D9F3Bu;
    return x ^ (x >> 16);
}

static void rng_seed(uint32_t salt) {
    rng_state = mix(SEED ^ salt) | 1u;
}

static uint32_t rng_below(uint32_t n) {
    uint32_t x = rng_state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    rng_state = x;
    return x % n;
}

static int finish(uint32_t result) {
    if (mix(result ^ 0x5BD1E995u) != CHECK) {
        puts("Not yet: the program ran, but its result is wrong. No flag.");
        return 1;
    }
    printf("Correct. Flag: BP{%s_%08x}\n", SLUG, mix((result + 0x9E3779B9u) ^ SEED));
    return 0;
}
