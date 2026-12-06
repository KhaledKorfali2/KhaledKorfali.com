/* sensor.c: keep the last eight samples from a sensor. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

#define KEEP 8
#define READINGS 40

struct sensor {
    int32_t samples[KEEP];
    uint32_t calibration;
};

/* Store a reading in a ring of the last KEEP samples. */
static void record(struct sensor *s, uint32_t reading_no, int32_t value) {
    s->samples[reading_no % (KEEP + 1)] = value;
}

static uint32_t report(const struct sensor *s) {
    uint32_t sum = 0;
    for (int i = 0; i < KEEP; i++) {
        sum += (uint32_t)s->samples[i];
    }
    return sum * s->calibration;
}

int main(void) {
    struct sensor s;
    memset(&s, 0, sizeof s);
    rng_seed(0x205);
    s.calibration = 1000 + rng_below(9000);
    for (uint32_t r = 0; r < READINGS; r++) {
        record(&s, r, (int32_t)rng_below(500));
    }
    return finish(report(&s));
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "who_changed_it"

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
