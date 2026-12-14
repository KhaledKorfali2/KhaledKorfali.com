// Course: Key-Value and Caching. Redis-style data structures and the caching
// patterns built on them. Engine: js/engine/e-redis.js, an emulator written
// for this course (the lessons and the Reference page say so). TICK and
// DB.GET / DB.SET are lesson-only commands and are always introduced as such.

// The caching lessons use this small fixed "SQL database" so answers are the same for every learner.
const PRODUCTS = [
  [1, "Ridgeline 2P Tent", 329, 14], [2, "Trail Runner GTX", 139, 40], [3, "Locking Carabiner", 12.5, 220], [4, "Daypack 22L", 79, 35],
  [5, "Down Jacket", 249, 18], [6, "Canister Stove", 59, 27], [7, "Insulated Mug", 18.5, 60], [8, "Water Filter", 44, 31],
  [9, "Climbing Helmet", 89, 6], [10, "Dry Bag 20L", 24, 75], [11, "Merino Base Layer", 68, 48], [12, "Titanium Pot", 54.5, 22],
];
const DB = { products: PRODUCTS.map(([product_id, name, price, stock]) => ({ id: product_id, row: { product_id, name, price, stock } })) };
const json = (id, change = {}) => JSON.stringify({ ...DB.products[id - 1].row, ...change });
const arg = (s) => JSON.stringify(String(s));   // a double-quoted redis-cli argument
const SET_JSON = (id, ttl, change) => `SET cache:product:${id} '${json(id, change)}' EX ${ttl}`;

const spend = (shop) => {
  const live = new Map(shop.orders.filter((o) => o.row.status !== "cancelled").map((o) => [o.id, o.row.customer_id]));
  const total = new Map();
  for (const { row } of shop.order_items) if (live.has(row.order_id)) total.set(live.get(row.order_id), (total.get(live.get(row.order_id)) || 0) + row.quantity * row.unit_price);
  return [...total.entries()].map(([id, v]) => [id, Math.round(v * 100) / 100]);
};

