/* rates.c: price 500 shipments by region. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

struct entry {
    const char *name;
    uint32_t rate;
};

static struct entry table[] = {
    {"north", 12}, {"south", 7}, {"east", 19}, {"west", 4},
};

static const char *regions[] = {"north", "south", "east", "west", "central"};

static struct entry *find(const char *name) {
    for (size_t i = 0; i < sizeof table / sizeof table[0]; i++) {
        if (strcmp(table[i].name, name) == 0) {
            return &table[i];
        }
    }
    return NULL;
}

/* A region with no entry in the table is charged the default rate of 1. */
static uint32_t rate_for(const char *region) {
    struct entry *e = find(region);
    return e->rate;
}

int main(void) {
    uint32_t total = 0;
    rng_seed(0x202);
    for (int i = 0; i < 500; i++) {
        const char *region = regions[rng_below(5)];
        uint32_t parcels = 1 + rng_below(50);
        total += rate_for(region) * parcels;
    }
    return finish(total);
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "where_it_died"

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
