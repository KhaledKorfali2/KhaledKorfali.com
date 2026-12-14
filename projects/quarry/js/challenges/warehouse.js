// Course: Data Modelling and Warehousing. Star schemas, facts and dimensions,
// subtotals, slowly changing dimensions and repeatable loads, on real
// PostgreSQL 17 (PGlite). A warehouse engine stores data differently (by
// column); the modelling is the same, and the lessons say where they differ.

const LIVE = "FROM order_items oi JOIN orders o USING (order_id) WHERE o.status <> 'cancelled'";
const STAR = [
  "CREATE TABLE dim_product (product_key integer PRIMARY KEY, name text NOT NULL, category text NOT NULL)",
  "INSERT INTO dim_product SELECT p.product_id, p.name, c.name FROM products p JOIN categories c USING (category_id)",
  "CREATE TABLE dim_date (date_key date PRIMARY KEY, year integer NOT NULL, quarter integer NOT NULL, month integer NOT NULL)",
  "INSERT INTO dim_date SELECT d::date, extract(year FROM d), extract(quarter FROM d), extract(month FROM d) FROM generate_series((SELECT min(order_date) FROM orders), (SELECT max(order_date) FROM orders), interval '1 day') AS d",
  "CREATE TABLE fact_sales (order_id integer NOT NULL, product_key integer NOT NULL REFERENCES dim_product, date_key date NOT NULL REFERENCES dim_date, quantity integer NOT NULL, revenue numeric(10,2) NOT NULL)",
  `INSERT INTO fact_sales SELECT oi.order_id, oi.product_id, o.order_date, oi.quantity, oi.quantity * oi.unit_price ${LIVE}`,
];
const DIM_CUSTOMER = [
  "CREATE TABLE dim_customer (customer_key integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer_id integer NOT NULL, city text NOT NULL, country text NOT NULL, valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL DEFAULT true)",
  "INSERT INTO dim_customer (customer_id, city, country, valid_from) SELECT customer_id, city, country, signup_date FROM customers ORDER BY customer_id",
];
const DAILY_QUERY = "SELECT o.order_date, count(DISTINCT o.order_id) AS orders, sum(oi.quantity * oi.unit_price) AS revenue FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled'";
const DAILY = [
  "CREATE TABLE daily_sales (order_date date PRIMARY KEY, orders integer NOT NULL, revenue numeric(12,2) NOT NULL)",
  `INSERT INTO daily_sales ${DAILY_QUERY} AND o.order_date < '2025-06-01' GROUP BY o.order_date`,
  "INSERT INTO orders (customer_id, order_date, status) VALUES (2, '2025-05-20', 'paid')",
  "INSERT INTO order_items (order_id, product_id, quantity, unit_price) SELECT max(order_id), 3, 2, 75.00 FROM orders",
];

