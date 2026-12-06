/* tags.c: hash the tags on 40 parts. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

#define ITEMS 40
#define TAG_LEN 8

/* A tag is up to TAG_LEN characters and must be kept whole. */
struct item {
    char tag[TAG_LEN];
    uint32_t weight;
};

static const char *names[] = {
    "valve", "pump", "sensor", "actuator", "relay", "gauge", "manifold", "filter",
};

static void set_tag(struct item *it, const char *name) {
    strncpy(it->tag, name, sizeof it->tag);
}

static uint32_t tag_hash(const struct item *it) {
    uint32_t h = 5381;
    for (const char *p = it->tag; *p != '\0'; p++) {
        h = h * 33u + (uint8_t)*p;
    }
    return h;
}

int main(void) {
    static struct item items[ITEMS];
    uint32_t total = 0;
    rng_seed(0x207);
    for (int i = 0; i < ITEMS; i++) {
        set_tag(&items[i], names[rng_below(8)]);
        items[i].weight = 1 + rng_below(60000);
    }
    for (int i = 0; i < ITEMS; i++) {
        total += tag_hash(&items[i]) * items[i].weight;
    }
    return finish(total);
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "look_at_the_bytes"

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
