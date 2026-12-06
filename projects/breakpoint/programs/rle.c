/* rle.c: run-length encode 20,000 records and check each survives a round trip. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Supplied by the harness at the bottom of this file. */
static void rng_seed(uint32_t salt);
static uint32_t rng_below(uint32_t n);
static int finish(uint32_t result);

#define RECORDS 20000
#define MAXLEN 512

static uint32_t long_record;

static size_t make_record(uint32_t rec, uint8_t *data) {
    if (rec == long_record) {
        for (size_t j = 0; j < 400; j++) {
            uint8_t b = (uint8_t)rng_below(3);
            data[j] = (j >= 40 && j < 340) ? 7 : b;
        }
        return 400;
    }
    size_t len = 16 + rng_below(48);
    for (size_t j = 0; j < len; j++) {
        data[j] = (uint8_t)rng_below(3);
    }
    return len;
}

/* Encode as (count, value) pairs. Each count is one byte. */
static size_t rle_encode(const uint8_t *in, size_t n, uint8_t *out) {
    size_t o = 0;
    size_t i = 0;
    while (i < n) {
        size_t run = 1;
        while (i + run < n && in[i + run] == in[i]) {
            run++;
        }
        out[o++] = (uint8_t)run;
        out[o++] = in[i];
        i += run;
    }
    return o;
}

static size_t rle_decode(const uint8_t *in, size_t n, uint8_t *out) {
    size_t o = 0;
    for (size_t i = 0; i + 1 < n; i += 2) {
        for (uint8_t k = 0; k < in[i]; k++) {
            out[o++] = in[i + 1];
        }
    }
    return o;
}

static uint32_t fold(const uint8_t *data, size_t n) {
    uint32_t h = (uint32_t)n;
    for (size_t i = 0; i < n; i++) {
        h = h * 31u + data[i];
    }
    return h;
}

/* Encode one record, decode it again, and return a digest of what came back. */
static uint32_t check_record(uint32_t rec) {
    uint8_t original[MAXLEN];
    uint8_t packed[2 * MAXLEN];
    uint8_t unpacked[MAXLEN];
    size_t len = make_record(rec, original);
    size_t packed_len = rle_encode(original, len, packed);
    size_t back = rle_decode(packed, packed_len, unpacked);
    if (back != len || memcmp(original, unpacked, len) != 0) {
        printf("record %u did not survive the round trip\n", (unsigned)rec);
    }
    return fold(unpacked, back);
}

int main(void) {
    uint32_t total = 0;
    rng_seed(0x206);
    long_record = 12000 + rng_below(6000);
    for (uint32_t rec = 0; rec < RECORDS; rec++) {
        total += check_record(rec);
    }
    return finish(total);
}

/* -------------------------------------------------------------------------
 * Harness. Nothing below this line is broken and you never need to edit it.
 * It supplies the test data and recognises a correct result.
 * ------------------------------------------------------------------------- */
#define SEED 0x00000000u
#define CHECK 0x00000000u
#define SLUG "stop_on_this_one"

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
