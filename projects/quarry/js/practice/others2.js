// More practice for the courses after MySQL (second set). Same format and rules as ./others.js.
export default [
  /* ── PostgreSQL ── */
  { id: "x-pg-tents", after: "g-psql", title: "Tents, Whole Numbers", objective: "Return the name and the price cast to an integer for every product whose name contains 'tent' in any letter case.", solution: "SELECT name, price::integer AS price\nFROM products\nWHERE name ILIKE '%tent%';" },
  { id: "x-pg-quarters", after: "g-filter", ordered: true, title: "Quarter by Quarter", objective: "One row per calendar quarter, in order: the first day of the quarter (as a date), the number of orders placed in it, and how many of those have a shipped_date.", solution: "SELECT date_trunc('quarter', order_date)::date AS quarter,\n       count(*) AS orders,\n       count(*) FILTER (WHERE shipped_date IS NOT NULL) AS shipped\nFROM orders\nGROUP BY 1\nORDER BY 1;" },
  { id: "x-pg-first", after: "g-distinct", title: "Where It Started", objective: "Return customer_id, order_id and order_date of each customer's first order (earliest order_date; if two share it, the lower order_id), using DISTINCT ON.", solution: "SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date\nFROM orders\nORDER BY customer_id, order_date, order_id;" },
  { id: "x-pg-footwear", after: "g-arrays", like: "g-arrays", title: "Footwear Not on Clearance", objective: "Return the name and tags of every product tagged 'footwear' that is not tagged 'clearance'.", context: "~products~ has its ~tags~ array column again.", solution: "SELECT name, tags\nFROM products\nWHERE tags @> ARRAY['footwear'] AND NOT tags @> ARRAY['clearance'];" },
  { id: "x-pg-eventmix", after: "g-jsonb", like: "g-jsonb", title: "Type by Device", objective: "From events, return each combination of event type and device with the number of events.", solution: "SELECT payload ->> 'type' AS type, payload ->> 'device' AS device, count(*) AS events\nFROM events\nGROUP BY 1, 2;" },
  { id: "x-pg-week", after: "g-series", ordered: true, title: "A Week, Day by Day", objective: "One row for each day from 2025-03-01 to 2025-03-07, in order: the day (as a date) and the number of orders placed on it, with 0 for days without orders.", solution: "SELECT d::date AS day, count(o.order_id) AS orders\nFROM generate_series('2025-03-01'::date, '2025-03-07', interval '1 day') AS d\nLEFT JOIN orders o ON o.order_date = d::date\nGROUP BY d\nORDER BY d;" },

  /* ── PostgreSQL in Depth ── */
  { id: "x-pgd-squares", after: "gd-recursive", ordered: true, title: "Count to Ten", objective: "Without using any table (and without generate_series), return the numbers 1 to 10 with their squares, in order, using a recursive CTE.", solution: "WITH RECURSIVE n AS (\n  SELECT 1 AS i\n  UNION ALL\n  SELECT i + 1 FROM n WHERE i < 10\n)\nSELECT i, i * i AS square\nFROM n\nORDER BY i;" },
  { id: "x-pgd-cheapest", after: "gd-lateral", title: "The Cheapest in Each Category", objective: "For each category return its name with the name and price of its cheapest product (ties broken by product name), using a LATERAL join.", solution: "SELECT c.name AS category, p.name, p.price\nFROM categories c\nCROSS JOIN LATERAL (\n  SELECT name, price\n  FROM products\n  WHERE category_id = c.category_id\n  ORDER BY price, name\n  LIMIT 1\n) AS p;" },
  { id: "x-pgd-centered", after: "gd-frames", ordered: true, title: "A Centred Average", objective: "One row per month (YYYY-MM) in order: the month, the number of orders, and the average of that month, the one before and the one after, rounded to 1 decimal.", solution: "WITH m AS (\n  SELECT to_char(order_date, 'YYYY-MM') AS month, count(*) AS orders\n  FROM orders\n  GROUP BY 1\n)\nSELECT month, orders,\n       round(avg(orders) OVER (ORDER BY month ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING), 1) AS smoothed\nFROM m\nORDER BY month;" },
  { id: "x-pgd-signuparchive", after: "gd-partition", mode: "verify", title: "Split by Signup Date", objective: "Create signup_archive (customer_id integer, signup_date date) partitioned by range on signup_date, with two partitions: signup_archive_old for everything before 2025-01-01 and signup_archive_new for everything from that date on. Then copy every customer's customer_id and signup_date into it.", hints: ["~FOR VALUES FROM (MINVALUE) TO ('2025-01-01')~ and ~FROM ('2025-01-01') TO (MAXVALUE)~."],
    checks: [
      { label: "signup_archive is a partitioned table", sql: "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'signup_archive' AND c.relkind = 'p'", is: 1 },
      { label: "It holds every customer", sql: "SELECT count(*) FROM signup_archive", expect: "SELECT count(*) FROM customers" },
      { label: "signup_archive_new holds the 2025 signups", sql: "SELECT count(*) FROM signup_archive_new", expect: "SELECT count(*) FROM customers WHERE signup_date >= '2025-01-01'" },
      { label: "signup_archive_old holds the rest", sql: "SELECT count(*) FROM signup_archive_old", expect: "SELECT count(*) FROM customers WHERE signup_date < '2025-01-01'" },
    ],
    solution: "CREATE TABLE signup_archive (customer_id integer, signup_date date) PARTITION BY RANGE (signup_date);\nCREATE TABLE signup_archive_old PARTITION OF signup_archive FOR VALUES FROM (MINVALUE) TO ('2025-01-01');\nCREATE TABLE signup_archive_new PARTITION OF signup_archive FOR VALUES FROM ('2025-01-01') TO (MAXVALUE);\nINSERT INTO signup_archive SELECT customer_id, signup_date FROM customers;" },
  { id: "x-pgd-noleak", after: "gd-fts", like: "gd-fts", title: "Tents That Didn't Leak", objective: "From reviews, return review_id and body for reviews that mention a tent but say nothing about leaking, using full-text search.", hints: ["In a tsquery, ~!~ means NOT: ~'tent & !leak'~."], solution: "SELECT review_id, body\nFROM reviews\nWHERE to_tsvector('english', body) @@ to_tsquery('english', 'tent & !leak');" },

  /* ── SQLite ── */
  { id: "x-lite-objects", after: "l-shell", title: "What's in the File", objective: "From sqlite_master, return each type of object (table, index, …) and how many of that type the database holds.", solution: "SELECT type, COUNT(*) AS n\nFROM sqlite_master\nGROUP BY type;" },
  { id: "x-lite-last30", after: "l-dates", title: "The Last 30 Days", objective: "Return one number: how many orders were placed after the date 30 days before 2025-06-30. Let SQLite work out that date.", hints: ["~date('2025-06-30', '-30 days')~."], solution: "SELECT COUNT(*)\nFROM orders\nWHERE order_date > date('2025-06-30', '-30 days');" },
  { id: "x-lite-city", after: "l-plan", mode: "verify", title: "Search by City", objective: "SELECT * FROM customers WHERE city = 'Lisbon' scans every customer. Check it with EXPLAIN QUERY PLAN, then make it a SEARCH.",
    checks: [{ label: "Looking up customers by city uses an index (SEARCH, not SCAN)", plan: "SELECT * FROM customers WHERE city = 'Lisbon'", uses: "SEARCH customers USING (COVERING )?INDEX \\S+ \\(city=" }],
    solution: "CREATE INDEX idx_customers_city ON customers (city);" },

  /* ── pandas ── */
  { id: "x-pd-firstten", after: "d-frame", ordered: true, title: "The First Ten Orders", objective: "Return the order_id and status columns of the first 10 rows of orders.", solution: `orders[["order_id", "status"]].head(10)` },
  { id: "x-pd-shipped", after: "d-filter", title: "Shipped in 2025", objective: "Return order_id and order_date for orders whose status is 'shipped' and whose order_date is on or after '2025-01-01'.", solution: `orders[(orders.status == "shipped") & (orders.order_date >= "2025-01-01")][["order_id", "order_date"]]` },
  { id: "x-pd-biglines", after: "d-sort", ordered: true, title: "The Biggest Lines", objective: "Add a total column (quantity × unit_price) to order_items and return order_id, product_id and total for the 5 largest totals, largest first (ties: lower order_id, then lower product_id).", solution: `oi = order_items.assign(total=order_items.quantity * order_items.unit_price)\noi.sort_values(["total", "order_id", "product_id"], ascending=[False, True, True]).head(5)[["order_id", "product_id", "total"]]` },
  { id: "x-pd-fillphone", after: "d-na", title: "No Blanks", objective: "Return customer_id and phone for every customer, with missing phones replaced by the text 'unknown'.", solution: `customers.assign(phone=customers.phone.fillna("unknown"))[["customer_id", "phone"]]` },
  { id: "x-pd-deptpay", after: "d-group", title: "Pay by Department", objective: "For each department return the mean and the max salary (two columns, in that order), rounded to 2 decimals.", solution: `employees.groupby("department")["salary"].agg(["mean", "max"]).round(2)` },
  { id: "x-pd-labels", after: "d-merge", title: "Products with Category Names", objective: "Return each product's name alongside the name of its category (in a column called category).", solution: `products.merge(categories.rename(columns={"name": "category"}), on="category_id")[["name", "category"]]` },
  { id: "x-pd-2024", after: "d-dates", ordered: true, title: "2024 by Month", objective: "Return the number of orders placed in each month of 2024 (labelled YYYY-MM), in calendar order.", solution: `o = orders.assign(order_date=pd.to_datetime(orders.order_date))\no = o[o.order_date.dt.year == 2024]\no.groupby(o.order_date.dt.strftime("%Y-%m")).size()` },
  { id: "x-pd-stockpivot", after: "d-pivot", title: "Stock, Live and Retired", objective: "Build a pivot table with one row per category_id and one column per value of discontinued, holding the total stock (0 where there is none).", solution: `products.pivot_table(index="category_id", columns="discontinued", values="stock", aggfunc="sum", fill_value=0)` },

  /* ── MongoDB ── */
  { id: "x-doc-pending", after: "n-find", title: "Pending Orders", objective: "Return every order document whose status is \"pending\".", solution: `db.orders.find({ status: "pending" })` },
  { id: "x-doc-wellstocked", after: "n-ops", ordered: true, title: "Well Stocked", objective: "Return only the name and stock (no _id) of products with 50 or more in stock, highest stock first; same stock in name order.", solution: `db.products.find({ stock: { $gte: 50 } }, { name: 1, stock: 1, _id: 0 }).sort({ stock: -1, name: 1 })` },
  { id: "x-doc-nophone", after: "n-nested", title: "Email Only", objective: "Return the first name (name.first) and city (address.city), without _id, of every customer who has no phone field.", solution: `db.customers.find({ phone: { $exists: false } }, { "name.first": 1, "address.city": 1, _id: 0 })` },
  { id: "x-doc-premium", after: "n-arrays", title: "Premium in Stock", objective: "Return only the name and price (no _id) of products whose tags array contains \"premium\" and whose stock is 1 or more.", solution: `db.products.find({ tags: "premium", stock: { $gte: 1 } }, { name: 1, price: 1, _id: 0 })` },
  { id: "x-doc-cleanup", after: "n-write", mode: "verify", title: "Tidy Up", objective: "Delete every cancelled order, and add the tag \"featured\" to product 5 without creating a duplicate if it is already there.",
    checks: [
      { label: "No cancelled orders remain", js: `db.orders.countDocuments({ status: "cancelled" })`, is: 0 },
      { label: "Every other order is still there", js: "db.orders.countDocuments({})", expect: `db.orders.countDocuments({ status: { $ne: "cancelled" } })` },
      { label: "Product 5 is tagged featured", js: `db.products.countDocuments({ _id: 5, tags: "featured" })`, is: 1 },
      { label: "No other product was tagged", js: `db.products.countDocuments({ tags: "featured" })`, is: 1 },
    ],
    solution: `db.orders.deleteMany({ status: "cancelled" })\ndb.products.updateOne({ _id: 5 }, { $addToSet: { tags: "featured" } })` },
  { id: "x-doc-bycountry", after: "n-group", title: "Customers by Country", objective: "Return each country (address.country, as _id) with the number of customers in it (a field named customers).", solution: `db.customers.aggregate([\n  { $group: { _id: "$address.country", customers: { $sum: 1 } } }\n])` },
  { id: "x-doc-tagcount", after: "n-unwind", title: "Count the Tags", objective: "Return each tag used in products.tags (as _id) with the number of products carrying it (a field named products).", solution: `db.products.aggregate([\n  { $unwind: "$tags" },\n  { $group: { _id: "$tags", products: { $sum: 1 } } }\n])` },
  { id: "x-doc-emailrule", after: "n-schema", mode: "verify", title: "Customers Need an Email", objective: "Add a validator to the customers collection: every document must have an email, and it must be a string.",
    checks: [
      { label: "A customer without an email is rejected", rejects: `db.customers.insertOne({ _id: 901, name: { first: "No", last: "Email" } })` },
      { label: "A customer whose email is a number is rejected", rejects: `db.customers.insertOne({ _id: 902, email: 12345 })` },
      { label: "A customer with an email is accepted", accepts: `db.customers.insertOne({ _id: 903, email: "ok@example.com" })` },
    ],
    solution: `db.runCommand({ collMod: "customers", validator: { $jsonSchema: { bsonType: "object", required: ["email"], properties: { email: { bsonType: "string" } } } } })` },

  /* ── Vector Search ── */
  { id: "x-vec-l2", after: "v-metrics", like: "v-metrics", ordered: true, title: "Nearest by Straight Line", objective: "From swatches, return every label ordered by Euclidean (L2) distance to [1,1,0], nearest first.", context: "The ~swatches~ table is back.", solution: "SELECT label\nFROM swatches\nORDER BY v <-> '[1,1,0]';" },
  { id: "x-vec-rerank", after: "v-rerank", like: "v-rerank", ordered: true, title: "Retrieve Four, Keep Two", objective: "Take the 4 articles closest to embed('my tent is leaking') as candidates, then return the title and re-rank score of the 2 with the highest score in rerank_scores (same score: title A to Z).", context: "~articles~ and ~rerank_scores~ are back.", solution: "WITH candidates AS (\n  SELECT article_id, title\n  FROM articles\n  ORDER BY embedding <=> embed('my tent is leaking')\n  LIMIT 4\n)\nSELECT c.title, r.score\nFROM candidates c\nJOIN rerank_scores r USING (article_id)\nORDER BY r.score DESC, c.title\nLIMIT 2;" },

  /* ── Data Warehousing ── */
  { id: "x-dw-top5", after: "w-slice", like: "w-slice", ordered: true, title: "Top Five Products", objective: "From the star schema, return the name and total revenue of the 5 products with the most revenue, highest first (same revenue: name A to Z).", solution: "SELECT p.name, sum(f.revenue) AS revenue\nFROM fact_sales f\nJOIN dim_product p USING (product_key)\nGROUP BY p.name\nORDER BY revenue DESC, p.name\nLIMIT 5;" },
  { id: "x-dw-sets", after: "w-rollup", like: "w-rollup", title: "Two Totals, One Query", objective: "Return three columns, year, category and revenue, holding revenue per year (category NULL) and revenue per category (year NULL) in one result, using GROUPING SETS.", solution: "SELECT d.year, p.category, sum(f.revenue) AS revenue\nFROM fact_sales f\nJOIN dim_product p USING (product_key)\nJOIN dim_date d USING (date_key)\nGROUP BY GROUPING SETS ((d.year), (p.category));" },

  /* ── Application Code ── */
  { id: "x-app-statuscounts", after: "a-connect", like: "a-connect", mode: "verify", title: "Counts as a Dictionary", objective: "Write a function status_counts(conn) that returns a dict mapping each order status to the number of orders with it.",
    checks: [
      { label: "status_counts is a function", py: "callable(status_counts)" },
      { label: "It returns a dict of status to count", py: "isinstance(status_counts(conn), dict) and status_counts(conn) == dict(conn.execute('SELECT status, COUNT(*) FROM orders GROUP BY status').fetchall())" },
    ],
    solution: `def status_counts(conn):\n    cur = conn.execute("SELECT status, COUNT(*) FROM orders GROUP BY status")\n    return {status: n for status, n in cur.fetchall()}\n\nstatus_counts(conn)` },

  /* ── Redis ── */
  { id: "x-kv-viewcount", after: "k-expiry", like: "k-keys", mode: "verify", title: "One More View", objective: "Product 7 was just viewed: add one to views:product:7 atomically. Then store guest under session:tmp so that it expires in 60 seconds.", context: "The keyspace from the first lesson is back.",
    checks: [
      { label: "views:product:7 went from 97 to 98", cmd: "GET views:product:7", is: "98" },
      { label: "session:tmp holds guest", cmd: "GET session:tmp", is: "guest" },
      { label: "session:tmp expires within 60 seconds", cmd: "TTL session:tmp", min: 1, max: 60 },
    ],
    solution: "INCR views:product:7\nSET session:tmp guest EX 60" },
  { id: "x-kv-reprice", after: "k-hash", like: "k-hash", mode: "verify", title: "Reprice a Record", objective: "In the hash product:1, set price to 99.5 and add a field on_sale with the value yes, leaving its other fields alone.", context: "The ~product:N~ hashes are back.",
    checks: [
      { label: "product:1 has price 99.5 and on_sale yes", cmd: "HMGET product:1 price on_sale", is: ["99.5", "yes"] },
      { label: "Its name and stock are unchanged", cmd: "HMGET product:1 name stock", expect: "HMGET product:1 name stock" },
    ],
    solution: "HSET product:1 price 99.5 on_sale yes" },
  { id: "x-kv-newmembers", after: "k-zset", like: "k-zset", mode: "verify", title: "Two New Spenders", objective: "Add two members to leaderboard:spend: customer:998 with a score of 75 and customer:999 with 50. Then customer:999 spends another 30: raise their score in place.",
    checks: [
      { label: "customer:998 has a score of 75", cmd: "ZSCORE leaderboard:spend customer:998", is: "75" },
      { label: "customer:999 has a score of 80", cmd: "ZSCORE leaderboard:spend customer:999", is: "80" },
    ],
    solution: "ZADD leaderboard:spend 75 customer:998 50 customer:999\nZINCRBY leaderboard:spend 30 customer:999" },
];
