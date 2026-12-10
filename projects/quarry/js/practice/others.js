// Practice problems for every course after MySQL. See ./index.js for the format.
// `like` borrows the named lesson's extra tables, so a problem can reuse data the learner has already met.
const PENDING_REST = "SELECT order_id FROM orders WHERE status = 'pending' ORDER BY order_date, order_id OFFSET 3";

export default [
  /* ── PostgreSQL ── */
  { id: "x-pg-engineers", after: "g-psql", title: "Find the Engineers", objective: "Return two columns for every employee whose title contains 'engineer' in any letter case: their full name (first and last joined with a space) and their salary cast to an integer.", solution: "SELECT first_name || ' ' || last_name AS full_name, salary::integer AS salary\nFROM employees\nWHERE title ILIKE '%engineer%';" },
  { id: "x-pg-optout", after: "g-returning", like: "g-returning", mode: "verify", title: "Opt-Outs", objective: "Two people opted out: ops@tidewater.test and bounce@tidewater.test. In ONE statement, make sure both are in newsletter with subscribed = false. A new row gets the source 'optout'; a row that already exists keeps its source.", context: "The ~newsletter~ table from the upsert lesson is back.",
    checks: [
      { label: "ops@tidewater.test is unsubscribed and kept its source 'signup'", sql: "SELECT count(*) FROM newsletter WHERE email = 'ops@tidewater.test' AND NOT subscribed AND source = 'signup'", is: 1 },
      { label: "bounce@tidewater.test was added, unsubscribed, source 'optout'", sql: "SELECT count(*) FROM newsletter WHERE email = 'bounce@tidewater.test' AND NOT subscribed AND source = 'optout'", is: 1 },
      { label: "The 12 subscribers are untouched", sql: "SELECT count(*) FROM newsletter WHERE source = 'signup' AND subscribed", is: 12 },
      { label: "The table has exactly 14 rows", sql: "SELECT count(*) FROM newsletter", is: 14 },
    ],
    solution: "INSERT INTO newsletter (email, subscribed, source)\nVALUES ('ops@tidewater.test', false, 'optout'), ('bounce@tidewater.test', false, 'optout')\nON CONFLICT (email) DO UPDATE SET subscribed = false;" },
  { id: "x-pg-outcomes", after: "g-filter", ordered: true, title: "Delivered and Cancelled", objective: "One row per month of 2024 (YYYY-MM), in calendar order: the month, how many of its orders were delivered, and how many were cancelled.", solution: "SELECT to_char(order_date, 'YYYY-MM') AS month,\n       count(*) FILTER (WHERE status = 'delivered') AS delivered,\n       count(*) FILTER (WHERE status = 'cancelled') AS cancelled\nFROM orders\nWHERE order_date < '2025-01-01'\nGROUP BY 1\nORDER BY 1;" },
  { id: "x-pg-dearest", after: "g-distinct", title: "The Dearest in Each Category", objective: "Return category_id, name and price of the most expensive product in each category. If two share the top price, take the one whose name comes first alphabetically.", solution: "SELECT DISTINCT ON (category_id) category_id, name, price\nFROM products\nORDER BY category_id, price DESC, name;" },
  { id: "x-pg-tagcount", after: "g-arrays", like: "g-arrays", title: "Count the Tags", objective: "Return every tag that appears in products.tags and the number of products that carry it.", context: "~products~ has its ~tags~ array column again.", hints: ["~unnest(tags)~ turns each array into one row per element; then it is an ordinary GROUP BY."], solution: "SELECT tag, count(*) AS products\nFROM products, unnest(tags) AS tag\nGROUP BY tag;" },
  { id: "x-pg-purchases", after: "g-jsonb", like: "g-jsonb", title: "Purchases by Device", objective: "From events, return each device and the number of events of type 'purchase' made on it.", context: "The ~events~ table with its ~payload~ jsonb column is back.", solution: "SELECT payload ->> 'device' AS device, count(*) AS purchases\nFROM events\nWHERE payload ->> 'type' = 'purchase'\nGROUP BY 1;" },
  { id: "x-pg-signups", after: "g-series", ordered: true, title: "Signups, No Gaps", objective: "One row for every month of 2024 (YYYY-MM), in order, with the number of customers who signed up in it. Months with no signups must appear with 0.", solution: "SELECT to_char(m, 'YYYY-MM') AS month, count(c.customer_id) AS signups\nFROM generate_series('2024-01-01'::date, '2024-12-01', interval '1 month') AS m\nLEFT JOIN customers c ON date_trunc('month', c.signup_date) = m\nGROUP BY m\nORDER BY m;" },
  { id: "x-pg-viewid", after: "g-explain", like: "g-explain", mode: "verify", title: "One View, Fast", objective: "The page_views table is back, and it has no primary key. SELECT page FROM page_views WHERE view_id = 31337 reads all 60,000 rows. Check the plan with EXPLAIN ANALYZE, then fix it.",
    checks: [{ label: "The lookup by view_id uses an index instead of a sequential scan", plan: "SELECT page FROM page_views WHERE view_id = 31337", uses: "Index", avoids: "Seq Scan" }],
    solution: "CREATE INDEX idx_page_views_id ON page_views (view_id);" },
  { id: "x-pg-auditor", after: "g-roles", mode: "verify", title: "An Auditor Role", objective: "Create a login role auditor with a password. It may SELECT from orders and customers, and do nothing else.",
    checks: [
      { label: "Role auditor exists and can log in", sql: "SELECT count(*) FROM pg_roles WHERE rolname = 'auditor' AND rolcanlogin", is: 1 },
      { label: "auditor can read orders and customers", sql: "SELECT has_table_privilege('auditor', 'orders', 'SELECT') AND has_table_privilege('auditor', 'customers', 'SELECT')", is: true },
      { label: "auditor cannot change them", sql: "SELECT has_table_privilege('auditor', 'orders', 'INSERT, UPDATE, DELETE') OR has_table_privilege('auditor', 'customers', 'INSERT, UPDATE, DELETE')", is: false },
      { label: "auditor cannot read employees or products", sql: "SELECT has_table_privilege('auditor', 'employees', 'SELECT') OR has_table_privilege('auditor', 'products', 'SELECT')", is: false },
    ],
    solution: "CREATE ROLE auditor LOGIN PASSWORD 'k4%Tz-long-random';\nGRANT SELECT ON orders, customers TO auditor;" },

  /* ── PostgreSQL in Depth ── */
  { id: "x-pgd-levels", after: "gd-recursive", title: "How Deep Is the Org Chart", objective: "Walk the employees hierarchy from the person with no manager (depth 1) downwards, and return each depth with the number of employees at it.", solution: "WITH RECURSIVE chain AS (\n  SELECT employee_id, 1 AS depth FROM employees WHERE manager_id IS NULL\n  UNION ALL\n  SELECT e.employee_id, c.depth + 1\n  FROM employees e\n  JOIN chain c ON e.manager_id = c.employee_id\n)\nSELECT depth, count(*) AS people\nFROM chain\nGROUP BY depth;" },
  { id: "x-pgd-top2", after: "gd-lateral", title: "Two per Category", objective: "For each category return its name with the name and price of its 2 most expensive products (ties broken by product name). Use a LATERAL join.", solution: "SELECT c.name AS category, p.name, p.price\nFROM categories c\nCROSS JOIN LATERAL (\n  SELECT name, price\n  FROM products\n  WHERE category_id = c.category_id\n  ORDER BY price DESC, name\n  LIMIT 2\n) AS p;" },
  { id: "x-pgd-rolling", after: "gd-frames", ordered: true, title: "A Rolling Quarter", objective: "One row per month (YYYY-MM) in order: the month, the number of orders placed in it, and the total for that month plus the two before it.", solution: "WITH m AS (\n  SELECT to_char(order_date, 'YYYY-MM') AS month, count(*) AS orders\n  FROM orders\n  GROUP BY 1\n)\nSELECT month, orders,\n       sum(orders) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS last_3\nFROM m\nORDER BY month;" },
  { id: "x-pgd-monthly", after: "gd-matview", mode: "verify", title: "A Monthly Summary", objective: "Create a materialized view monthly_orders with two columns: month (text, YYYY-MM) and orders (the number of orders placed that month).",
    checks: [
      { label: "monthly_orders is a materialized view", sql: "SELECT count(*) FROM pg_matviews WHERE matviewname = 'monthly_orders'", is: 1 },
      { label: "It has one row per month that had orders", sql: "SELECT count(*) FROM monthly_orders", expect: "SELECT count(DISTINCT to_char(order_date, 'YYYY-MM')) FROM orders" },
      { label: "Its orders column adds up to every order", sql: "SELECT sum(orders) FROM monthly_orders", expect: "SELECT count(*) FROM orders" },
      { label: "March 2025 is right", sql: "SELECT orders FROM monthly_orders WHERE month = '2025-03'", expect: "SELECT count(*) FROM orders WHERE order_date >= '2025-03-01' AND order_date < '2025-04-01'" },
    ],
    solution: "CREATE MATERIALIZED VIEW monthly_orders AS\nSELECT to_char(order_date, 'YYYY-MM') AS month, count(*) AS orders\nFROM orders\nGROUP BY 1;" },
  { id: "x-pgd-claim3", after: "gd-locks", mode: "verify", title: "Claim a Batch", objective: "A worker takes jobs three at a time. In one transaction, lock the 3 oldest pending orders (by order_date, then order_id) with FOR UPDATE SKIP LOCKED, set them to 'paid', and commit.",
    checks: [
      { label: "A row lock (FOR UPDATE) was taken inside a transaction", stat: "rowlocks", min: 1 },
      { label: "The 3 oldest pending orders are no longer pending, and the rest still are", sql: "SELECT string_agg(order_id::text, ',' ORDER BY order_id) FROM orders WHERE status = 'pending'", expect: `SELECT string_agg(order_id::text, ',' ORDER BY order_id) FROM (${PENDING_REST}) AS rest` },
      { label: "They are now paid", sql: "SELECT count(*) FROM orders WHERE status = 'paid'", expect: "SELECT count(*) + 3 FROM orders WHERE status = 'paid'" },
      { label: "The transaction was committed", stat: "commits", min: 1 },
      { label: "No transaction is left open", stat: "open", max: 0 },
    ],
    solution: "BEGIN;\nWITH batch AS (\n  SELECT order_id FROM orders\n  WHERE status = 'pending'\n  ORDER BY order_date, order_id\n  LIMIT 3\n  FOR UPDATE SKIP LOCKED\n)\nUPDATE orders SET status = 'paid'\nWHERE order_id IN (SELECT order_id FROM batch);\nCOMMIT;" },
  { id: "x-pgd-rain", after: "gd-fts", like: "gd-fts", title: "Rain or Wind", objective: "From reviews, return review_id and stars for every review that mentions rain or wind, using full-text search.", context: "The ~reviews~ table is back.", solution: "SELECT review_id, stars\nFROM reviews\nWHERE to_tsvector('english', body) @@ to_tsquery('english', 'rain | wind');" },

  /* ── SQLite ── */
  { id: "x-lite-ordertables", after: "l-shell", title: "The Order Tables", objective: "From sqlite_master, return the name and the CREATE statement (the sql column) of every table whose name starts with 'order'.", solution: "SELECT name, sql\nFROM sqlite_master\nWHERE type = 'table' AND name LIKE 'order%';" },
  { id: "x-lite-numeric", after: "l-types", like: "l-types", title: "Only the Real Numbers", objective: "From sensor_log, return one row with two values: how many readings are stored as a number (integer or real), and the average of those, rounded to 2 decimals.", context: "The ~sensor_log~ table with its mixed-type ~reading~ column is back.", solution: "SELECT COUNT(*) AS n, ROUND(AVG(reading), 2) AS average\nFROM sensor_log\nWHERE typeof(reading) IN ('integer', 'real');" },
  { id: "x-lite-yearly", after: "l-dates", ordered: true, title: "Orders per Year", objective: "Return each year (as strftime gives it, for example '2024') and the number of orders placed in it that are not cancelled, earliest year first.", solution: "SELECT strftime('%Y', order_date) AS year, COUNT(*) AS orders\nFROM orders\nWHERE status <> 'cancelled'\nGROUP BY year\nORDER BY year;" },
  { id: "x-lite-shipdays", after: "l-dates", ordered: true, title: "Days to Ship", objective: "For orders that have shipped, return the number of whole days between order_date and shipped_date and how many orders took that long, fewest days first.", solution: "SELECT CAST(julianday(shipped_date) - julianday(order_date) AS INTEGER) AS days, COUNT(*) AS orders\nFROM orders\nWHERE shipped_date IS NOT NULL\nGROUP BY days\nORDER BY days;" },
  { id: "x-lite-hits", after: "l-upsert", mode: "verify", title: "A Hit Counter", objective: "page_hits counts visits per page. Record one visit to '/home' and one to '/boots' in ONE statement: a page that isn't there yet starts at 1, a page that is there goes up by 1.", context: "This problem adds a ~page_hits~ table (~page~ is its primary key, ~hits~ is a count).",
    setup: () => ["CREATE TABLE page_hits (page TEXT PRIMARY KEY, hits INTEGER NOT NULL)", "INSERT INTO page_hits VALUES ('/home', 10), ('/tents', 4)"],
    checks: [
      { label: "/home has 11 hits", sql: "SELECT hits FROM page_hits WHERE page = '/home'", is: 11 },
      { label: "/boots was added with 1 hit", sql: "SELECT hits FROM page_hits WHERE page = '/boots'", is: 1 },
      { label: "/tents still has 4", sql: "SELECT hits FROM page_hits WHERE page = '/tents'", is: 4 },
      { label: "The table has exactly 3 rows", sql: "SELECT COUNT(*) FROM page_hits", is: 3 },
    ],
    solution: "INSERT INTO page_hits (page, hits)\nVALUES ('/home', 1), ('/boots', 1)\nON CONFLICT (page) DO UPDATE SET hits = hits + 1;" },
  { id: "x-lite-pricelog", after: "l-strict", mode: "verify", title: "A Strict Price Log", objective: "Turn foreign-key enforcement on, then create a STRICT table price_log with product_id (an integer that must be an existing product), price (a real number) and logged_at (text), all required.",
    checks: [
      { label: "Foreign-key enforcement is on for this connection", pragma: "foreign_keys", is: 1 },
      { label: "A valid row is accepted", pre: ["INSERT INTO price_log (product_id, price, logged_at) VALUES (1, 19.5, '2025-07-01')"], sql: "SELECT COUNT(*) FROM price_log", is: 1 },
      { label: "Text in the price column is rejected", rejects: "INSERT INTO price_log (product_id, price, logged_at) VALUES (1, 'cheap', '2025-07-01')" },
      { label: "A product that doesn't exist is rejected", rejects: "INSERT INTO price_log (product_id, price, logged_at) VALUES (99999, 1.0, '2025-07-01')" },
      { label: "logged_at is required", rejects: "INSERT INTO price_log (product_id, price) VALUES (1, 1.0)" },
    ],
    solution: "PRAGMA foreign_keys = ON;\nCREATE TABLE price_log (\n  product_id INTEGER NOT NULL REFERENCES products (product_id),\n  price REAL NOT NULL,\n  logged_at TEXT NOT NULL\n) STRICT;" },
  { id: "x-lite-status", after: "l-plan", mode: "verify", title: "Search, Don't Scan", objective: "SELECT order_id FROM orders WHERE status = 'pending' AND order_date >= '2025-01-01' scans the whole table. Check it with EXPLAIN QUERY PLAN, then create one index that serves both conditions.",
    checks: [{ label: "One index serves the status match and the date range", plan: "SELECT order_id FROM orders WHERE status = 'pending' AND order_date >= '2025-01-01'", uses: "SEARCH orders USING (COVERING )?INDEX \\S+ \\(status=\\? AND order_date>\\?\\)" }],
    solution: "CREATE INDEX idx_orders_status_date ON orders (status, order_date);" },

  /* ── pandas ── */
  { id: "x-pd-staff", after: "d-frame", title: "Two Columns of Staff", objective: "Return a DataFrame with just the title and salary columns of employees.", solution: `employees[["title", "salary"]]` },
  { id: "x-pd-cheap", after: "d-filter", title: "Cheap and Available", objective: "Return name, price and stock for products that cost less than 30 and have stock above 0.", solution: `products[(products.price < 30) & (products.stock > 0)][["name", "price", "stock"]]` },
  { id: "x-pd-open", after: "d-filter", title: "Open Orders", objective: "Return order_id and status for orders whose status is 'pending' or 'paid'.", solution: `orders[orders.status.isin(["pending", "paid"])][["order_id", "status"]]` },
  { id: "x-pd-lowstock", after: "d-sort", ordered: true, title: "Lowest Stock", objective: "Return name and stock for the 5 products with the least stock, lowest first; where two have the same stock, order them by name.", solution: `products.sort_values(["stock", "name"]).head(5)[["name", "stock"]]` },
  { id: "x-pd-nophone", after: "d-na", title: "Missing Phones", objective: "Return first_name and last_name for customers whose phone is missing.", solution: `customers[customers.phone.isna()][["first_name", "last_name"]]` },
  { id: "x-pd-avgprice", after: "d-group", title: "Average Price per Category", objective: "Return the average product price for each category_id, rounded to 2 decimals.", solution: `products.groupby("category_id")["price"].mean().round(2)` },
  { id: "x-pd-percustomer", after: "d-group", title: "Orders per Customer", objective: "Return the number of orders for each customer_id that has ordered.", solution: `orders.groupby("customer_id").size()` },
  { id: "x-pd-stockvalue", after: "d-transform", mode: "verify", title: "Two New Columns", objective: "Add two columns to products, in place: stock_value (price × stock) and in_stock (True when stock is above 0).",
    checks: [
      { label: "products.stock_value is price × stock", py: "'stock_value' in products.columns and bool(np.allclose(products.stock_value.astype(float), (products.price * products.stock).astype(float)))" },
      { label: "products.in_stock is True exactly where stock is above 0", py: "'in_stock' in products.columns and bool((products.in_stock == (products.stock > 0)).all())" },
      { label: "No rows were lost", py: "len(products) == 36" },
    ],
    solution: `products["stock_value"] = products.price * products.stock\nproducts["in_stock"] = products.stock > 0` },
  { id: "x-pd-bycountry", after: "d-merge", title: "Orders by Country", objective: "Return the number of orders placed by customers in each country.", solution: `orders.merge(customers, on="customer_id").groupby("country").size()` },
  { id: "x-pd-signups", after: "d-dates", ordered: true, title: "Signups per Year", objective: "Return the number of customers who signed up in each year, earliest year first.", solution: `pd.to_datetime(customers.signup_date).dt.year.value_counts().sort_index()` },
  { id: "x-pd-crosstab", after: "d-pivot", title: "Category by Discontinued", objective: "Build a table with one row per category_id and one column per value of discontinued, holding the number of products in each cell (0 where there are none).", solution: `pd.crosstab(products.category_id, products.discontinued)` },

  /* ── MongoDB ── */
  { id: "x-doc-apparel", after: "n-find", title: "Apparel on Sale", objective: "Return every product document in the Apparel category that is not discontinued.", solution: `db.products.find({ category: "Apparel", discontinued: false })` },
  { id: "x-doc-under30", after: "n-ops", ordered: true, title: "30 or Less", objective: "Return only the name and price (no _id) of products that cost 30 or less, most expensive first; products at the same price in name order.", solution: `db.products.find({ price: { $lte: 30 } }, { name: 1, price: 1, _id: 0 }).sort({ price: -1, name: 1 })` },
  { id: "x-doc-phones", after: "n-nested", title: "Reachable by Phone", objective: "Return the email and last name (name.last), without _id, of every customer who has a phone field.", solution: `db.customers.find({ phone: { $exists: true } }, { email: 1, "name.last": 1, _id: 0 })` },
  { id: "x-doc-bigline", after: "n-arrays", title: "A Big Line", objective: "Return _id and status of every order that has a single line with quantity 2 or more AND unit_price 100 or more.", hints: ["Both conditions have to hold for the same array element, which is what ~$elemMatch~ is for."], solution: `db.orders.find({ items: { $elemMatch: { quantity: { $gte: 2 }, unit_price: { $gte: 100 } } } }, { _id: 1, status: 1 })` },
  { id: "x-doc-sale", after: "n-write", mode: "verify", title: "Tents on Sale", objective: "Add a field on_sale: true to every product in the Tents category (and to no other product), and insert a new product with _id 200: name 'Trail Map', category 'Books', price 12, stock 40, discontinued false.",
    checks: [
      { label: "All 6 tents have on_sale: true", js: `db.products.countDocuments({ category: "Tents", on_sale: true })`, is: 6 },
      { label: "No other product has on_sale", js: `db.products.countDocuments({ on_sale: { $exists: true } })`, is: 6 },
      { label: "Product 200 (Trail Map) exists with the right fields", js: `db.products.countDocuments({ _id: 200, name: "Trail Map", category: "Books", price: 12, stock: 40, discontinued: false })`, is: 1 },
      { label: "There are now 37 products", js: "db.products.countDocuments({})", is: 37 },
    ],
    solution: `db.products.updateMany({ category: "Tents" }, { $set: { on_sale: true } })\ndb.products.insertOne({ _id: 200, name: "Trail Map", category: "Books", price: 12, stock: 40, discontinued: false })` },
  { id: "x-doc-stock", after: "n-group", title: "Stock by Category", objective: "For each product category return the number of products and the total stock (fields _id, products, stock).", solution: `db.products.aggregate([\n  { $group: { _id: "$category", products: { $sum: 1 }, stock: { $sum: "$stock" } } }\n])` },
  { id: "x-doc-units", after: "n-unwind", title: "Units by Order Status", objective: "For each order status return the total number of units across all the order lines with that status (fields _id and units).", solution: `db.orders.aggregate([\n  { $unwind: "$items" },\n  { $group: { _id: "$status", units: { $sum: "$items.quantity" } } }\n])` },
  { id: "x-doc-cancelled", after: "n-lookup", title: "Who Cancelled, and Where", objective: "For every cancelled order return its _id, its order_date and the country of the customer who placed it (as a field named country).", solution: `db.orders.aggregate([\n  { $match: { status: "cancelled" } },\n  { $lookup: { from: "customers", localField: "customer_id", foreignField: "_id", as: "customer" } },\n  { $unwind: "$customer" },\n  { $project: { order_date: 1, country: "$customer.address.country" } }\n])` },
  { id: "x-doc-statusindex", after: "n-index", mode: "verify", title: "Index the Status", objective: "db.orders.find({ status: \"pending\" }) scans every order. Confirm it with explain(), then create an index so it doesn't.",
    checks: [{ label: "Finding orders by status uses an index (IXSCAN, not COLLSCAN)", js: `db.orders.find({ status: "pending" }).explain().queryPlanner.winningPlan.inputStage.stage`, is: "IXSCAN" }],
    solution: `db.orders.createIndex({ status: 1 })` },

  /* ── Vector Search ── */
  { id: "x-vec-far", after: "v-distance", like: "v-distance", ordered: true, title: "The Far Side", objective: "From points, return the labels of the 2 points farthest from the origin [0,0], farthest first.", context: "The ~points~ table is back.", solution: "SELECT label\nFROM points\nORDER BY v <-> '[0,0]' DESC\nLIMIT 2;" },
  { id: "x-vec-cook", after: "v-search", like: "v-search", ordered: true, title: "Dinner at Camp", objective: "Return the names of the 3 products whose catalog embedding is closest (cosine distance) to embed('cooking a hot dinner at camp'), closest first.", context: "The ~catalog~ table and the ~embed()~ function are back.", solution: "SELECT p.name\nFROM catalog c\nJOIN products p USING (product_id)\nORDER BY c.embedding <=> embed('cooking a hot dinner at camp')\nLIMIT 3;" },
  { id: "x-vec-budget", after: "v-filter", like: "v-filter", ordered: true, title: "A Pack on a Budget", objective: "Return name and price of the 3 products closest to embed('a bag to carry my gear on a long hike') among products that cost less than 150 and are not discontinued, closest first.", solution: "SELECT p.name, p.price\nFROM catalog c\nJOIN products p USING (product_id)\nWHERE p.price < 150 AND NOT p.discontinued\nORDER BY c.embedding <=> embed('a bag to carry my gear on a long hike')\nLIMIT 3;" },
  { id: "x-vec-delivery", after: "v-rag", like: "v-rag", ordered: true, title: "Context for a Delivery Question", objective: "A customer asks 'when will my order arrive'. Return the titles of the 2 help articles closest to embed('when will my order arrive'), closest first.", context: "The ~articles~ table is back.", solution: "SELECT title\nFROM articles\nORDER BY embedding <=> embed('when will my order arrive')\nLIMIT 2;" },

  /* ── Data Warehousing ── */
  { id: "x-dw-monthly", after: "w-slice", like: "w-slice", ordered: true, title: "Revenue by Month", objective: "From the star schema, return year, month and total revenue, one row per month, in calendar order.", context: "~fact_sales~, ~dim_product~ and ~dim_date~ are back.", solution: "SELECT d.year, d.month, sum(f.revenue) AS revenue\nFROM fact_sales f\nJOIN dim_date d USING (date_key)\nGROUP BY d.year, d.month\nORDER BY d.year, d.month;" },
  { id: "x-dw-2025", after: "w-slice", like: "w-slice", ordered: true, title: "2025 by Category", objective: "For sales dated in 2025, return each category with its units sold and revenue, highest revenue first.", solution: "SELECT p.category, sum(f.quantity) AS units, sum(f.revenue) AS revenue\nFROM fact_sales f\nJOIN dim_product p USING (product_key)\nJOIN dim_date d USING (date_key)\nWHERE d.year = 2025\nGROUP BY p.category\nORDER BY revenue DESC;" },
  { id: "x-dw-units", after: "w-rollup", like: "w-rollup", title: "Units, with Subtotals", objective: "Return category, year and units sold, with a subtotal row for each category (year NULL) and a grand total row (both NULL), using ROLLUP.", solution: "SELECT p.category, d.year, sum(f.quantity) AS units\nFROM fact_sales f\nJOIN dim_product p USING (product_key)\nJOIN dim_date d USING (date_key)\nGROUP BY ROLLUP (p.category, d.year);" },
  { id: "x-dw-move", after: "w-scd", like: "w-scd", mode: "verify", title: "Another Move", objective: "Customer 9 moved to Oslo, Norway on 2025-08-15. Record it in dim_customer as a type 2 change: close the current row on that date and add the new current row, in one transaction.",
    checks: [
      { label: "Customer 9 now has two versions", sql: "SELECT count(*) FROM dim_customer WHERE customer_id = 9", is: 2 },
      { label: "The old version kept its original city and ends on 2025-08-15", sql: "SELECT max(city) FROM dim_customer WHERE customer_id = 9 AND NOT is_current AND valid_to = DATE '2025-08-15'", expect: "SELECT city FROM customers WHERE customer_id = 9" },
      { label: "The current version is Oslo, Norway from 2025-08-15, with no end date", sql: "SELECT count(*) FROM dim_customer WHERE customer_id = 9 AND is_current AND city = 'Oslo' AND country = 'Norway' AND valid_from = DATE '2025-08-15' AND valid_to IS NULL", is: 1 },
      { label: "Every other customer still has exactly one current row", sql: "SELECT count(*) FROM dim_customer WHERE customer_id <> 9 AND is_current AND valid_to IS NULL", expect: "SELECT count(*) - 1 FROM customers" },
    ],
    solution: "BEGIN;\nUPDATE dim_customer SET valid_to = DATE '2025-08-15', is_current = false\nWHERE customer_id = 9 AND is_current;\nINSERT INTO dim_customer (customer_id, city, country, valid_from)\nVALUES (9, 'Oslo', 'Norway', DATE '2025-08-15');\nCOMMIT;" },

  /* ── Application Code ── */
  { id: "x-app-stock", after: "a-connect", like: "a-connect", mode: "verify", title: "One Value, or None", objective: "Write a function stock_of(conn, product_id) that returns that product's stock as a number, or None if there is no such product.",
    checks: [
      { label: "stock_of is a function", py: "callable(stock_of)" },
      { label: "It returns the stock of a real product", py: "all(stock_of(conn, i) == conn.execute('SELECT stock FROM products WHERE product_id = ?', (i,)).fetchone()[0] for i in (1, 7, 36))" },
      { label: "It returns None for a product that doesn't exist", py: "stock_of(conn, 99999) is None" },
    ],
    solution: `def stock_of(conn, product_id):\n    row = conn.execute("SELECT stock FROM products WHERE product_id = ?", (product_id,)).fetchone()\n    return row[0] if row else None\n\nstock_of(conn, 1)` },
  { id: "x-app-search", after: "a-params", like: "a-connect", mode: "verify", title: "A Safe Search Box", objective: "Write a function find_products(conn, term) that returns a list of the names of products whose name contains term, in alphabetical order. The term comes straight from a search box, so it must be passed as a parameter, never pasted into the SQL.", hints: ["Build the pattern in Python and pass it: ~(f\"%{term}%\",)~ with ~WHERE name LIKE ?~."],
    checks: [
      { label: "find_products is a function", py: "callable(find_products)" },
      { label: "Searching for Pack returns the matching names in order", py: "(lambda want: len(want) > 0 and list(find_products(conn, 'Pack')) == want)([r[0] for r in conn.execute(\"SELECT name FROM products WHERE name LIKE '%Pack%' ORDER BY name\")])" },
      { label: "An injection attempt matches nothing and raises nothing", py: "list(find_products(conn, \"' OR '1'='1\")) == []" },
      { label: "A lone quote doesn't break it", py: "list(find_products(conn, \"'\")) == []" },
    ],
    solution: `def find_products(conn, term):\n    cur = conn.execute("SELECT name FROM products WHERE name LIKE ? ORDER BY name", (f"%{term}%",))\n    return [name for (name,) in cur.fetchall()]\n\nfind_products(conn, "Pack")` },

  /* ── Redis ── */
  { id: "x-kv-flags", after: "k-keys", like: "k-keys", mode: "verify", title: "Flip Two Flags", objective: "Turn dark mode on (the key feature:dark-mode should hold on), and add a new flag feature:wishlist holding off.", context: "The keyspace from the first lesson is back.",
    checks: [
      { label: "feature:dark-mode is on", cmd: "GET feature:dark-mode", is: "on" },
      { label: "feature:wishlist is off", cmd: "GET feature:wishlist", is: "off" },
      { label: "feature:new-checkout is untouched", cmd: "GET feature:new-checkout", is: "on" },
    ],
    solution: "SET feature:dark-mode on\nSET feature:wishlist off" },
  { id: "x-kv-otp", after: "k-expiry", like: "k-expiry", mode: "verify", title: "A Code That Expires", objective: "Store the one-time code 493021 under otp:u7 so that it disappears after 120 seconds, and count one more request against rate:ip:203.0.113.9 without changing when that counter expires.",
    checks: [
      { label: "otp:u7 holds 493021", cmd: "GET otp:u7", is: "493021" },
      { label: "otp:u7 expires, in at most 120 seconds", cmd: "TTL otp:u7", min: 1, max: 120 },
      { label: "The rate counter went from 4 to 5", cmd: "GET rate:ip:203.0.113.9", is: "5" },
      { label: "The rate counter still expires within 20 seconds", cmd: "TTL rate:ip:203.0.113.9", min: 1, max: 20 },
    ],
    solution: "SET otp:u7 493021 EX 120\nINCR rate:ip:203.0.113.9" },
  { id: "x-kv-cart", after: "k-hash", mode: "verify", title: "A Cart in a Hash", objective: "Build customer 42's cart as a hash cart:42 whose fields are product keys and whose values are quantities: product:7 with 2 and product:12 with 1. Then the customer adds one more of product 7: increase it in place.",
    checks: [
      { label: "cart:42 holds 3 of product:7 and 1 of product:12", cmd: "HMGET cart:42 product:7 product:12", is: ["3", "1"] },
      { label: "It is a hash", cmd: "TYPE cart:42", is: "hash" },
    ],
    solution: "HSET cart:42 product:7 2 product:12 1\nHINCRBY cart:42 product:7 1" },
  { id: "x-kv-podium", after: "k-zset", like: "k-zset", title: "The Podium", objective: "Return the 3 highest-spending members of leaderboard:spend, highest first, without their scores.", solution: "ZRANGE leaderboard:spend 0 2 REV" },
];
