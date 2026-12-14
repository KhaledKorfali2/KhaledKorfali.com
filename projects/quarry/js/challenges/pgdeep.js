// Course: PostgreSQL, second track. The features people mean when they say
// "we use Postgres for that": recursion, LATERAL, window frames, materialized
// views, partitioning, row locks, row-level security and full-text search.
// Engine: real PostgreSQL 17 (PGlite).

const LIVE_REVENUE = "SELECT sum(oi.quantity * oi.unit_price) FROM order_items oi JOIN orders o USING (order_id) WHERE o.status <> 'cancelled'";
const STALE = [
  "CREATE MATERIALIZED VIEW category_sales AS SELECT c.category_id, c.name, sum(oi.quantity * oi.unit_price) AS revenue FROM categories c JOIN products p USING (category_id) JOIN order_items oi USING (product_id) JOIN orders o USING (order_id) WHERE o.status <> 'cancelled' GROUP BY c.category_id, c.name",
  "INSERT INTO orders (customer_id, order_date, status) VALUES (1, '2025-06-30', 'paid')",
  "INSERT INTO order_items (order_id, product_id, quantity, unit_price) SELECT max(order_id), 1, 3, 100.00 FROM orders",
];
const NOTES = [
  "CREATE TABLE support_notes (note_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, agent text NOT NULL, customer_id integer NOT NULL REFERENCES customers, body text NOT NULL)",
  "INSERT INTO support_notes (agent, customer_id, body) VALUES ('ana', 3, 'Refund approved, waiting on the warehouse.'), ('ana', 9, 'Asked for a size exchange.'), ('ana', 14, 'Chargeback dispute, do not ship.'), ('ben', 3, 'Called twice about a late delivery.'), ('ben', 21, 'Wants an invoice with a company name.')",
  "CREATE ROLE ana LOGIN PASSWORD 'k4!Tm-long-random'",
  "CREATE ROLE ben LOGIN PASSWORD 'w9?Rc-long-random'",
  "GRANT SELECT, INSERT ON support_notes TO ana, ben",
];
const REVIEWS = [
  "CREATE TABLE reviews (review_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, product_id integer NOT NULL REFERENCES products, stars integer NOT NULL, body text NOT NULL)",
  `INSERT INTO reviews (product_id, stars, body) VALUES
(1, 2, 'The tent leaked at the seams on the first rainy night.'),
(1, 5, 'Pitched this tent in ten minutes. Solid in wind.'),
(2, 4, 'Roomy tent for four, and no leaks after a full weekend of rain.'),
(3, 3, 'Light shelter, but condensation is a problem.'),
(5, 1, 'Leaking badly. Two of our tents had the same faulty zipper.'),
(8, 5, 'These boots kept my feet dry crossing streams.'),
(8, 2, 'The boot sole started peeling after a month.'),
(14, 4, 'Rope handles well and the sheath is tough.'),
(20, 3, 'The pack is comfortable but the rain cover leaks.'),
(26, 5, 'Rain shell is properly waterproof, no leak anywhere.'),
(31, 4, 'Stove boils fast. The canister thread is a little stiff.'),
(34, 2, 'Filter clogged quickly and now it leaks from the cap.')`,
];

