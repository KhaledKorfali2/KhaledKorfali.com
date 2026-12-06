/* accounts.c: count the accounts that are open for business. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

#define FLAG_ACTIVE 0x1u
#define FLAG_LOCKED 0x4u
#define ACCOUNTS 64

/* An account is open when it is active and not locked. */
static uint32_t count_open(const uint32_t *flags, int n) {
    uint32_t open = 0;
    for (int i = 0; i < n; i++) {
        if ((flags[i] & FLAG_ACTIVE) && flags[i] & FLAG_LOCKED == 0) {
            open++;
        }
    }
    return open;
}

int main(void) {
    uint32_t flags[ACCOUNTS];
    rng_seed(0x201);
    for (int i = 0; i < ACCOUNTS; i++) {
        flags[i] = rng_below(8);
    }
    return finish(count_open(flags, ACCOUNTS));
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "ask_the_compiler"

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