export default [
  {
    id: "w-star",
    title: "Facts and Dimensions",
    level: 4, time: 20, slug: "build_a_star",
    tags: ["star schema", "fact table", "dimension", "grain"],
    mode: "verify",
    objective: "Build a star schema for sales. dim_product(product_key, name, category): one row per product, product_key = product_id, category = the category's name. dim_date(date_key, year, quarter, month): one row per calendar day from the first order date to the last. fact_sales(order_id, product_key, date_key, quantity, revenue): one row per order line of orders that aren't cancelled, with revenue = quantity × unit_price, and foreign keys to both dimensions.",
    lesson: `The shop database you've used all along is built for **running the business**: many small reads and writes, each touching a few rows. It is normalized so every fact is stored once. That kind of system is called **OLTP** (online transaction processing).

**Analysis** asks different questions: revenue by category by quarter, over every order ever placed. Those queries read millions of rows and a handful of columns, and on a normalized schema each one needs four or five joins. A **data warehouse** keeps a second copy of the data, reshaped for those questions (**OLAP**).

### The star schema
Warehouse tables come in two kinds.

- A **fact table** records events: one row per thing that happened, holding numbers you add up (**measures**: quantity, revenue) and keys pointing at dimensions.
- **Dimension tables** describe the who, what, where and when: a product with its category already written in, a date with its year, quarter and month already worked out.

Draw it and the fact table sits in the middle with dimensions around it: a star.

### Grain first
Before any column, decide the **grain**: what exactly does one fact row mean? Here: *one product on one order*. Everything else follows. Mixing grains in one table (some rows per line, some per order) is the classic way to get totals that are quietly doubled.

### Dimensions are denormalized on purpose
In the shop, a product points to a category, which is another table. In ~dim_product~ the category **name** is a column. It repeats on every product in that category, and that is fine: dimensions are small, and analysts get their answer with one join instead of two.

### The date dimension
~dim_date~ has one row for **every** day, sold or not, built with ~generate_series~:
~~~sql
SELECT d::date, extract(year FROM d), extract(quarter FROM d), extract(month FROM d)
FROM generate_series(DATE '2024-01-01', DATE '2024-12-31', interval '1 day') AS d;
~~~
Having every day means a report can show the days with no sales, and attributes such as *is_holiday* or *fiscal_quarter* have somewhere to live.

### Loading
Each table is ~CREATE TABLE~ followed by ~INSERT INTO … SELECT~ from the shop tables. Create the dimensions first: the fact table's foreign keys need them.`,
    hints: ["~CREATE TABLE dim_product (product_key integer PRIMARY KEY, name text NOT NULL, category text NOT NULL); INSERT INTO dim_product SELECT p.product_id, p.name, c.name FROM products p JOIN categories c USING (category_id);~", "~CREATE TABLE dim_date (date_key date PRIMARY KEY, year integer, quarter integer, month integer); INSERT INTO dim_date SELECT d::date, extract(year FROM d), extract(quarter FROM d), extract(month FROM d) FROM generate_series((SELECT min(order_date) FROM orders), (SELECT max(order_date) FROM orders), interval '1 day') AS d;~", "~CREATE TABLE fact_sales (order_id integer NOT NULL, product_key integer NOT NULL REFERENCES dim_product, date_key date NOT NULL REFERENCES dim_date, quantity integer NOT NULL, revenue numeric(10,2) NOT NULL); INSERT INTO fact_sales SELECT oi.order_id, oi.product_id, o.order_date, oi.quantity, oi.quantity * oi.unit_price FROM order_items oi JOIN orders o USING (order_id) WHERE o.status <> 'cancelled';~"],
    starter: "SELECT min(order_date) AS first_day, max(order_date) AS last_day\nFROM orders;",
    checks: [
      { label: "dim_product has one row per product, with its category name", sql: "SELECT count(*) FROM dim_product d JOIN products p ON p.product_id = d.product_key JOIN categories c USING (category_id) WHERE d.name = p.name AND d.category = c.name", expect: "SELECT count(*) FROM products" },
      { label: "dim_date has every calendar day from the first order to the last", sql: "SELECT count(*) || ' ' || min(date_key) || ' ' || max(date_key) FROM dim_date", expect: "SELECT (max(order_date) - min(order_date) + 1) || ' ' || min(order_date) || ' ' || max(order_date) FROM orders" },
      { label: "dim_date's year, quarter and month are right", sql: "SELECT count(*) FROM dim_date WHERE year <> extract(year FROM date_key) OR quarter <> extract(quarter FROM date_key) OR month <> extract(month FROM date_key) OR year IS NULL OR quarter IS NULL OR month IS NULL", is: 0 },
      { label: "fact_sales has one row per line of every order that isn't cancelled", sql: "SELECT count(*) FROM fact_sales", expect: `SELECT count(*) ${LIVE}` },
      { label: "fact_sales revenue adds up to the shop's revenue", sql: "SELECT sum(revenue) FROM fact_sales", expect: `SELECT sum(oi.quantity * oi.unit_price) ${LIVE}` },
      { label: "Every fact row carries the right product and date", sql: "SELECT count(*) FROM fact_sales f JOIN order_items oi ON oi.order_id = f.order_id AND oi.product_id = f.product_key JOIN orders o ON o.order_id = f.order_id AND o.order_date = f.date_key", expect: `SELECT count(*) ${LIVE}` },
      { label: "fact_sales has foreign keys to both dimensions", sql: "SELECT count(DISTINCT confrelid::regclass::text) FROM pg_constraint WHERE conrelid = 'fact_sales'::regclass AND contype = 'f' AND confrelid::regclass::text IN ('dim_product', 'dim_date')", is: 2 },
    ],
    solution: STAR.join("; ") + ";",
    debrief: `A star schema has a fact table of events and measures in the middle and denormalized dimension tables around it. Decide the grain, what one fact row means, before anything else.

Try the star you built:
~~~sql
SELECT d.year, p.category, sum(f.revenue)
FROM fact_sales f
JOIN dim_product p USING (product_key)
JOIN dim_date d USING (date_key)
GROUP BY d.year, p.category;
~~~
Two short joins, and every question of the form *measure by attribute by attribute* has the same shape.

**Surrogate keys.** You reused ~product_id~ as the key. Real warehouses give each dimension row its own meaningless integer key, so the warehouse survives the source system renumbering its ids, and so one product can have several rows over time. A later lesson needs exactly that.

**What a warehouse engine adds.** Snowflake, BigQuery, Redshift, ClickHouse and DuckDB store tables **by column**. A query that sums ~revenue~ reads only that column, compressed, instead of every row in full, which is why they scan a billion rows in seconds. The star model is the same; the storage is what differs. PostgreSQL stores rows, and is still a perfectly good warehouse up to a few hundred gigabytes.`,
  },

  {
    id: "w-slice",
    title: "Querying a Star",
    level: 3, time: 12, slug: "slice_and_dice",
    tags: ["star join", "GROUP BY", "share of total"],
    mode: "match", ordered: true,
    objective: "From the star schema, return year, quarter, category, revenue, and share: that category's percentage of its quarter's total revenue, rounded to 1 decimal. Order by year, quarter, then revenue highest first.",
    lesson: `The star from the last lesson is now in place: ~fact_sales~ in the middle, ~dim_product~ and ~dim_date~ around it. Open them in the sidebar.

~~~diagram
{"type": "chain", "nodes": ["dim_date", "fact_sales", "dim_product"], "links": ["each sale happened on one date · joined on date_key", "each sale is of one product · joined on product_key"], "caption": "A star join: the fact table sits in the middle and every dimension is one JOIN away from it. Dimensions never join to each other."}
~~~

### Every question has the same shape
~~~sql
SELECT   dimension attributes…, aggregate(measure)
FROM     fact
JOIN     dimension USING (key)
WHERE    filters on dimension attributes
GROUP BY dimension attributes;
~~~
The vocabulary analysts use maps straight onto it:

| Term | In SQL |
|---|---|
| **Slice** | a WHERE on one dimension: ~year = 2025~ |
| **Dice** | WHEREs on several |
| **Drill down** | add a finer attribute to GROUP BY: year, then quarter, then month |
| **Roll up** | remove one |

### Share of a total
A percentage needs the group's value and the total it belongs to in the same row. A window function over the grouped result does it, because windows are evaluated **after** GROUP BY:

~~~sql
SELECT d.year, p.category,
       sum(f.revenue) AS revenue,
       sum(f.revenue) * 100.0 / sum(sum(f.revenue)) OVER (PARTITION BY d.year) AS pct
FROM fact_sales f
JOIN dim_product p USING (product_key)
JOIN dim_date d USING (date_key)
GROUP BY d.year, p.category;
~~~
Read ~sum(sum(f.revenue)) OVER (…)~ inside out: the inner ~sum~ is the GROUP BY aggregate; the outer one adds those up across the window, here all categories in the same year.`,
    hints: ["Group by ~d.year, d.quarter, p.category~ after joining the fact table to both dimensions.", "The share is ~round(sum(f.revenue) * 100.0 / sum(sum(f.revenue)) OVER (PARTITION BY d.year, d.quarter), 1)~.", "~SELECT d.year, d.quarter, p.category, sum(f.revenue) AS revenue, round(sum(f.revenue) * 100.0 / sum(sum(f.revenue)) OVER (PARTITION BY d.year, d.quarter), 1) AS share FROM fact_sales f JOIN dim_product p USING (product_key) JOIN dim_date d USING (date_key) GROUP BY d.year, d.quarter, p.category ORDER BY d.year, d.quarter, revenue DESC;~"],
    starter: "SELECT d.year, p.category, sum(f.revenue) AS revenue\nFROM fact_sales f\nJOIN dim_product p USING (product_key)\nJOIN dim_date d USING (date_key)\nGROUP BY d.year, p.category\nORDER BY d.year, revenue DESC;",
    setup: () => STAR,
    solution: "SELECT d.year, d.quarter, p.category, sum(f.revenue) AS revenue, round(sum(f.revenue) * 100.0 / sum(sum(f.revenue)) OVER (PARTITION BY d.year, d.quarter), 1) AS share FROM fact_sales f JOIN dim_product p USING (product_key) JOIN dim_date d USING (date_key) GROUP BY d.year, d.quarter, p.category ORDER BY d.year, d.quarter, revenue DESC;",
    debrief: `Every star-schema query joins the fact table to the dimensions it needs, filters on dimension attributes and groups by them. Slicing, dicing, drilling down and rolling up are changes to WHERE and GROUP BY.

**Additive or not.** Revenue and quantity can be summed across any dimension. A price can't (the sum of unit prices means nothing), and a ratio must be recomputed from its parts: average order value at year level is total revenue over total orders, never the average of the monthly averages. Store the parts in the fact table and compute ratios at query time.

**This is what BI tools write.** A dashboard filter for *2025* and a drag of *category* onto the rows produces this SQL. A clean star is what makes those tools work without hand-written queries.`,
  },

  {
    id: "w-rollup",
    title: "Subtotals with ROLLUP",
    level: 3, time: 12, slug: "totals_in_one_pass",
    tags: ["ROLLUP", "GROUPING SETS", "CUBE", "subtotals"],
    mode: "match", ordered: true,
    objective: "Return year, category and revenue from the star, with a subtotal row for each year (category shown as 'All categories') and one grand total row (year NULL, category 'Grand total'). Order by year with the grand total last; within a year, categories alphabetically and the subtotal last.",
    lesson: `A report with subtotals and a grand total used to mean three queries glued together with UNION ALL: one grouped by year and category, one by year, one with no grouping. ~ROLLUP~ does all three in one pass over the data.

~~~sql
SELECT d.year, p.category, sum(f.revenue)
FROM fact_sales f
JOIN dim_product p USING (product_key)
JOIN dim_date d USING (date_key)
GROUP BY ROLLUP (d.year, p.category);
~~~
~ROLLUP (a, b)~ groups by ~(a, b)~, then ~(a)~, then ~()~. In the subtotal rows the columns that were rolled up come back as **NULL**.

### Telling a subtotal NULL from a real NULL
~GROUPING(column)~ returns 1 when the column was rolled up in this row and 0 when it is a real value. Use it for labels and for sorting:

~~~sql
SELECT CASE WHEN GROUPING(p.category) = 1 THEN 'All' ELSE p.category END
…
ORDER BY GROUPING(p.category), p.category
~~~
Sorting by ~GROUPING(…)~ first puts the detail rows (0) before the subtotal (1).

### The family
| Clause | Groupings produced |
|---|---|
| ~ROLLUP (a, b)~ | (a, b), (a), () |
| ~CUBE (a, b)~ | (a, b), (a), (b), () |
| ~GROUPING SETS ((a, b), (b), ())~ | exactly the ones you list |

ROLLUP suits a hierarchy (year, then quarter, then month). CUBE gives every combination. GROUPING SETS is the general form the other two are shorthand for.

### This task
Two labels are needed: the subtotal rows say 'All categories' and the grand total row says 'Grand total'. The grand total is the row where the **year** was rolled up too.`,
    hints: ["~GROUP BY ROLLUP (d.year, p.category)~ produces the detail rows, a subtotal per year, and the grand total.", "Label with ~CASE WHEN GROUPING(d.year) = 1 THEN 'Grand total' WHEN GROUPING(p.category) = 1 THEN 'All categories' ELSE p.category END~.", "~SELECT d.year, CASE WHEN GROUPING(d.year) = 1 THEN 'Grand total' WHEN GROUPING(p.category) = 1 THEN 'All categories' ELSE p.category END AS category, sum(f.revenue) AS revenue FROM fact_sales f JOIN dim_product p USING (product_key) JOIN dim_date d USING (date_key) GROUP BY ROLLUP (d.year, p.category) ORDER BY GROUPING(d.year), d.year, GROUPING(p.category), p.category;~"],
    starter: "SELECT d.year, p.category, sum(f.revenue) AS revenue\nFROM fact_sales f\nJOIN dim_product p USING (product_key)\nJOIN dim_date d USING (date_key)\nGROUP BY d.year, p.category\nORDER BY d.year, p.category;",
    setup: () => STAR,
    solution: "SELECT d.year, CASE WHEN GROUPING(d.year) = 1 THEN 'Grand total' WHEN GROUPING(p.category) = 1 THEN 'All categories' ELSE p.category END AS category, sum(f.revenue) AS revenue FROM fact_sales f JOIN dim_product p USING (product_key) JOIN dim_date d USING (date_key) GROUP BY ROLLUP (d.year, p.category) ORDER BY GROUPING(d.year), d.year, GROUPING(p.category), p.category;",
    debrief: `~GROUP BY ROLLUP (a, b)~ returns the detail rows, a subtotal for each ~a~, and a grand total in one pass. ~GROUPING(col)~ says which rows are subtotals, for labelling and sorting.

MySQL spells it ~GROUP BY a, b WITH ROLLUP~ and has no CUBE or GROUPING SETS. SQLite has none of them; there the UNION ALL of three queries is still the way.

**Pre-computed rollups.** When a dashboard asks for the same subtotals all day, warehouses store them: an **aggregate table** (or a materialized view, as in the PostgreSQL course) at year and category grain, refreshed after each load. The detail fact table stays as the source of truth; the aggregate is a cache you can always rebuild.`,
  },

  {
    id: "w-scd",
    title: "Slowly Changing Dimensions",
    level: 4, time: 18, slug: "keep_the_history",
    tags: ["SCD type 2", "history", "valid_from", "surrogate key"],
    mode: "verify",
    objective: "dim_customer keeps history (type 2). Customer 5 moved to Lisbon, Portugal on 2025-07-01. Record it without losing the old address: close the customer's current row (valid_to = '2025-07-01', is_current = false) and add a new current row for Lisbon, Portugal with valid_from = '2025-07-01'.",
    lesson: `Dimensions change. A customer moves; a product is put in a different category. The question for a warehouse is what should happen to the **old** facts: does last year's order belong to the customer's old city or the new one?

### Three answers
| Type | What you do | What you get |
|---|---|---|
| **1** | overwrite the value | no history; old sales now appear under the new city |
| **2** | add a new row, keep the old one | full history; each sale stays with the address at the time |
| **3** | add a ~previous_city~ column | one step of history only |

Type 1 is right for corrections (a typo in a name). Type 2 is the one worth learning, because it is the one that keeps reports from changing under people.

### How type 2 is stored
Look at the table: ~SELECT * FROM dim_customer WHERE customer_id = 5;~

- ~customer_key~ is a **surrogate key**: the warehouse's own id for *this version* of the customer. One customer can have several.
- ~customer_id~ is the id from the shop (the **natural key**), repeated on every version.
- ~valid_from~ and ~valid_to~ are the dates the version was true. ~valid_to~ is NULL while it still is.
- ~is_current~ makes "the latest version" easy to filter.

### Applying a change
Two statements, which belong in one transaction so nobody ever sees a customer with no current row or with two:
~~~sql
BEGIN;
UPDATE dim_customer
SET valid_to = DATE '2025-07-01', is_current = false
WHERE customer_id = 5 AND is_current;

INSERT INTO dim_customer (customer_id, city, country, valid_from)
VALUES (5, 'New City', 'New Country', DATE '2025-07-01');
COMMIT;
~~~
The old row ends on the day the new one starts. Facts loaded from now on get the **new** ~customer_key~; facts already loaded keep the old one, and so keep the old city.`,
    hints: ["First ~UPDATE dim_customer SET valid_to = '2025-07-01', is_current = false WHERE customer_id = 5 AND is_current;~", "Then ~INSERT INTO dim_customer (customer_id, city, country, valid_from) VALUES (5, 'Lisbon', 'Portugal', '2025-07-01');~ The new row's valid_to stays NULL and is_current defaults to true.", "Wrap both in ~BEGIN; … COMMIT;~ and check with ~SELECT * FROM dim_customer WHERE customer_id = 5 ORDER BY valid_from;~"],
    starter: "SELECT *\nFROM dim_customer\nWHERE customer_id = 5;",
    setup: () => DIM_CUSTOMER,
    checks: [
      { label: "Customer 5 now has two versions", sql: "SELECT count(*) FROM dim_customer WHERE customer_id = 5", is: 2 },
      { label: "The old version kept its original city and ends on 2025-07-01", sql: "SELECT max(city) FROM dim_customer WHERE customer_id = 5 AND NOT is_current AND valid_to = DATE '2025-07-01'", expect: "SELECT city FROM customers WHERE customer_id = 5" },
      { label: "The current version is Lisbon, Portugal from 2025-07-01, with no end date", sql: "SELECT count(*) FROM dim_customer WHERE customer_id = 5 AND is_current AND city = 'Lisbon' AND country = 'Portugal' AND valid_from = DATE '2025-07-01' AND valid_to IS NULL", is: 1 },
      { label: "Customer 5 has exactly one current row", sql: "SELECT count(*) FROM dim_customer WHERE customer_id = 5 AND is_current", is: 1 },
      { label: "Every other customer is untouched", sql: "SELECT count(*) FROM dim_customer d JOIN customers c USING (customer_id) WHERE d.customer_id <> 5 AND d.is_current AND d.valid_to IS NULL AND d.city = c.city AND d.valid_from = c.signup_date", expect: "SELECT count(*) - 1 FROM customers" },
    ],
    solution: "BEGIN; UPDATE dim_customer SET valid_to = DATE '2025-07-01', is_current = false WHERE customer_id = 5 AND is_current; INSERT INTO dim_customer (customer_id, city, country, valid_from) VALUES (5, 'Lisbon', 'Portugal', DATE '2025-07-01'); COMMIT;",
    debrief: `A type 2 slowly changing dimension keeps history by closing the current row and adding a new one with its own surrogate key. Old facts keep pointing at the old version, so past reports don't change.

**Asking "as of".** To see where the customer lived on a given day:
~~~sql
SELECT city FROM dim_customer
WHERE customer_id = 5
  AND valid_from <= DATE '2025-03-15'
  AND (valid_to IS NULL OR valid_to > DATE '2025-03-15');
~~~
Loading a fact uses the same lookup, with the order's date, to pick the right ~customer_key~.

**Conventions vary.** Some teams use a far-future date such as 9999-12-31 for the open end so the range test needs no NULL check. Pick one and use it everywhere.

**The cost** is a bigger dimension and a join that must go through the surrogate key. Track with type 2 only the attributes whose history someone will ask about.`,
  },

  {
    id: "w-load",
    title: "Loads You Can Re-run",
    level: 4, time: 18, slug: "idempotent_load",
    tags: ["incremental load", "idempotent", "upsert", "late-arriving data"],
    mode: "verify",
    objective: "daily_sales (order_date, orders, revenue) summarises orders that aren't cancelled. It was last loaded for days before 2025-06-01. Since then June's orders have arrived, and so has a late order dated 2025-05-20. Bring daily_sales fully up to date with ONE statement that would be safe to run twice.",
    lesson: `A warehouse is filled by scheduled jobs: every night, copy what is new. Two things go wrong with the obvious approach.

### Problem 1: the job runs twice
A job fails halfway and is retried, or someone runs it by hand. If the load is a plain ~INSERT~, the second run either fails on the primary key or, worse, doubles the numbers.

A load should be **idempotent**: running it again leaves the same result as running it once.

### Problem 2: late-arriving data
"Load everything after the last date I loaded" assumes the past never changes. It does: an order is backdated, a cancellation arrives, a store uploads yesterday's sales this afternoon. Compare:
~~~sql
SELECT * FROM daily_sales WHERE order_date = '2025-05-20';
SELECT count(*) FROM orders WHERE order_date = '2025-05-20' AND status <> 'cancelled';
~~~

### The upsert load
Recompute the days that might have changed, and write each one with an upsert: insert the day if it is new, overwrite it if it is already there.

~~~sql
INSERT INTO daily_sales (order_date, orders, revenue)
SELECT o.order_date, count(DISTINCT o.order_id), sum(oi.quantity * oi.unit_price)
FROM orders o
JOIN order_items oi USING (order_id)
WHERE o.status <> 'cancelled'
  AND o.order_date >= DATE '2025-05-01'      -- a window that reaches back
GROUP BY o.order_date
ON CONFLICT (order_date) DO UPDATE
SET orders  = EXCLUDED.orders,
    revenue = EXCLUDED.revenue;
~~~
The values written depend only on the source data, not on what the table held before. Run it once or five times: same table.

### How far back?
The window is a judgement about how late data can arrive. A common choice is to reprocess the last few days or weeks on every run. For a table this small you can simply reprocess everything.

Note what is **not** idempotent: ~SET revenue = daily_sales.revenue + EXCLUDED.revenue~. Adding to what was there doubles on a retry.`,
    hints: ["An ~INSERT INTO daily_sales … SELECT … GROUP BY o.order_date~ with ~ON CONFLICT (order_date) DO UPDATE SET orders = EXCLUDED.orders, revenue = EXCLUDED.revenue~.", "Reach back far enough to cover 2025-05-20: ~AND o.order_date >= DATE '2025-05-01'~, or leave the date filter out and reprocess everything.", "~INSERT INTO daily_sales (order_date, orders, revenue) SELECT o.order_date, count(DISTINCT o.order_id), sum(oi.quantity * oi.unit_price) FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled' GROUP BY o.order_date ON CONFLICT (order_date) DO UPDATE SET orders = EXCLUDED.orders, revenue = EXCLUDED.revenue;~"],
    starter: "SELECT max(order_date) AS loaded_through, count(*) AS days, sum(revenue) AS revenue\nFROM daily_sales;",
    setup: () => DAILY,
    checks: [
      { label: "June's days are loaded", sql: "SELECT count(*) FROM daily_sales WHERE order_date >= DATE '2025-06-01'", expect: "SELECT count(DISTINCT order_date) FROM orders WHERE status <> 'cancelled' AND order_date >= DATE '2025-06-01'" },
      { label: "2025-05-20 includes the late order", sql: "SELECT orders FROM daily_sales WHERE order_date = DATE '2025-05-20'", expect: "SELECT count(*) FROM orders WHERE status <> 'cancelled' AND order_date = DATE '2025-05-20'" },
      { label: "Every day matches the source exactly", sql: `SELECT count(*) FROM daily_sales d FULL JOIN (${DAILY_QUERY} GROUP BY o.order_date) s USING (order_date) WHERE d.orders IS DISTINCT FROM s.orders OR d.revenue IS DISTINCT FROM s.revenue`, is: 0 },
      { label: "Total revenue equals the shop's revenue (nothing doubled)", sql: "SELECT sum(revenue) FROM daily_sales", expect: `SELECT sum(oi.quantity * oi.unit_price) ${LIVE}` },
    ],
    solution: `INSERT INTO daily_sales (order_date, orders, revenue) ${DAILY_QUERY} GROUP BY o.order_date ON CONFLICT (order_date) DO UPDATE SET orders = EXCLUDED.orders, revenue = EXCLUDED.revenue;`,
    debrief: `An idempotent load gives the same result however many times it runs. Recompute a window that reaches back far enough to catch late data, and write it with an upsert whose values come only from the source.

Run your statement again and look at the total: unchanged. That property is what lets an orchestrator retry a failed job without a person checking first.

**Other idempotent patterns:**
- **Delete then insert** the window inside one transaction. Simple, and it also removes days that no longer exist in the source, which an upsert does not.
- **Swap a partition**: build the day or month in a staging table and exchange it in. This is the standard on large warehouses.
- ~MERGE~, standard SQL for upsert plus delete in one statement, available in PostgreSQL 15 and later.

**Full refresh vs incremental.** Rebuilding the whole table each night is the simplest thing that works, and for small tables it is the right choice. Incremental loading is an optimisation you take on when the rebuild gets too slow, and it brings exactly the problems above.

**ETL and ELT.** Transforming before loading is ETL; loading raw data and transforming it with SQL inside the warehouse, as you just did, is ELT, which is how most teams now work.`,
  },
];