export default [
  {
    id: "k-keys",
    title: "Keys and Values",
    level: 1, time: 10, slug: "just_keys",
    tags: ["SET", "GET", "SCAN", "TYPE", "key naming"],
    mode: "find",
    objective: "This store holds a few dozen keys. One key whose name starts with vault: holds the flag in a field called flag. Find the key, work out what type it is, and read it.",
    lesson: `A relational database is tables, columns, types and a query language. A **key-value store** is one idea: a name, and the value stored under it.

~~~
SET greeting "hello"
GET greeting
~~~
There is no schema, no join and no WHERE. You can fetch a value **only if you know its key**. In exchange, every operation is a single lookup in memory, typically well under a millisecond, and the store can do hundreds of thousands of them per second.

**Redis** is the best-known store of this kind and this course uses its commands. This console is an emulator of the Redis commands the lessons need, with replies printed as the real command-line client, ~redis-cli~, prints them. Type ~HELP~ for the list.

### Commands
One command per line: a name, then arguments separated by spaces. Quote an argument that contains spaces.

| Command | Does |
|---|---|
| ~SET key value~ | store a string (replacing whatever was there) |
| ~GET key~ | read it; ~(nil)~ if there is no such key |
| ~EXISTS key~ | 1 or 0 |
| ~DEL key~ | remove it |
| ~TYPE key~ | what kind of value the key holds |

### Keys are just strings, so name them well
There are no tables, so structure lives in the **name**. The convention is colon-separated parts, general to specific:

~~~
user:42:email
session:9f2c
cache:product:7
~~~
Nothing enforces it. It is what makes a store with a million keys navigable.

### Finding keys
~~~
SCAN 0 MATCH session:*
~~~
~SCAN~ walks the keyspace a batch at a time and returns a cursor to continue from (0 means finished) plus a batch of matching names. ~*~ matches anything, ~?~ one character.

~KEYS pattern~ returns every match at once. It is fine here and **dangerous in production**: Redis runs one command at a time, and ~KEYS~ on a large store blocks every other client until it finishes.

### More than strings
A value isn't always a string. ~GET~ on a key holding something else answers with a ~WRONGTYPE~ error. Ask ~TYPE~ first; for a **hash** (a small record of fields) read it with ~HGETALL key~. The sidebar shows each key's type.`,
    hints: ["~SCAN 0 MATCH vault:*~ lists the keys whose names start with vault:.", "There are several. ~TYPE~ each one, or read the sidebar: you are looking for one with a field called flag, so it is a hash.", "~HGETALL vault:k3~ shows the fields, or ~HGET vault:k3 flag~ for just that one."],
    starter: "GET site:name\nSCAN 0 MATCH feature:*",
    setup: (ctx) => [
      `SET site:name ${arg("Tidewater Outfitters")}`, `SET site:motto ${arg("Gear for the long way round")}`,
      "SET feature:new-checkout on", "SET feature:dark-mode off", "SET feature:gift-wrap on",
      ...[11, 17, 23, 42, 58, 64, 71, 80].map((u, i) => `SET session:${(0x9f2c + i * 0x1d3b).toString(16)} customer:${u}`),
      ...[3, 7, 12, 19, 25].map((p, i) => `SET views:product:${p} ${[214, 97, 1203, 45, 388][i]}`),
      "HSET product:7 name \"Insulated Mug\" price 18.5 stock 60", "RPUSH queue:emails welcome:42 receipt:1180 receipt:1181",
      "SADD tags:product:7 cooking gift", `SET vault:a1 ${arg("nothing to see here")}`, `SET vault:b2 ${arg(ctx.decoy())}`,
      `HSET vault:k3 owner ops rotated 2025-06-01 flag ${ctx.flag}`, "RPUSH vault:m4 old-key-1 old-key-2", `SET vault:z9 ${arg("try the others")}`,
    ],
    solution: "SCAN 0 MATCH vault:*\nTYPE vault:k3\nHGET vault:k3 flag",
    debrief: `A key-value store maps a name to a value and can only look things up by that name. Structure lives in the key naming convention, and ~SCAN~ with a pattern is how you browse.

One of the vault keys held a flag-shaped string that wasn't yours; the task said the flag was in a *field*, which meant a hash.

**What this model is for:** data you always fetch by a known id, and want back fast. Sessions, caches, counters, rate limits, feature flags, queues, leaderboards. The rest of this course is those uses.

**What it is not for:** questions. "Which customers ordered a tent last month" needs a query language and indexes; here it would mean reading every key. A key-value store usually sits **beside** a relational database, not in place of it.

**Memory.** Redis keeps everything in RAM, which is why it is fast and why what you put in it should be small, or temporary, or both.`,
  },

  {
    id: "k-expiry",
    title: "Expiry, Counters and Locks",
    level: 2, time: 15, slug: "keys_that_leave",
    tags: ["EX", "TTL", "EXPIRE", "PERSIST", "NX"],
    mode: "verify",
    objective: "Four jobs. (1) Store session:u42 with the value customer:42, expiring after 1800 seconds. (2) Make the existing key cache:banner expire in 60 seconds. (3) config:theme was given an expiry by mistake: make it permanent again. (4) Take the lock lock:nightly-report with the value worker-1, only if nobody holds it, and have it release itself after 30 seconds.",
    lesson: `The feature that makes a key-value store useful for temporary data is that a key can be told to **delete itself**.

### Time to live
~~~
SET session:9f2c customer:42 EX 1800
TTL session:9f2c
~~~
~EX 1800~ gives the key 1800 seconds. ~TTL~ reports how long is left. Its two special answers are worth memorising:

| TTL reply | Meaning |
|---|---|
| a positive number | seconds remaining |
| ~-1~ | the key exists and never expires |
| ~-2~ | there is no such key |

On a key that already exists, ~EXPIRE key seconds~ sets or resets the timer and ~PERSIST key~ removes it.

A plain ~SET~ on an existing key **clears** its expiry. That catches people: update a session's value without repeating ~EX~ and it now lives forever.

### Watching it happen
In this console the clock stands still unless you move it. ~TICK 30~ jumps it forward 30 seconds. **TICK is a lesson command, not part of Redis**; against a real server you would simply wait.
~~~
TTL rate:ip:203.0.113.9
TICK 30
GET rate:ip:203.0.113.9
~~~

### Counters
~INCR key~ adds one and returns the new value, creating the key at 0 first if needed. It is **atomic**: a thousand clients incrementing at once lose no updates, with no transaction and no lock, because the server runs one command at a time.

A rate limiter is a counter with an expiry: ~INCR rate:ip:203.0.113.9~, and if the reply is 1, ~EXPIRE~ it for 60 seconds. More than the allowed number before it disappears means "slow down".

### Locks
~SET key value NX~ writes **only if the key does not exist**. The reply is ~OK~ if you got it and ~(nil)~ if someone else already had. Add an expiry and you have a lock that can't be left held for ever by a worker that crashed:
~~~
SET lock:import worker-7 NX EX 30
~~~`,
    hints: ["~SET session:u42 customer:42 EX 1800~ and ~EXPIRE cache:banner 60~.", "~PERSIST config:theme~ removes the expiry; ~TTL config:theme~ should then answer -1.", "~SET lock:nightly-report worker-1 NX EX 30~. Check each with ~TTL~."],
    starter: "TTL cache:banner\nTTL config:theme\nTTL session:u42",
    setup: () => [`SET cache:banner ${arg("Winter sale: 20% off tents")}`, "SET config:theme dark EX 600", "SET rate:ip:203.0.113.9 4 EX 20"],
    checks: [
      { label: "session:u42 holds customer:42", cmd: "GET session:u42", is: "customer:42" },
      { label: "session:u42 expires, in at most 1800 seconds", cmd: "TTL session:u42", min: 1, max: 1800 },
      { label: "cache:banner expires, in at most 60 seconds", cmd: "TTL cache:banner", min: 1, max: 60 },
      { label: "config:theme is still dark and never expires", cmd: "MGET config:theme", is: ["dark"] },
      { label: "config:theme has no expiry (TTL -1)", cmd: "TTL config:theme", is: -1 },
      { label: "lock:nightly-report is held by worker-1", cmd: "GET lock:nightly-report", is: "worker-1" },
      { label: "The lock releases itself within 30 seconds", cmd: "TTL lock:nightly-report", min: 1, max: 30 },
    ],
    solution: "SET session:u42 customer:42 EX 1800\nEXPIRE cache:banner 60\nPERSIST config:theme\nSET lock:nightly-report worker-1 NX EX 30",
    debrief: `Keys can carry a time to live: set it with ~EX~ or ~EXPIRE~, read it with ~TTL~ (-1 means no expiry, -2 means no key), remove it with ~PERSIST~. ~INCR~ gives atomic counters and ~SET … NX EX~ gives a self-releasing lock.

Try ~TICK 31~ and then ~GET lock:nightly-report~: the lock is gone and another worker's ~SET … NX~ would now succeed.

**Expiry is the safety net of a cache.** Whatever else goes wrong, a wrong value with a TTL is wrong for a bounded time. Nearly everything you put in a cache should have one.

**Locks have sharp edges.** If the job takes longer than the lock's TTL, the lock expires and a second worker starts while the first is still running. Releasing must check that the lock is still *yours* (that is why the value is the worker's name) before deleting it. For work where two runners would be harmful, not merely wasteful, let the database enforce it with a transaction or a unique constraint.

**When memory is full,** Redis can be configured to evict keys, least recently used first. A cache should be set up that way. A store holding data you can't recompute should not.`,
  },

  {
    id: "k-hash",
    title: "Hashes: Small Records",
    level: 2, time: 12, slug: "fields_in_a_key",
    tags: ["HSET", "HGET", "HINCRBY", "HDEL"],
    mode: "verify",
    objective: "Products are stored as hashes. (1) Add product:100 with name Headlamp, price 34.5 and stock 20. (2) Two units of product:3 were sold: take 2 off its stock with a single atomic command. (3) Remove the field legacy_sku from product:2.",
    lesson: `Storing a record as one JSON string works until you want to change one field: you must read the whole string, parse it, modify it and write it all back, and two clients doing that at once overwrite each other.

A **hash** is a key whose value is a set of **field → value** pairs. Each field can be read and written on its own.

~~~
HSET product:7 name "Insulated Mug" price 18.5 stock 60
HGET product:7 price
HGETALL product:7
~~~

| Command | Does |
|---|---|
| ~HSET key field value [field value …]~ | set one or more fields; creates the hash if needed |
| ~HGET key field~ | one field |
| ~HMGET key f1 f2~ | several fields, in the order asked |
| ~HGETALL key~ | every field and value, as an alternating list |
| ~HDEL key field~ | remove a field |
| ~HEXISTS key field~ | 1 or 0 |
| ~HINCRBY key field n~ | add n (which may be negative) to a number field |

### Atomic updates
~HINCRBY product:7 stock -1~ subtracts one **on the server**, in one step. Compare with read, subtract, write from the application: two customers buying the last item at the same moment both read 1 and both write 0, and you have sold it twice. Whenever a value depends on its old value, look for the command that does the arithmetic server-side.

### Everything is a string
Values come back as strings: ~"18.5"~, ~"60"~. The store has no number or date type; ~HINCRBY~ simply insists the field looks like an integer. Converting is the application's job.

### Hash or JSON string?
A hash when you update individual fields or read only some of them. A JSON string when the record is always read and written whole, or is nested: a hash is one level deep.`,
    hints: ["~HSET product:100 name Headlamp price 34.5 stock 20~", "~HINCRBY product:3 stock -2~ does the subtraction on the server.", "~HDEL product:2 legacy_sku~, then ~HGETALL product:2~ to check."],
    starter: "HGETALL product:2\nHGET product:3 stock",
    setup: (ctx, shop) => [
      ...shop.products.slice(0, 5).map(({ id, row }) => `HSET product:${id} name ${arg(row.name)} price ${row.price} stock ${row.stock + 5}`),
      "HSET product:2 legacy_sku TW-00417",
    ],
    checks: [
      { label: "product:100 is a Headlamp at 34.5 with 20 in stock", cmd: "HMGET product:100 name price stock", is: ["Headlamp", "34.5", "20"] },
      { label: "product:3 has 2 fewer in stock", cmd: "HGET product:3 stock", expect: ["HINCRBY product:3 stock -2"] },
      { label: "product:3 kept its name and price", cmd: "HMGET product:3 name price", expect: "HMGET product:3 name price" },
      { label: "product:2 no longer has legacy_sku", cmd: "HEXISTS product:2 legacy_sku", is: 0 },
      { label: "product:2 still has its three real fields", cmd: "HLEN product:2", is: 3 },
    ],
    solution: "HSET product:100 name Headlamp price 34.5 stock 20\nHINCRBY product:3 stock -2\nHDEL product:2 legacy_sku",
    debrief: `A hash stores a record as separate fields under one key, so one field can be read or changed without touching the rest, and ~HINCRBY~ changes a number atomically on the server.

**The other structures,** each a key holding a different shape of value:
- **List** (~RPUSH~, ~LPOP~, ~LRANGE~): an ordered sequence. Push at one end and pop from the other and it is a job queue.
- **Set** (~SADD~, ~SISMEMBER~, ~SINTER~): unique members. "Has this user seen this article", "tags these two products share".
- **Sorted set**: unique members ordered by a score. The next lesson.

Try them here: ~RPUSH queue:emails welcome:42~ then ~LPOP queue:emails~.

**Several commands as one.** ~MULTI~ starts queuing commands and ~EXEC~ runs them together with nothing else in between. Unlike a SQL transaction there is no rollback: if one command fails the others still apply.`,
  },

  {
    id: "k-zset",
    title: "Sorted Sets: Leaderboards",
    level: 3, time: 12, slug: "ranked_by_score",
    tags: ["ZADD", "ZRANGE", "ZINCRBY", "ZREVRANK"],
    mode: "match",
    objective: "leaderboard:spend ranks customers by how much they have spent. Return the top 5 spenders with their scores, highest first.",
    lesson: `"The top ten by score" is a sort. In SQL it is ~ORDER BY score DESC LIMIT 10~, and on a big, constantly changing table the database works for it. A **sorted set** keeps its members in order at all times, so reading the top of the ranking is immediate.

Each member is unique and carries a numeric **score**:
~~~
ZADD leaderboard:demo 120 alice 95 bob 310 carol
ZINCRBY leaderboard:demo 40 bob
~~~
~ZADD~ on an existing member replaces its score. ~ZINCRBY~ adds to it. Either way the member moves to its new position.

### Reading by position
Members are held lowest score first, numbered from 0.
~~~
ZRANGE leaderboard:demo 0 2
ZRANGE leaderboard:demo 0 2 REV
ZRANGE leaderboard:demo 0 2 REV WITHSCORES
~~~
- ~0 2~ is the first three positions; ~0 -1~ is everything (-1 means the last).
- ~REV~ reads from the high end.
- ~WITHSCORES~ returns each member followed by its score.

Older code uses ~ZREVRANGE key 0 2 WITHSCORES~, which means the same.

### Reading one member
| Command | Answers |
|---|---|
| ~ZSCORE key member~ | its score |
| ~ZREVRANK key member~ | its position counting from the top (0 is first place) |
| ~ZRANK key member~ | its position counting from the bottom |
| ~ZCARD key~ | how many members |

### Reading by score
~ZRANGE key 1000 5000 BYSCORE~ returns members whose score is in that range, and ~ZCOUNT key 1000 5000~ counts them.`,
    hints: ["Positions 0 to 4 are five members.", "Add ~REV~ to start from the highest score and ~WITHSCORES~ to include the scores.", "~ZRANGE leaderboard:spend 0 4 REV WITHSCORES~"],
    starter: "ZCARD leaderboard:spend\nZRANGE leaderboard:spend 0 4",
    setup: (ctx, shop) => { const list = spend(shop); const out = []; for (let i = 0; i < list.length; i += 20) out.push(`ZADD leaderboard:spend ${list.slice(i, i + 20).map(([id, v]) => `${v} customer:${id}`).join(" ")}`); return out; },
    solution: "ZRANGE leaderboard:spend 0 4 REV WITHSCORES",
    debrief: `A sorted set keeps unique members ordered by score, so the top N, a member's rank and a score range are all direct reads. ~ZINCRBY~ updates a score and re-ranks in one step.

Ask where one customer stands: ~ZREVRANK leaderboard:spend customer:1~, and 0 would be first place.

**Not only leaderboards.** The score can be anything numeric:
- a **timestamp**: a feed of recent items, or a delay queue where a worker asks for everything with a score up to *now*;
- a **priority**: a queue served most urgent first;
- a **timestamp per request**: a sliding-window rate limiter that removes old entries by score range and counts what is left.

**The leaderboard is a copy.** The truth about what customers spent is the orders table. This structure is a fast view of it that the application must keep in step, by a ~ZINCRBY~ whenever an order is paid, or by rebuilding it on a schedule. Keeping a copy in step with its source is the subject of the last two lessons.`,
  },

  {
    id: "k-aside",
    title: "Cache-Aside",
    level: 3, time: 15, slug: "check_the_cache_first",
    tags: ["cache-aside", "cache miss", "TTL", "JSON"],
    mode: "verify",
    objective: "Play the application. Product pages need products 7 and 12, and neither is in the cache. For each: read the row from the database with DB.GET, then store that exact JSON in the cache under cache:product:<id> with a 300 second expiry.",
    lesson: `The most common job a key-value store has is standing in front of a slower database as a **cache**.

### The pattern
Every read goes through the same three steps. It is called **cache-aside** (or lazy loading), and the application does all of it:

~~~
1. GET cache:product:7
2a. a value came back          → a HIT. Use it. Done.
2b. (nil)                      → a MISS. Read the row from the database,
3.                               SET it in the cache with a TTL, then use it.
~~~
The first visitor to a product page pays for the database query. Everyone after them, until the key expires, is served from memory.

~~~diagram
{"type": "sequence", "actors": ["App", "Cache", "Database"], "steps": [{"from": 0, "to": 1, "text": "GET cache:product:7"}, {"from": 1, "to": 0, "text": "(nil): a miss", "dashed": true, "tone": "warn"}, {"from": 0, "to": 2, "text": "read product 7"}, {"from": 2, "to": 0, "text": "the row", "dashed": true}, {"from": 0, "to": 1, "text": "SET … EX 300", "tone": "good"}, {"note": "the next request, within 5 minutes"}, {"from": 0, "to": 1, "text": "GET cache:product:7"}, {"from": 1, "to": 0, "text": "a hit", "dashed": true, "tone": "good"}, {"note": "not asked", "at": 2, "tone": "dim"}], "caption": "The application does all the work: it asks the cache first, and only on a miss goes to the database and then stores what it found. The cache and the database never talk to each other."}
~~~

### This console's database
The cache lives here; the product rows live in a SQL database that the application would query. To let you play the application, this console has two **lesson-only commands that are not part of Redis**:

| Lesson command | Stands for |
|---|---|
| ~DB.GET products 7~ | ~SELECT * FROM products WHERE product_id = 7~, returned as JSON |
| ~DB.SET products 7 price 19~ | ~UPDATE products SET price = 19 WHERE product_id = 7~ |

### Try a hit and a miss
Run the starter: product 3 is cached, product 7 is not.

### Filling the cache
Copy the JSON that ~DB.GET~ returns and store it as the value. Single quotes keep the inner double quotes intact:
~~~
SET cache:product:3 '{"product_id":3,"name":"Locking Carabiner","price":12.5,"stock":220}' EX 300
~~~
(Pasting the reply exactly as printed, with its outer double quotes and backslashes, works too.)

### Why the TTL
The cached copy starts going out of date the moment it is written. The TTL is a promise about how wrong it can be: with ~EX 300~, never more than five minutes behind, whatever else fails.`,
    hints: ["~DB.GET products 7~ prints the row as JSON. That text is the value to cache.", `~${SET_JSON(7, 300)}~`, "Do the same for product 12 with ~DB.GET products 12~, then check with ~GET cache:product:12~ and ~TTL cache:product:12~."],
    starter: "GET cache:product:3\nGET cache:product:7",
    db: DB,
    setup: () => [SET_JSON(3, 300)],
    checks: [
      { label: "cache:product:7 holds exactly what the database returns", same: ["GET cache:product:7", "DB.GET products 7"] },
      { label: "cache:product:7 expires within 300 seconds", cmd: "TTL cache:product:7", min: 1, max: 300 },
      { label: "cache:product:12 holds exactly what the database returns", same: ["GET cache:product:12", "DB.GET products 12"] },
      { label: "cache:product:12 expires within 300 seconds", cmd: "TTL cache:product:12", min: 1, max: 300 },
    ],
    solution: `${SET_JSON(7, 300)}\n${SET_JSON(12, 300)}`,
    debrief: `Cache-aside: look in the cache; on a miss, read the database, store the result with a TTL, and return it. The application runs the pattern, and the cache only ever holds copies.

**What to measure.** The **hit rate**, hits divided by all lookups, is the number that says whether a cache is earning its keep. A cache with a 20% hit rate is mostly overhead.

**Choosing the TTL** is choosing between freshness and load. Seconds for a stock count; hours for a product description; and ask what the worst outcome of a stale value is before picking.

**What can go wrong at scale:**
- **Stampede.** A popular key expires and a thousand requests all miss at once and all query the database. Fixes: a short lock so one request rebuilds while the others wait, or refreshing shortly before expiry.
- **Everything expiring together.** Keys loaded at the same moment with the same TTL all expire at the same moment. Add a little randomness to each TTL.
- **Caching nothing.** A lookup for an id that doesn't exist misses every time and hits the database every time. Cache the "not found" too, briefly.

**The rule that keeps you safe:** the cache must be disposable. If you could delete every key right now and the site would be slower but correct, it is a cache. If not, it has quietly become a database.`,
  },

  {
    id: "k-stale",
    title: "When Cache and Database Disagree",
    level: 4, time: 15, slug: "invalidate_on_write",
    tags: ["invalidation", "stale data", "write path", "consistency"],
    mode: "verify",
    objective: "Two problems. (1) Product 7's price was changed in the database, but cache:product:7 still holds the old row and won't expire for an hour: make the cache hold the current row, with an expiry of at most 300 seconds. (2) Product 9 has just sold out: set its stock to 0 in the database with DB.SET, and make sure the cache can't keep serving the old stock.",
    lesson: `Compare the two:
~~~
GET cache:product:7
DB.GET products 7
TTL cache:product:7
~~~
Someone changed the price in the database. The cache was filled before that, with a one-hour TTL, and the site will show the old price for most of the next hour. This is a **stale** cache, and it is the central problem of caching: there are now two copies of a fact, and only one of them was updated.

(~DB.GET~ and ~DB.SET~ are this console's lesson-only stand-ins for the application's SQL; they are not Redis commands.)

### The write path
Cache-aside told you what to do on a **read**. On a **write**, the standard rule is:

~~~
1. update the database
2. DELETE the cache key
~~~
That is **invalidation**. The next read misses, loads the fresh row and caches it. The application code that updated the price skipped step 2.

~~~diagram
{"type": "sequence", "actors": ["App", "Cache", "Database"], "steps": [{"from": 0, "to": 2, "text": "UPDATE price = 21.50"}, {"from": 2, "to": 0, "text": "ok", "dashed": true}, {"from": 0, "to": 1, "text": "DEL cache:product:7", "tone": "good"}, {"note": "a later read"}, {"from": 0, "to": 1, "text": "GET cache:product:7"}, {"from": 1, "to": 0, "text": "(nil): a miss", "dashed": true, "tone": "warn"}, {"from": 0, "to": 2, "text": "read product 7"}, {"from": 2, "to": 0, "text": "new price", "dashed": true, "tone": "good"}], "caption": "Write to the database first, then delete the cached copy. The next read misses, goes to the database and refills the cache with the new value."}
~~~

### Why delete, not update?
Writing the new value into the cache looks more efficient, and it has a race. Two requests update the same product at nearly the same time; their database writes land in one order and their cache writes in the other. The cache now holds the loser, and nothing will correct it until the TTL. A delete can't leave a wrong value behind: the worst case is one extra miss.

### Why the database first?
If you delete the cache first, a read can sneak in between your delete and your database write, miss, load the **old** row and cache it. Database, then cache.

### The TTL is still the backstop
Invalidation fails in ordinary ways: the application crashes between steps 1 and 2, the cache is briefly unreachable, a script updates the table directly. A TTL bounds the damage. A one-hour TTL on a price was the second mistake here.

### Your two jobs
For product 7 the database is already right: repair the cache. For product 9, do a write the correct way round.`,
    hints: ["Product 7: ~DEL cache:product:7~, then ~DB.GET products 7~ and cache what it returns with ~EX 300~, exactly as in the last lesson.", "Product 9: database first, ~DB.SET products 9 stock 0~, then ~DEL cache:product:9~.", `~${SET_JSON(7, 300, { price: 21.5 })}~`],
    starter: "GET cache:product:7\nDB.GET products 7\nTTL cache:product:7",
    db: DB,
    setup: () => [SET_JSON(7, 3600), SET_JSON(9, 3600), "DB.SET products 7 price 21.5"],
    checks: [
      { label: "cache:product:7 matches the database again", same: ["GET cache:product:7", "DB.GET products 7"] },
      { label: "cache:product:7 expires within 300 seconds", cmd: "TTL cache:product:7", min: 1, max: 300 },
      { label: "The database says product 9 has no stock", cmd: "DB.GET products 9", is: json(9, { stock: 0 }) },
      { label: "The cache holds no stale copy of product 9", same: ["GET cache:product:9", "DB.GET products 9"], orNil: true },
    ],
    solution: `DEL cache:product:7\n${SET_JSON(7, 300, { price: 21.5 })}\nDB.SET products 9 stock 0\nDEL cache:product:9`,
    debrief: `When data changes, update the database first, then delete the cache key; the next read reloads it. Keep a TTL on everything so that a missed invalidation is wrong for a bounded time.

**"There are only two hard things in computer science: cache invalidation and naming things."** It is a joke with a point. The difficulty is not the DEL; it is finding every place data changes and every cached thing derived from it. A product's price lives in ~cache:product:7~, and perhaps also in a cached category page, a cached search result and a cached basket.

**Ways teams cope:**
- **Keep cached things small and keyed by id,** so one change maps to one key.
- **Version the key** (~cache:product:7:v42~): a change makes a new key and the old one simply ages out.
- **Change data capture:** a process reads the database's own change log and issues the deletes, so no application code path can forget.
- **Don't cache it.** If a value must never be stale (a balance, the stock at the moment of purchase), read the database. Caches are for data where slightly old is acceptable.

**Other patterns you'll hear named:** *write-through* (the application writes cache and database together on every write) and *write-behind* (write the cache now, the database later: fast, and data is lost if the cache dies first). Cache-aside with delete-on-write is the default because its failure mode is the mildest.`,
  },
];
