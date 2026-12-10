// Practice for the lessons the first two sets left out. Same format and rules as ./others.js.
const PROBE = "[0,0.7,0.4,0.1,0.8,0.5,0.2,0.9,0.6,0.3,0,0.7,0.4,0.1,0.8,0.5]";
const UNITS = "SELECT oi.product_id, sum(oi.quantity) AS units FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled'";
const LINES = "SELECT count(*) FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled'";
const STOCK_START = "[('north', 1, 10), ('north', 2, 0), ('south', 1, 4), ('south', 2, 6)]";
const TOP10 = "SELECT c.customer_id, c.email, COUNT(o.order_id) FROM customers c LEFT JOIN orders o USING (customer_id) WHERE c.customer_id <= 10 GROUP BY c.customer_id, c.email ORDER BY c.customer_id";

export default [
  /* ── MySQL: normalization ── */
  { id: "x-de-plancount", after: "d-normalize", like: "d-normalize", title: "What Is Repeated", objective: "Before splitting a table, measure the repetition. From legacy_signups, return each distinct plan_name with its plan_price and the number of rows that repeat it.", context: "The ~legacy_signups~ table is back.", solution: "SELECT plan_name, plan_price, COUNT(*) AS signups\nFROM legacy_signups\nGROUP BY plan_name, plan_price;" },
  { id: "x-de-planprices", after: "d-normalize", like: "d-normalize", mode: "verify", title: "One Row per Plan", objective: "Create a table plan_prices with plan_name (text up to 20, the primary key) and plan_price (a decimal, required), and fill it from legacy_signups with one row per distinct plan.",
    checks: [
      { label: "plan_prices has one row per distinct plan", sql: "SELECT COUNT(*) FROM plan_prices", is: 3 },
      { label: "Each plan has the price from the legacy table", sql: "SELECT COUNT(DISTINCT p.plan_name) FROM plan_prices p JOIN legacy_signups l ON l.plan_name = p.plan_name AND l.plan_price = p.plan_price", is: 3 },
      { label: "A plan can't be listed twice", rejects: "INSERT INTO plan_prices (plan_name, plan_price) VALUES ('Pro', 1.00)" },
      { label: "A price is required", rejects: "INSERT INTO plan_prices (plan_name) VALUES ('Team')" },
    ],
    solution: "CREATE TABLE plan_prices (\n  plan_name VARCHAR(20) PRIMARY KEY,\n  plan_price DECIMAL(6,2) NOT NULL\n);\nINSERT INTO plan_prices (plan_name, plan_price)\nSELECT DISTINCT plan_name, plan_price FROM legacy_signups;" },

  /* ── PostgreSQL in Depth: row-level security ── */
  { id: "x-pgd-tickets", after: "gd-rls", mode: "verify", title: "Your Tickets Only", objective: "Roles cara and dev can both read and insert into tickets, and each can see the other's rows. Turn on row-level security and add a policy so that each of them can only see, and only insert, rows whose owner is their own role name.", context: "This problem adds a ~tickets~ table (~ticket_id~, ~owner~, ~title~) and the roles ~cara~ and ~dev~.",
    setup: () => ["CREATE TABLE tickets (ticket_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner text NOT NULL, title text NOT NULL)",
      "INSERT INTO tickets (owner, title) VALUES ('cara', 'Printer offline'), ('cara', 'Reset a password'), ('dev', 'Deploy failed'), ('dev', 'Rotate API key'), ('dev', 'Slow report'), ('dev', 'Disk almost full')",
      "CREATE ROLE cara LOGIN PASSWORD 'h3!Vb-long-random'", "CREATE ROLE dev LOGIN PASSWORD 'q8?Ln-long-random'", "GRANT SELECT, INSERT ON tickets TO cara, dev"],
    checks: [
      { label: "Row-level security is enabled on tickets", sql: "SELECT relrowsecurity FROM pg_class WHERE relname = 'tickets'", is: true },
      { label: "cara sees only her 2 tickets", pre: ["SET ROLE cara"], sql: "SELECT count(*) || '/' || count(*) FILTER (WHERE owner = 'cara') FROM tickets", is: "2/2" },
      { label: "dev sees only their 4 tickets", pre: ["SET ROLE dev"], sql: "SELECT count(*) || '/' || count(*) FILTER (WHERE owner = 'dev') FROM tickets", is: "4/4" },
      { label: "cara cannot insert a ticket in dev's name", pre: ["SET ROLE cara"], rejects: "INSERT INTO tickets (owner, title) VALUES ('dev', 'forged')" },
      { label: "cara can still insert her own", pre: ["SET ROLE cara", "INSERT INTO tickets (owner, title) VALUES ('cara', 'New laptop')"], sql: "SELECT count(*) FROM tickets", is: 3 },
    ],
    solution: "ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;\nCREATE POLICY own_tickets ON tickets USING (owner = current_user);" },

  /* ── pandas ── */
  { id: "x-pd-damaged", after: "d-files", like: "d-files", mode: "verify", title: "Export the Damaged Returns", objective: "returns.csv is in the working folder again (semicolon-separated). Read it into a DataFrame called returns, then save only the rows whose reason is 'damaged' to damaged.csv, comma-separated, with all five columns and no index column.",
    checks: [
      { label: "returns has 8 rows and 5 columns", py: "returns.shape == (8, 5)" },
      { label: "damaged.csv exists", py: "os.path.exists('damaged.csv')" },
      { label: "It has the five original columns and no index column", py: "list(pd.read_csv('damaged.csv').columns) == ['return_id', 'order_id', 'returned_on', 'reason', 'refund']" },
      { label: "It holds exactly the three damaged returns", py: "list(pd.read_csv('damaged.csv').return_id) == [2, 5, 8] and set(pd.read_csv('damaged.csv').reason) == {'damaged'}" },
    ],
    solution: `returns = pd.read_csv("returns.csv", sep=";", na_values=["n/a"])\nreturns[returns.reason == "damaged"].to_csv("damaged.csv", index=False)` },
  { id: "x-pd-pendingtable", after: "d-sql", like: "d-sql", mode: "verify", title: "Pending Orders, Saved", objective: "The shop is in the SQLite database behind conn again. With pd.read_sql, build a DataFrame called pending with the order_id and the customer's email for every pending order. Then save it to a new table pending_orders in the database, without the index.",
    checks: [
      { label: "pending is a DataFrame with the columns order_id and email", py: "isinstance(pending, pd.DataFrame) and list(pending.columns) == ['order_id', 'email']" },
      { label: "It has one row per pending order, with the right email", py: "sorted(map(tuple, pending.values.tolist())) == sorted(conn.execute(\"SELECT o.order_id, c.email FROM orders o JOIN customers c USING (customer_id) WHERE o.status = 'pending'\").fetchall()) and len(pending) > 0" },
      { label: "The table pending_orders has the columns order_id and email", py: "[r[1] for r in conn.execute('PRAGMA table_info(pending_orders)').fetchall()] == ['order_id', 'email']" },
      { label: "It holds the same rows", py: "conn.execute('SELECT COUNT(*) FROM pending_orders').fetchone()[0] == len(pending)" },
    ],
    solution: `pending = pd.read_sql("""\n    SELECT o.order_id, c.email\n    FROM orders o\n    JOIN customers c USING (customer_id)\n    WHERE o.status = 'pending'\n""", conn)\npending.to_sql("pending_orders", conn, index=False, if_exists="replace")\npending` },
  { id: "x-pd-bands", after: "d-fast", mode: "verify", title: "Bands Without a Loop", objective: "Write a function price_band(df) that returns a copy of df with a new column band: 'budget' where price is under 25, 'premium' where it is 150 or more, and 'mid' otherwise. Use column operations (np.where or np.select), not apply or a loop, and don't change the DataFrame you are given.", hints: ["~np.where(cond, a, b)~ can be nested, or use ~np.select([cond1, cond2], [a, b], default=c)~."],
    checks: [
      { label: "price_band is a function", py: "callable(price_band)" },
      { label: "Every product gets the right band", py: "list(price_band(products).band) == ['budget' if p < 25 else 'premium' if p >= 150 else 'mid' for p in products.price]" },
      { label: "It keeps every row and column of the input", py: "len(price_band(products)) == len(products) and set(products.columns) <= set(price_band(products).columns)" },
      { label: "It doesn't change the DataFrame it is given", py: "'band' not in products.columns" },
    ],
    solution: `def price_band(df):\n    out = df.copy()\n    out["band"] = np.select([out.price < 25, out.price >= 150], ["budget", "premium"], default="mid")\n    return out\n\nprice_band(products).head()` },

  /* ── MongoDB ── */
  { id: "x-doc-transfer", after: "n-tx", mode: "verify", title: "Move Stock, All or Nothing", objective: "Product 1 has 30 in stock and product 2 has 10. In ONE transaction, take 5 off product 1 and add 5 to product 2, then commit.",
    setup: () => ["db.products.updateOne({ _id: 1 }, { $set: { stock: 30 } })", "db.products.updateOne({ _id: 2 }, { $set: { stock: 10 } })"],
    checks: [
      { label: "A transaction was committed", js: "db.serverStatus().transactions.totalCommitted", min: 1 },
      { label: "No transaction is still open", js: "db.serverStatus().transactions.currentOpen", is: 0 },
      { label: "Product 1 went from 30 to 25", js: "db.products.findOne({ _id: 1 }).stock", is: 25 },
      { label: "Product 2 went from 10 to 15", js: "db.products.findOne({ _id: 2 }).stock", is: 15 },
    ],
    solution: `session = db.getMongo().startSession()\nsession.startTransaction()\nsession.getDatabase("shop").products.updateOne({ _id: 1 }, { $inc: { stock: -5 } })\nsession.getDatabase("shop").products.updateOne({ _id: 2 }, { $inc: { stock: 5 } })\nsession.commitTransaction()` },

  /* ── Vector Search ── */
  { id: "x-vec-l2index", after: "v-index", like: "v-index", mode: "verify", title: "An Index for the Other Operator", objective: `A different service searches chunks by Euclidean distance: SELECT chunk_id FROM chunks ORDER BY embedding <-> '${PROBE}' LIMIT 5. Create an HNSW index that this query can use.`, context: "The ~chunks~ table is back. An HNSW index only serves the distance operator it was built for.", hints: ["The operator class for ~<->~ is ~vector_l2_ops~."],
    checks: [{ label: "The L2 nearest-neighbour query uses an index on chunks.embedding", plan: `SELECT chunk_id FROM chunks ORDER BY embedding <-> '${PROBE}' LIMIT 5`, uses: "Index Scan using \\S+ on chunks", avoids: "Seq Scan" }],
    solution: "CREATE INDEX idx_chunks_l2 ON chunks USING hnsw (embedding vector_l2_ops);" },
  { id: "x-vec-keywordfirst", after: "v-hybrid", like: "v-hybrid", ordered: true, title: "Keyword Filter, Vector Order", objective: "A simpler kind of hybrid: among the articles whose body matches the full-text query 'tent', return the titles of the 2 closest (cosine) to embed('how do I stay dry in a storm'), closest first.", context: "The ~articles~ table is back.", solution: "SELECT title\nFROM articles\nWHERE to_tsvector('english', body) @@ to_tsquery('english', 'tent')\nORDER BY embedding <=> embed('how do I stay dry in a storm')\nLIMIT 2;" },
  { id: "x-vec-truth", after: "v-recall", like: "v-recall", mode: "verify", title: "Ground Truth First", objective: `Every recall measurement starts with the exact answer. Save the exact 5 nearest chunk_ids (cosine distance) to the vector '${PROBE}' in a table truth5 with one column, chunk_id.`, context: "The ~chunks~ table is back, without an index, so a plain ORDER BY is exact.",
    checks: [{ label: "truth5 holds the exact 5 nearest chunks", pre: ["SET LOCAL enable_indexscan = off"], sql: `SELECT (SELECT count(*) FROM truth5) || '/' || (SELECT count(*) FROM truth5 WHERE chunk_id IN (SELECT chunk_id FROM chunks ORDER BY embedding <=> '${PROBE}' LIMIT 5))`, is: "5/5" }],
    solution: `CREATE TABLE truth5 AS\nSELECT chunk_id\nFROM chunks\nORDER BY embedding <=> '${PROBE}'\nLIMIT 5;` },

  /* ── Data Warehousing ── */
  { id: "x-dw-orderstar", after: "w-star", mode: "verify", title: "A Second Star", objective: "Build a small star for orders. dim_customer(customer_key, city, country): one row per customer, customer_key = customer_id, as the primary key. fact_orders(order_id, customer_key, order_date, lines): one row per order that isn't cancelled, where lines is its number of order lines, and customer_key is a foreign key to dim_customer.",
    checks: [
      { label: "dim_customer has one row per customer, with city and country", sql: "SELECT count(*) FROM dim_customer d JOIN customers c ON c.customer_id = d.customer_key WHERE d.city = c.city AND d.country = c.country", expect: "SELECT count(*) FROM customers" },
      { label: "fact_orders has one row per order that isn't cancelled", sql: "SELECT count(*) || '/' || count(DISTINCT order_id) FROM fact_orders", expect: "SELECT count(*) || '/' || count(*) FROM orders WHERE status <> 'cancelled'" },
      { label: "lines adds up to every line of those orders", sql: "SELECT sum(lines) FROM fact_orders", expect: LINES },
      { label: "Each fact row carries its order's customer and date", sql: "SELECT count(*) FROM fact_orders f JOIN orders o USING (order_id) WHERE f.customer_key = o.customer_id AND f.order_date = o.order_date", expect: "SELECT count(*) FROM orders WHERE status <> 'cancelled'" },
      { label: "A fact row for an unknown customer is rejected", rejects: "INSERT INTO fact_orders (order_id, customer_key, order_date, lines) VALUES (999999, 999999, DATE '2025-07-01', 1)" },
    ],
    solution: "CREATE TABLE dim_customer (customer_key integer PRIMARY KEY, city text NOT NULL, country text NOT NULL);\nINSERT INTO dim_customer SELECT customer_id, city, country FROM customers;\nCREATE TABLE fact_orders (order_id integer PRIMARY KEY, customer_key integer NOT NULL REFERENCES dim_customer, order_date date NOT NULL, lines integer NOT NULL);\nINSERT INTO fact_orders\nSELECT o.order_id, o.customer_id, o.order_date, count(oi.product_id)\nFROM orders o\nLEFT JOIN order_items oi USING (order_id)\nWHERE o.status <> 'cancelled'\nGROUP BY o.order_id, o.customer_id, o.order_date;" },
  { id: "x-dw-unitsload", after: "w-load", mode: "verify", title: "Another Re-runnable Load", objective: "product_units (product_id, units) holds the units sold of each product over orders that aren't cancelled, but it was last loaded for orders before 2025-06-01. Bring it fully up to date with ONE statement that would be safe to run twice.", context: "This problem adds the ~product_units~ table (~product_id~ is its primary key).",
    setup: () => ["CREATE TABLE product_units (product_id integer PRIMARY KEY, units integer NOT NULL)", `INSERT INTO product_units ${UNITS} AND o.order_date < '2025-06-01' GROUP BY oi.product_id`],
    checks: [
      { label: "Every product's units match the source exactly", sql: `SELECT count(*) FROM product_units p FULL JOIN (${UNITS} GROUP BY oi.product_id) s USING (product_id) WHERE p.units IS DISTINCT FROM s.units`, is: 0 },
      { label: "The total equals every unit sold (nothing doubled)", sql: "SELECT sum(units) FROM product_units", expect: "SELECT sum(oi.quantity) FROM orders o JOIN order_items oi USING (order_id) WHERE o.status <> 'cancelled'" },
    ],
    solution: `INSERT INTO product_units (product_id, units)\n${UNITS}\nGROUP BY oi.product_id\nON CONFLICT (product_id) DO UPDATE SET units = EXCLUDED.units;` },

  /* ── Application Code ── */
  { id: "x-app-drain", after: "a-tx", like: "a-tx", mode: "verify", title: "Empty a Warehouse Shelf", objective: "Write drain(conn, product_id, src, dst): move ALL of the product's stock from warehouse src to warehouse dst as one transaction. If src has no row for that product, raise ValueError, change nothing and leave no transaction open.", context: "The ~stock~ table (~warehouse~, ~product_id~, ~qty~) is back.",
    checks: [
      { label: "Draining product 1 from north moves all 10 to south", py: "_trial(lambda c: drain(c, 1, 'north', 'south')) == (None, False, [('north', 1, 0), ('north', 2, 0), ('south', 1, 14), ('south', 2, 6)])" },
      { label: "An unknown source warehouse raises ValueError", py: "_trial(lambda c: drain(c, 1, 'east', 'south'))[0] == 'ValueError'" },
      { label: "A failed drain changes nothing and leaves no transaction open", py: `_trial(lambda c: drain(c, 1, 'east', 'south'))[1:] == (False, ${STOCK_START})` },
    ],
    solution: `def drain(conn, product_id, src, dst):\n    with conn:\n        row = conn.execute("SELECT qty FROM stock WHERE warehouse = ? AND product_id = ?", (src, product_id)).fetchone()\n        if row is None:\n            raise ValueError("no stock row for that warehouse and product")\n        conn.execute("UPDATE stock SET qty = qty + ? WHERE warehouse = ? AND product_id = ?", (row[0], dst, product_id))\n        conn.execute("UPDATE stock SET qty = 0 WHERE warehouse = ? AND product_id = ?", (src, product_id))\n\ndrain(conn, 1, "north", "south")\nconn.execute("SELECT * FROM stock ORDER BY product_id, warehouse").fetchall()` },
  { id: "x-app-onequery", after: "a-nplus1", like: "a-nplus1", mode: "verify", title: "One Query, Not Eleven", objective: "Write customer_report(conn): for customers 1 to 10 return a list of (customer_id, email, number of orders), by customer_id, including customers with no orders. It must send at most 2 queries, however many customers there are.", context: "~count_queries(fn)~ is available again: it returns (result, number of queries sent).",
    checks: [
      { label: "customer_report returns the right rows", py: `(lambda rows: len(rows) == 10 and _rows(rows) == _rows(conn.execute("${TOP10}").fetchall()))(count_queries(customer_report)[0])` },
      { label: "It sends at most 2 queries", py: "count_queries(customer_report)[1] <= 2" },
    ],
    solution: `def customer_report(conn):\n    sql = """SELECT c.customer_id, c.email, COUNT(o.order_id)\n             FROM customers c\n             LEFT JOIN orders o USING (customer_id)\n             WHERE c.customer_id <= 10\n             GROUP BY c.customer_id, c.email\n             ORDER BY c.customer_id"""\n    return conn.execute(sql).fetchall()\n\nrows, queries = count_queries(customer_report)\nprint(len(rows), "rows from", queries, "queries")` },
  { id: "x-app-version", after: "a-migrate", like: "a-connect", mode: "verify", title: "Which Version Is This Database", objective: "Write current_version(conn): return the highest version recorded in the schema_migrations table, or 0 when that table is empty or doesn't exist yet. It must not create the table.",
    checks: [
      { label: "A database with no schema_migrations table is at version 0", py: "current_version(sqlite3.connect(':memory:')) == 0" },
      { label: "An empty schema_migrations table is version 0", py: "(lambda c: (c.execute('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY)'), current_version(c))[1] == 0)(sqlite3.connect(':memory:'))" },
      { label: "With versions 1, 2 and 5 recorded it returns 5", py: "(lambda c: (c.executescript('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY); INSERT INTO schema_migrations VALUES (1), (2), (5);'), current_version(c))[1] == 5)(sqlite3.connect(':memory:'))" },
      { label: "It doesn't create the table", py: "(lambda c: (current_version(c), c.execute(\"SELECT COUNT(*) FROM sqlite_master WHERE name = 'schema_migrations'\").fetchone()[0])[1] == 0)(sqlite3.connect(':memory:'))" },
    ],
    solution: `def current_version(conn):\n    exists = conn.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'").fetchone()[0]\n    if not exists:\n        return 0\n    row = conn.execute("SELECT MAX(version) FROM schema_migrations").fetchone()\n    return row[0] or 0\n\ncurrent_version(conn)` },
  { id: "x-app-withconn", after: "a-pool", mode: "verify", title: "Always Give It Back", objective: "Write with_conn(pool, fn): borrow a connection with pool.acquire(), return fn(connection), and release the connection back to the pool whether fn succeeds or raises. An error from fn must still reach the caller.", context: "Any object with ~acquire()~ and ~release(conn)~ works as the pool, including the ~Pool~ class from the lesson.",
    setup: () => [`class _FakePool:
    def __init__(self):
        self.out = 0
        self.released = []
    def acquire(self):
        self.out += 1
        return "conn-%d" % self.out
    def release(self, c):
        self.released.append(c)

def _try(fn):
    p = _FakePool()
    try:
        r = fn(p)
    except Exception as e:
        r = type(e).__name__
    return r, p.released
`],
    checks: [
      { label: "It returns what fn returns, and releases the connection", py: "_try(lambda p: with_conn(p, lambda c: c.upper())) == ('CONN-1', ['conn-1'])" },
      { label: "When fn raises, the error reaches the caller and the connection is still released", py: "_try(lambda p: with_conn(p, lambda c: 1 / 0)) == ('ZeroDivisionError', ['conn-1'])" },
      { label: "Each call borrows exactly one connection", py: "_try(lambda p: (with_conn(p, len), with_conn(p, len), p.out)[2]) == (2, ['conn-1', 'conn-2'])" },
    ],
    solution: `def with_conn(pool, fn):\n    conn = pool.acquire()\n    try:\n        return fn(conn)\n    finally:\n        pool.release(conn)` },

  /* ── Redis ── */
  { id: "x-kv-fill", after: "k-aside", like: "k-aside", mode: "verify", title: "Two More Cache Misses", objective: "Products 5 and 9 were just requested and neither is cached. For each: read the row with DB.GET, then store that exact JSON under cache:product:<id> with a 120 second expiry.",
    checks: [
      { label: "cache:product:5 holds exactly what the database returns", same: ["GET cache:product:5", "DB.GET products 5"] },
      { label: "cache:product:5 expires within 120 seconds", cmd: "TTL cache:product:5", min: 1, max: 120 },
      { label: "cache:product:9 holds exactly what the database returns", same: ["GET cache:product:9", "DB.GET products 9"] },
      { label: "cache:product:9 expires within 120 seconds", cmd: "TTL cache:product:9", min: 1, max: 120 },
    ],
    solution: `SET cache:product:5 '{"product_id":5,"name":"Down Jacket","price":249,"stock":18}' EX 120\nSET cache:product:9 '{"product_id":9,"name":"Climbing Helmet","price":89,"stock":6}' EX 120` },
  { id: "x-kv-reprice9", after: "k-stale", like: "k-stale", mode: "verify", title: "Write, Then Fix the Cache", objective: "Product 9's price goes up to 95. Write it to the database with DB.SET, then make cache:product:9 hold the new row with an expiry of at most 300 seconds. While you're there, cache:product:7 is still stale: delete it so the next read reloads it.",
    checks: [
      { label: "The database says product 9 costs 95", cmd: "DB.GET products 9", is: `{"product_id":9,"name":"Climbing Helmet","price":95,"stock":6}` },
      { label: "cache:product:9 holds exactly what the database returns", same: ["GET cache:product:9", "DB.GET products 9"] },
      { label: "cache:product:9 expires within 300 seconds", cmd: "TTL cache:product:9", min: 1, max: 300 },
      { label: "The stale copy of product 7 is gone", cmd: "EXISTS cache:product:7", is: 0 },
    ],
    solution: `DB.SET products 9 price 95\nSET cache:product:9 '{"product_id":9,"name":"Climbing Helmet","price":95,"stock":6}' EX 300\nDEL cache:product:7` },
];