export default [
  {
    id: "gd-recursive",
    title: "Recursive CTEs",
    level: 4, time: 15, slug: "walk_the_tree",
    tags: ["WITH RECURSIVE", "hierarchies", "UNION ALL"],
    mode: "match",
    objective: "Return every employee with their place in the org chart: employee_id, title, depth (the chief executive is 1, their direct reports 2, and so on) and chain, the titles from the top down to that employee joined with ' > '.",
    lesson: `The employees table points at itself: ~manager_id~ is another employee's id. A self join climbs **one** level. To walk the whole tree, however deep it is, you need a query that feeds on its own output.

### The shape
~~~sql
WITH RECURSIVE name AS (
  -- 1. the anchor: where to start
  SELECT …
  UNION ALL
  -- 2. the step: join the table to the rows found so far
  SELECT … FROM some_table t JOIN name n ON …
)
SELECT * FROM name;
~~~
PostgreSQL runs the anchor once. Then it runs the step against the rows the previous round produced, again and again, until a round produces nothing.

### Counting with it
~~~sql
WITH RECURSIVE n AS (
  SELECT 1 AS i
  UNION ALL
  SELECT i + 1 FROM n WHERE i < 5
)
SELECT i FROM n;
~~~
The ~WHERE i < 5~ is what stops it. A step with no way to run dry loops until the server kills it.

### Walking a tree
The anchor is the root (the row with no manager). The step finds everyone whose manager is already in the result, and carries values down:

~~~sql
SELECT e.employee_id, c.depth + 1
FROM employees e
JOIN chain c ON e.manager_id = c.employee_id
~~~
Anything can be carried: a depth counter, a running total, or a text path built with ~c.chain || ' > ' || e.title~.

MySQL 8 has the same syntax. What's worth knowing in PostgreSQL is how often it is used: category trees, bill-of-materials, reply threads, graph walks.`,
    hints: ["The anchor selects the employee ~WHERE manager_id IS NULL~ with ~1 AS depth~ and ~title AS chain~.", "The step joins ~employees e~ to the CTE ~ON e.manager_id = c.employee_id~ and selects ~c.depth + 1~ and ~c.chain || ' > ' || e.title~.", "~WITH RECURSIVE chain AS (SELECT employee_id, title, 1 AS depth, title AS chain FROM employees WHERE manager_id IS NULL UNION ALL SELECT e.employee_id, e.title, c.depth + 1, c.chain || ' > ' || e.title FROM employees e JOIN chain c ON e.manager_id = c.employee_id) SELECT * FROM chain;~"],
    starter: "SELECT e.employee_id, e.title, m.title AS manager\nFROM employees e\nLEFT JOIN employees m ON m.employee_id = e.manager_id\nORDER BY e.employee_id;",
    solution: "WITH RECURSIVE chain AS (SELECT employee_id, title, 1 AS depth, title AS chain FROM employees WHERE manager_id IS NULL UNION ALL SELECT e.employee_id, e.title, c.depth + 1, c.chain || ' > ' || e.title FROM employees e JOIN chain c ON e.manager_id = c.employee_id) SELECT employee_id, title, depth, chain FROM chain;",
    debrief: `A recursive CTE has an anchor that runs once and a step that runs against the previous round's rows until a round comes back empty. It is how SQL walks a hierarchy of unknown depth.

**Guard against cycles.** If bad data ever made two employees each other's manager, the step would never run dry. PostgreSQL has a clause for exactly this:
~~~sql
WITH RECURSIVE chain AS ( … )
CYCLE employee_id SET is_cycle USING path
SELECT * FROM chain WHERE NOT is_cycle;
~~~
A cheap alternative is a depth limit in the step: ~WHERE c.depth < 20~.

**UNION vs UNION ALL.** ~UNION~ removes duplicate rows each round, which also stops some cycles but costs a comparison of every row. Use ~UNION ALL~ when the data is a real tree.`,
  },

  {
    id: "gd-lateral",
    title: "LATERAL Joins",
    level: 4, time: 15, slug: "for_each_row",
    tags: ["LATERAL", "top-n per group"],
    mode: "match",
    objective: "For every customer who has ordered, return their two most recent orders: customer_id, order_id, order_date. Newest date first; on a tie the higher order_id wins. A customer with one order appears once.",
    lesson: `A subquery in ~FROM~ normally can't see the other tables in the same ~FROM~. Put the word ~LATERAL~ in front and it can: the subquery is then run **once for each row** of the table to its left, like a loop.

~~~sql
SELECT c.customer_id, recent.order_id
FROM customers c
CROSS JOIN LATERAL (
  SELECT order_id
  FROM orders o
  WHERE o.customer_id = c.customer_id     -- refers to the outer row
  ORDER BY order_date DESC
  LIMIT 1
) AS recent;
~~~
Read it as: *for each customer, run this small query*. Because the inner query has its own ~ORDER BY~ and ~LIMIT~, this is the natural way to write "the top N per group".

~~~diagram
{"type": "join", "kind": "inner", "perLeft": 2, "label": "CROSS JOIN LATERAL ( … ORDER BY order_date DESC LIMIT 2 )", "left": {"name": "customers c", "cols": ["customer_id", "last_name"], "key": 0, "rows": [[1, "Okafor"], [2, "Lindqvist"], [3, "Marsh"]]}, "right": {"name": "orders o (newest first)", "cols": ["customer_id", "order_date"], "key": 0, "rows": [[2, "Jun 14"], [1, "Jun 09"], [2, "May 30"], [2, "Apr 02"], [1, "Mar 11"]]}, "caption": "The same picture as an ordinary join, with one change: each customer's subquery stops after its LIMIT. Lindqvist has three orders but only the newest two are taken. Marsh's subquery returns nothing, so CROSS JOIN LATERAL drops Marsh; LEFT JOIN LATERAL … ON true would keep the row with NULLs."}
~~~

### Keeping rows with no match
- ~CROSS JOIN LATERAL (…)~ drops outer rows whose subquery returns nothing, like an inner join.
- ~LEFT JOIN LATERAL (…) AS x ON true~ keeps them, with NULLs.

### Compared with what you know
- ~DISTINCT ON~ gives the top **one** per group. LATERAL gives the top **N**.
- A window function (~row_number() OVER (PARTITION BY …)~) also works, but it numbers every row before filtering. With an index on ~(customer_id, order_date)~, LATERAL does one short index scan per customer instead.

Functions that return rows can be used the same way: ~FROM products p, LATERAL unnest(p.tags) AS tag~. For functions the word LATERAL is optional.`,
    hints: ["~FROM customers c CROSS JOIN LATERAL ( … ) AS o~, where the subquery selects from orders ~WHERE customer_id = c.customer_id~.", "Inside the subquery: ~ORDER BY order_date DESC, order_id DESC LIMIT 2~.", "~SELECT c.customer_id, o.order_id, o.order_date FROM customers c CROSS JOIN LATERAL (SELECT order_id, order_date FROM orders WHERE customer_id = c.customer_id ORDER BY order_date DESC, order_id DESC LIMIT 2) AS o;~"],
    starter: "SELECT customer_id, order_id, order_date\nFROM orders\nORDER BY customer_id, order_date DESC\nLIMIT 12;",
    solution: "SELECT c.customer_id, o.order_id, o.order_date FROM customers c CROSS JOIN LATERAL (SELECT order_id, order_date FROM orders WHERE customer_id = c.customer_id ORDER BY order_date DESC, order_id DESC LIMIT 2) AS o;",
    debrief: `~LATERAL~ lets a subquery in FROM refer to the tables before it, so it runs once per outer row. It is the cleanest way to ask for the top N rows per group.

It is also how you reuse a calculation without repeating it:
~~~sql
SELECT oi.order_id, t.line_total, t.line_total * 0.2 AS tax
FROM order_items oi
CROSS JOIN LATERAL (SELECT oi.quantity * oi.unit_price AS line_total) AS t;
~~~
MySQL added LATERAL in 8.0.14; SQLite has no equivalent. In SQL Server the same idea is spelled ~CROSS APPLY~ and ~OUTER APPLY~.`,
  },

  {
    id: "gd-frames",
    title: "Window Frames",
    level: 4, time: 15, slug: "moving_window",
    tags: ["ROWS BETWEEN", "moving average", "window frame"],
    mode: "match", ordered: true,
    objective: "For each month with sales, return month (as 'YYYY-MM'), revenue (the sum of quantity × unit_price for orders that aren't cancelled), and moving_avg: the average revenue of that month and the two months before it, rounded to 2 decimals. Oldest month first.",
    lesson: `A window function looks at a set of rows around the current one. So far you've controlled that set with ~PARTITION BY~ and ~ORDER BY~. The **frame** is the third control: which rows of the partition, relative to the current row, are included.

~~~sql
avg(revenue) OVER (
  ORDER BY month
  ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
)
~~~
That is a three-row moving average: the current row and the two before it. The first row has nothing before it, so its average is over one row; the second, over two.

### Frame boundaries
| Boundary | Meaning |
|---|---|
| ~UNBOUNDED PRECEDING~ | the first row of the partition |
| ~n PRECEDING~ | n rows before the current one |
| ~CURRENT ROW~ | the current row |
| ~n FOLLOWING~ | n rows after |
| ~UNBOUNDED FOLLOWING~ | the last row of the partition |

### The default that surprises people
With an ~ORDER BY~ and no frame, the frame is ~RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW~. That is why ~sum(x) OVER (ORDER BY d)~ is a running total. But ~RANGE~ treats rows with **equal** sort values as one group, so two rows with the same date both get the total that includes both. Say ~ROWS~ when you mean rows.

It is also why ~last_value(x) OVER (ORDER BY d)~ returns the current row: the default frame ends there. Extend it with ~ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING~.

### Building this one
Aggregate to one row per month first, in a CTE, then apply the window to that. ~to_char(order_date, 'YYYY-MM')~ gives the month label.`,
    hints: ["Start with a CTE: ~SELECT to_char(o.order_date, 'YYYY-MM') AS month, sum(oi.quantity * oi.unit_price) AS revenue FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled' GROUP BY 1~.", "Then ~round(avg(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2)~.", "~WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, sum(oi.quantity * oi.unit_price) AS revenue FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled' GROUP BY 1) SELECT month, revenue, round(avg(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS moving_avg FROM m ORDER BY month;~"],
    starter: "SELECT to_char(o.order_date, 'YYYY-MM') AS month,\n       sum(oi.quantity * oi.unit_price) AS revenue\nFROM orders o\nJOIN order_items oi USING (order_id)\nWHERE o.status <> 'cancelled'\nGROUP BY 1\nORDER BY 1;",
    solution: "WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, sum(oi.quantity * oi.unit_price) AS revenue FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled' GROUP BY 1) SELECT month, revenue, round(avg(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS moving_avg FROM m ORDER BY month;",
    debrief: `The frame says which rows around the current one a window function sees. ~ROWS BETWEEN 2 PRECEDING AND CURRENT ROW~ is a three-row moving window; with ORDER BY and no frame you get everything from the start to the current row.

Two more frame tools PostgreSQL has:
- **Range by value.** ~RANGE BETWEEN INTERVAL '7 days' PRECEDING AND CURRENT ROW~ over a date column is a true seven-day window, even when some days have no rows. ~ROWS 6 PRECEDING~ would silently reach further back.
- **Named windows.** When several functions share a definition, name it once: ~SELECT sum(x) OVER w, avg(x) OVER w FROM t WINDOW w AS (ORDER BY d ROWS 2 PRECEDING)~.

A moving average over months only means what it says if every month is present. To fill gaps, generate the months with ~generate_series~ and LEFT JOIN the data to them.`,
  },

  {
    id: "gd-matview",
    title: "Materialized Views",
    level: 3, time: 15, slug: "stored_answers",
    tags: ["MATERIALIZED VIEW", "REFRESH", "CONCURRENTLY"],
    mode: "verify",
    objective: "The category_sales materialized view is out of date: an order was placed after it was built. Bring it up to date, and give it a unique index on category_id so it can be refreshed without blocking readers. Then create a second materialized view, customer_totals, with one row per customer who has ordered: customer_id, orders (how many) and spent (quantity × unit_price over orders that aren't cancelled; 0 if all were cancelled).",
    lesson: `A view is a saved query: every time you read it, the query runs again. A **materialized view** stores the result. Reading it is as fast as reading a table, and it is as fresh as the last time someone refreshed it.

~~~sql
CREATE MATERIALIZED VIEW daily_orders AS
SELECT order_date, count(*) AS orders
FROM orders
GROUP BY order_date;

SELECT * FROM daily_orders;            -- reads stored rows
REFRESH MATERIALIZED VIEW daily_orders; -- runs the query again and replaces them
~~~
Nothing refreshes it for you. New orders do not appear until the next ~REFRESH~.

### Refreshing without blocking
A plain ~REFRESH~ locks the view: nobody can read it until the new result is ready. On a dashboard that refreshes every few minutes, that hurts.

~~~sql
CREATE UNIQUE INDEX ON daily_orders (order_date);
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_orders;
~~~
~CONCURRENTLY~ builds the new result on the side and swaps in only the rows that changed, so readers carry on. It needs a **unique index** on the view to match old rows with new ones. Without one it refuses to run.

### Looking around
~\\dm~ lists materialized views. They can be indexed like tables, which ordinary views cannot.

Compare what the view holds with the live data before you start:
~~~sql
SELECT sum(revenue) FROM category_sales;
~~~`,
    hints: ["~REFRESH MATERIALIZED VIEW category_sales;~ brings it up to date. ~CREATE UNIQUE INDEX ON category_sales (category_id);~ adds the index.", "For customer_totals, join orders to order_items with a LEFT JOIN so customers whose orders have no lines still count, and use ~count(DISTINCT o.order_id)~.", "~CREATE MATERIALIZED VIEW customer_totals AS SELECT o.customer_id, count(DISTINCT o.order_id) AS orders, coalesce(sum(oi.quantity * oi.unit_price) FILTER (WHERE o.status <> 'cancelled'), 0) AS spent FROM orders o LEFT JOIN order_items oi USING (order_id) GROUP BY o.customer_id;~"],
    starter: "\\dm\nSELECT sum(revenue) AS in_the_view FROM category_sales;",
    setup: () => STALE,
    checks: [
      { label: "category_sales matches the live data", sql: `SELECT (SELECT sum(revenue) FROM category_sales) = (${LIVE_REVENUE})`, is: true },
      { label: "category_sales has a unique index on category_id", sql: "SELECT count(*) FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = i.indkey[0] WHERE c.relname = 'category_sales' AND i.indisunique AND i.indnatts = 1 AND a.attname = 'category_id'", is: 1 },
      { label: "customer_totals is a materialized view", sql: "SELECT count(*) FROM pg_matviews WHERE matviewname = 'customer_totals'", is: 1 },
      { label: "customer_totals has one row per customer who has ordered", sql: "SELECT count(*) FROM customer_totals", expect: "SELECT count(DISTINCT customer_id) FROM orders" },
      { label: "Its orders column adds up to every order", sql: "SELECT sum(orders) FROM customer_totals", expect: "SELECT count(*) FROM orders" },
      { label: "Its spent column adds up to the live revenue", sql: `SELECT (SELECT sum(spent) FROM customer_totals) = (${LIVE_REVENUE})`, is: true },
    ],
    solution: "REFRESH MATERIALIZED VIEW category_sales; CREATE UNIQUE INDEX ON category_sales (category_id); CREATE MATERIALIZED VIEW customer_totals AS SELECT o.customer_id, count(DISTINCT o.order_id) AS orders, coalesce(sum(oi.quantity * oi.unit_price) FILTER (WHERE o.status <> 'cancelled'), 0) AS spent FROM orders o LEFT JOIN order_items oi USING (order_id) GROUP BY o.customer_id;",
    debrief: `A materialized view stores a query's result, so reads are fast and the data is only as fresh as the last REFRESH. ~REFRESH … CONCURRENTLY~ keeps it readable during a refresh and needs a unique index.

**When to reach for one:** an expensive aggregate that many people read and that can be a few minutes old, such as a dashboard total or a leaderboard.

**When not to:** anything that must be exact right now (stock, balances), or a query that is already fast. A stale number that looks live is worse than a slow one.

**What PostgreSQL does not do** is refresh incrementally or on a schedule. Teams schedule the refresh with cron or the ~pg_cron~ extension, or keep a summary table up to date themselves with triggers or batch jobs. MySQL has no materialized views at all; there, the summary table is the only option.`,
  },

  {
    id: "gd-partition",
    title: "Partitioned Tables",
    level: 4, time: 18, slug: "split_by_range",
    tags: ["PARTITION BY RANGE", "partition pruning"],
    mode: "verify",
    objective: "Create a table order_archive (order_id integer, order_date date, status text) partitioned by range on order_date, with one partition per calendar year the orders cover, and copy every row of orders into it.",
    lesson: `A partitioned table looks like one table and is stored as several. Each row is routed to a **partition** by the value of a column, most often a date.

~~~sql
CREATE TABLE events (
  event_id   bigint,
  created_at date NOT NULL,
  kind       text
) PARTITION BY RANGE (created_at);

CREATE TABLE events_2025 PARTITION OF events
  FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
~~~
- The parent holds no rows itself.
- ~FROM~ is inclusive, ~TO~ is exclusive, so consecutive partitions share a boundary date without overlapping.
- An insert into the parent lands in the right partition. A row that fits no partition is **rejected**, unless you add a ~DEFAULT~ partition.

### Why bother
- **Pruning.** A query with ~WHERE created_at >= '2025-03-01'~ only touches the partitions that can hold matching rows. Run EXPLAIN and the others are simply absent from the plan.
- **Cheap deletion.** Removing a year is ~DROP TABLE events_2023~: instant, no million-row DELETE, no bloat.
- **Smaller indexes**, one per partition.

Other strategies are ~PARTITION BY LIST (country)~ and ~PARTITION BY HASH (customer_id)~.

### Your task
Find the range first:
~~~sql
SELECT min(order_date), max(order_date) FROM orders;
~~~
Then create the parent, one partition for each year, and fill it with ~INSERT INTO order_archive SELECT … FROM orders~. ~\\d order_archive~ shows the partition key.`,
    hints: ["~CREATE TABLE order_archive (order_id integer, order_date date, status text) PARTITION BY RANGE (order_date);~", "The orders cover 2024 and 2025: ~CREATE TABLE order_archive_2024 PARTITION OF order_archive FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');~ and the same for 2025.", "Finish with ~INSERT INTO order_archive SELECT order_id, order_date, status FROM orders;~"],
    starter: "SELECT min(order_date), max(order_date)\nFROM orders;",
    checks: [
      { label: "order_archive is a partitioned table", sql: "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'order_archive' AND c.relkind = 'p'", is: 1 },
      { label: "It is partitioned by range on order_date", sql: "SELECT pg_get_partkeydef('order_archive'::regclass)", is: "RANGE (order_date)" },
      { label: "It holds every order", sql: "SELECT count(*) FROM order_archive", expect: "SELECT count(*) FROM orders" },
      { label: "There is one partition per year of orders", sql: "SELECT count(DISTINCT tableoid) FROM order_archive", expect: "SELECT count(DISTINCT extract(year FROM order_date)) FROM orders" },
      { label: "No partition mixes years", sql: "SELECT count(*) FROM (SELECT tableoid FROM order_archive GROUP BY tableoid HAVING count(DISTINCT extract(year FROM order_date)) > 1) x", is: 0 },
    ],
    solution: "CREATE TABLE order_archive (order_id integer, order_date date, status text) PARTITION BY RANGE (order_date); CREATE TABLE order_archive_2024 PARTITION OF order_archive FOR VALUES FROM ('2024-01-01') TO ('2025-01-01'); CREATE TABLE order_archive_2025 PARTITION OF order_archive FOR VALUES FROM ('2025-01-01') TO ('2026-01-01'); INSERT INTO order_archive SELECT order_id, order_date, status FROM orders;",
    debrief: `A partitioned table routes each row to a child table by a key, usually a date range. Queries that filter on the key skip the partitions that can't match, and dropping old data becomes dropping a partition.

See the pruning for yourself:
~~~sql
EXPLAIN SELECT * FROM order_archive WHERE order_date >= '2025-03-01';
~~~
Only the 2025 partition is scanned.

**The costs.** A primary key or unique constraint must include the partition key, so ~PRIMARY KEY (order_id)~ alone is not allowed here; it would have to be ~(order_id, order_date)~. Someone has to create next year's partition before the first row for it arrives (the ~pg_partman~ extension automates this). And a query that doesn't filter on the key scans every partition.

**When it is worth it:** tables in the hundreds of millions of rows with a natural time axis, where old data is archived or dropped. For a table that fits comfortably in memory, an index does the job with none of the upkeep.`,
  },

  {
    id: "gd-locks",
    title: "MVCC and Row Locks",
    level: 4, time: 18, slug: "claim_one_row",
    tags: ["MVCC", "FOR UPDATE", "SKIP LOCKED", "transactions"],
    mode: "verify",
    objective: "Act as one worker in an order-processing queue. In a single transaction: lock the oldest pending order (earliest order_date, then lowest order_id) with SELECT … FOR UPDATE SKIP LOCKED, mark that order 'paid', and commit.",
    lesson: `### How PostgreSQL lets readers and writers coexist
PostgreSQL never overwrites a row in place. An ~UPDATE~ writes a **new version** of the row and marks the old one as ended. Each transaction sees the versions that were committed when it took its snapshot. This is **MVCC**, multi-version concurrency control, and its headline benefit is: *readers never block writers, and writers never block readers.*

You can see the bookkeeping. Every row has hidden columns:
~~~sql
SELECT xmin, ctid, order_id, status FROM orders WHERE order_id = 1;
~~~
~xmin~ is the id of the transaction that created this version; ~ctid~ is its physical position. Update the row and select again: both change, because it is a new version. The old versions are cleaned up later by **VACUUM**, which normally runs by itself.

~~~diagram
{"type": "sequence", "actors": ["Session A", "row: stock", "Session B"], "steps": [{"from": 0, "to": 1, "text": "BEGIN; UPDATE … = 9"}, {"note": "new version, uncommitted", "at": 1, "tone": "warn"}, {"from": 2, "to": 1, "text": "SELECT stock"}, {"from": 1, "to": 2, "text": "10 (the old version)", "dashed": true, "tone": "good"}, {"from": 0, "to": 1, "text": "COMMIT"}, {"from": 2, "to": 1, "text": "SELECT stock"}, {"from": 1, "to": 2, "text": "9", "dashed": true}], "caption": "The update does not overwrite the row. It writes a new version next to the old one, and a reader is handed the newest version that was committed when it looked. Session B never waits and never sees a half-finished change."}
~~~

### Writers still queue behind writers
Two transactions updating the **same row** can't both win. The second waits for the first to commit or roll back. That is a row lock, taken automatically by UPDATE and DELETE.

### Taking a lock on purpose
Read-then-write logic has a gap: you SELECT a row, decide, then UPDATE it, and someone else changed it in between. Close the gap by locking when you read:

~~~sql
BEGIN;
SELECT stock FROM products WHERE product_id = 7 FOR UPDATE;
-- nobody else can change or lock this row until we finish
UPDATE products SET stock = stock - 1 WHERE product_id = 7;
COMMIT;
~~~
The lock lasts until COMMIT or ROLLBACK. Outside a transaction it is released at once, so it protects nothing.

### A queue with SKIP LOCKED
Ten workers all want "the next pending job". With plain ~FOR UPDATE~ nine of them wait on the row the first one took. ~SKIP LOCKED~ makes each worker pass over rows that are already locked and take the next one:

~~~sql
SELECT order_id FROM orders
WHERE status = 'pending'
ORDER BY order_date, order_id
LIMIT 1
FOR UPDATE SKIP LOCKED;
~~~
Each worker gets a different row and nobody waits. (~NOWAIT~ is the other option: fail immediately instead of waiting.)

This console is one connection, so you can't watch a second session wait. The checklist confirms that a row lock was taken inside a transaction and that the right order was claimed.`,
    hints: ["Run ~BEGIN;~ then the SELECT from the lesson ending in ~FOR UPDATE SKIP LOCKED~, and note the order_id it returns.", "Still inside the transaction: ~UPDATE orders SET status = 'paid' WHERE order_id = …;~ with the id you were given, then ~COMMIT;~.", "All in one statement, a CTE does the claim: ~BEGIN; WITH next AS (SELECT order_id FROM orders WHERE status = 'pending' ORDER BY order_date, order_id LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE orders SET status = 'paid' WHERE order_id IN (SELECT order_id FROM next); COMMIT;~"],
    starter: "SELECT xmin, ctid, order_id, order_date, status\nFROM orders\nWHERE status = 'pending'\nORDER BY order_date, order_id;",
    checks: [
      { label: "A row lock (FOR UPDATE) was taken inside a transaction", stat: "rowlocks", min: 1 },
      { label: "The transaction was committed", stat: "commits", min: 1 },
      { label: "No transaction is left open", stat: "open", max: 0 },
      { label: "Exactly one pending order was claimed", sql: "SELECT count(*) FROM orders WHERE status = 'pending'", expect: "SELECT count(*) - 1 FROM orders WHERE status = 'pending'" },
      { label: "It was the oldest one", sql: "SELECT order_id FROM orders WHERE status = 'pending' ORDER BY order_date, order_id LIMIT 1", expect: "SELECT order_id FROM orders WHERE status = 'pending' ORDER BY order_date, order_id LIMIT 1 OFFSET 1" },
    ],
    solution: "BEGIN; WITH next AS (SELECT order_id FROM orders WHERE status = 'pending' ORDER BY order_date, order_id LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE orders SET status = 'paid' WHERE order_id IN (SELECT order_id FROM next); COMMIT;",
    debrief: `PostgreSQL keeps several versions of a row (MVCC), so readers and writers don't block each other; only writers to the same row queue. ~SELECT … FOR UPDATE~ takes that row lock early, and ~SKIP LOCKED~ turns a table into a work queue many workers can share.

**Isolation levels** decide what a transaction sees while others commit:
- ~READ COMMITTED~ (the default): each statement sees what was committed when that statement began.
- ~REPEATABLE READ~: the whole transaction sees one snapshot. A conflicting write fails with a serialization error, and the application retries.
- ~SERIALIZABLE~: the result is as if transactions had run one at a time, again with retries.

**Deadlocks.** If A locks row 1 then wants row 2 while B holds 2 and wants 1, PostgreSQL detects it and cancels one. The cure is to lock rows in a consistent order everywhere.

**The price of MVCC** is dead row versions. Autovacuum removes them; a transaction left open for hours stops it from doing so, and tables bloat. "Idle in transaction" sessions are one of the first things to look for on a slow PostgreSQL server.`,
  },

  {
    id: "gd-rls",
    title: "Row-Level Security",
    level: 4, time: 15, slug: "rows_you_may_see",
    tags: ["ROW LEVEL SECURITY", "CREATE POLICY", "least privilege"],
    mode: "verify",
    objective: "Support agents ana and ben can both read and insert into support_notes, and today each can see the other's notes. Turn on row-level security and add a policy so that each agent can only see, and only insert, rows where agent is their own role name.",
    lesson: `~GRANT~ decides which **tables** a role can use. Row-level security (RLS) decides which **rows**. It is enforced by the server on every query, whatever the application forgets to filter.

### Two steps
~~~sql
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_documents ON documents
  USING (owner = current_user);
~~~
1. Enabling RLS with no policy hides **every** row from ordinary roles. Deny by default.
2. A policy adds rows back. ~USING~ is a condition that is silently added to every query on the table: rows where it is false are invisible, and can't be updated or deleted either.

~current_user~ is the role running the query.

### Reads and writes
- ~USING (…)~ filters rows that already exist: SELECT, UPDATE, DELETE.
- ~WITH CHECK (…)~ tests rows being written: INSERT, and the new version in an UPDATE.
- If you give only ~USING~, the same condition is used for ~WITH CHECK~. So the policy above also stops a user inserting a document owned by someone else.

A policy can be limited: ~FOR SELECT~, ~FOR INSERT~, ~TO some_role~.

### Trying it
You are connected as the owner of the table, and **owners and superusers bypass RLS**. To see what an agent sees, become them:
~~~sql
SET ROLE ana;
SELECT * FROM support_notes;
RESET ROLE;
~~~
Do this before and after your change.`,
    hints: ["~ALTER TABLE support_notes ENABLE ROW LEVEL SECURITY;~ After this, ana sees nothing until a policy exists.", "~CREATE POLICY own_notes ON support_notes USING (agent = current_user);~", "Check with ~SET ROLE ana; SELECT * FROM support_notes; RESET ROLE;~ (three rows). Remember ~RESET ROLE~ before changing the table again."],
    starter: "SET ROLE ana;\nSELECT * FROM support_notes;\nRESET ROLE;",
    setup: () => NOTES,
    checks: [
      { label: "Row-level security is enabled on support_notes", sql: "SELECT relrowsecurity FROM pg_class WHERE relname = 'support_notes'", is: true },
      { label: "ana sees only her 3 notes", pre: ["SET ROLE ana"], sql: "SELECT count(*) || '/' || count(*) FILTER (WHERE agent = 'ana') FROM support_notes", is: "3/3" },
      { label: "ben sees only his 2 notes", pre: ["SET ROLE ben"], sql: "SELECT count(*) || '/' || count(*) FILTER (WHERE agent = 'ben') FROM support_notes", is: "2/2" },
      { label: "ana cannot insert a note in ben's name", pre: ["SET ROLE ana"], rejects: "INSERT INTO support_notes (agent, customer_id, body) VALUES ('ben', 1, 'forged')" },
      { label: "ana can still insert her own notes", pre: ["SET ROLE ana", "INSERT INTO support_notes (agent, customer_id, body) VALUES ('ana', 1, 'follow-up')"], sql: "SELECT count(*) FROM support_notes", is: 4 },
    ],
    solution: "ALTER TABLE support_notes ENABLE ROW LEVEL SECURITY; CREATE POLICY own_notes ON support_notes USING (agent = current_user);",
    debrief: `Row-level security makes the server filter rows per role: enable it on the table, then add policies whose ~USING~ condition says which rows are visible and whose ~WITH CHECK~ condition says which rows may be written.

**Why it matters.** Without it, "users only see their own data" is a promise kept by every query in the application remembering its WHERE clause. One forgotten filter is a data leak. With RLS the rule lives in one place and applies to every query, report and ad-hoc session.

**Multi-tenant applications** usually connect as one role, so ~current_user~ can't tell tenants apart. The common pattern is a setting the application sets per request:
~~~sql
CREATE POLICY tenant_rows ON invoices
  USING (tenant_id = current_setting('app.tenant_id')::int);
~~~

**Things to remember:** the table owner bypasses policies unless you ~ALTER TABLE … FORCE ROW LEVEL SECURITY~; superusers always bypass them; and several permissive policies on a table are combined with OR.`,
  },

  {
    id: "gd-fts",
    title: "Full-Text Search",
    level: 4, time: 15, slug: "words_not_strings",
    tags: ["tsvector", "tsquery", "@@", "GIN"],
    mode: "match",
    objective: "From reviews, return review_id and product_id for every review that mentions both a leak in any form (leak, leaks, leaked, leaking) and a tent (tent or tents).",
    lesson: `~LIKE '%leak%'~ matches characters. It can't rank results, it can't use an ordinary index, and it needs a separate pattern for every word form. PostgreSQL has a real text search engine built in.

### Two types
- A **tsvector** is a document reduced to its searchable words:
~~~sql
SELECT to_tsvector('english', 'The tents were leaking badly');
-- 'bad':5 'leak':4 'tent':2
~~~
Words are lower-cased, common ones (*the*, *were*) are dropped, and the rest are **stemmed**: *tents* → *tent*, *leaking* → *leak*.

- A **tsquery** is what you are looking for, with operators: ~&~ and, ~|~ or, ~!~ not, ~<->~ followed by.
~~~sql
SELECT to_tsquery('english', 'leaking & tents');
-- 'leak' & 'tent'
~~~
The query is stemmed the same way, which is why any form of the word finds any other form.

### Matching
The ~@@~ operator asks: does this document match this query?
~~~sql
SELECT review_id
FROM reviews
WHERE to_tsvector('english', body) @@ to_tsquery('english', 'boot & !sole');
~~~

For text typed by a person, use ~websearch_to_tsquery('english', 'rain cover -tent')~, which understands quotes and minus signs and never raises a syntax error.

### Ranking
~ts_rank(vector, query)~ scores how well a document matches, so you can ~ORDER BY~ relevance.`,
    hints: ["Look at the data first: ~SELECT review_id, body FROM reviews;~ and try ~SELECT to_tsvector('english', body) FROM reviews;~", "The condition is ~to_tsvector('english', body) @@ to_tsquery('english', 'leak & tent')~.", "~SELECT review_id, product_id FROM reviews WHERE to_tsvector('english', body) @@ to_tsquery('english', 'leak & tent');~"],
    starter: "SELECT review_id, product_id, body\nFROM reviews\nWHERE body LIKE '%leak%';",
    setup: () => REVIEWS,
    solution: "SELECT review_id, product_id FROM reviews WHERE to_tsvector('english', body) @@ to_tsquery('english', 'leak & tent');",
    debrief: `Full-text search compares stemmed words, not characters: ~to_tsvector~ turns text into searchable words, ~to_tsquery~ does the same for the search, and ~@@~ matches them.

The LIKE version missed the review that starts "Leaking" (capital L) and would have needed a second pattern for the tent. The text search found all three matching reviews with one condition.

**Make it fast.** As written, every row is converted on every search. Store the vector and index it:
~~~sql
ALTER TABLE reviews ADD COLUMN search tsvector
  GENERATED ALWAYS AS (to_tsvector('english', body)) STORED;
CREATE INDEX ON reviews USING GIN (search);

SELECT review_id FROM reviews WHERE search @@ to_tsquery('english', 'leak');
~~~
A **GIN** index maps each word to the rows that contain it, which is how search engines work.

**Where it stops.** It handles stemming, ranking and phrase search in one language at a time. It does not do typo tolerance (the ~pg_trgm~ extension helps) or meaning: a search for *waterproof* won't find *kept my feet dry*. That is what the vector course is for.`,
  },
];
