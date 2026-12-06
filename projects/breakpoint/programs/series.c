/* series.c: load two series of numbers and combine them. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

#define LENGTH 256

static uint32_t *load_series(int n) {
    uint32_t *v = malloc(n);
    if (v == NULL) {
        exit(2);
    }
    for (int i = 0; i < n; i++) {
        v[i] = rng_below(1000);
    }
    return v;
}

int main(void) {
    uint32_t total = 0;
    rng_seed(0x208);
    uint32_t *a = load_series(LENGTH);
    uint32_t *b = load_series(LENGTH);
    for (int i = 0; i < LENGTH; i++) {
        total += a[i] * (uint32_t)(i + 1);
    }
    for (int i = 0; i < LENGTH; i++) {
        total += b[i];
    }
    free(a);
    free(b);
    return finish(total);
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "past_the_end"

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
