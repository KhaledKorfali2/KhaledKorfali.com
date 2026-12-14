// Course: Databases from Application Code. How programs talk to a database:
// connections, parameters, transactions, the N+1 trap, migrations and pools.
// Engine: real CPython (Pyodide) with Python's built-in sqlite3 driver; the
// shop is a SQLite database reached through a connection called conn.
// Note for authors: "~" is the inline-code marker, so keep Python's tilde
// operator out of the prose, and keep backslashes out of lesson code.
import { SQLITE_SCHEMA } from "../data/shop.js";

const code = (s) => `\n~~~python\n${s}\n~~~`;
const TABLES = ["categories", "customers", "products", "employees", "orders", "order_items"];
// Every challenge starts with the shop loaded into an in-memory SQLite database.
const DB = `import sqlite3
conn = sqlite3.connect(":memory:")
conn.executescript("""${SQLITE_SCHEMA.join(";\n")};""")
for _n in ${JSON.stringify(TABLES)}:
    globals()[_n].to_sql(_n, conn, if_exists="append", index=False)
conn.commit()
del ${TABLES.join(", ")}, _n

def _copy():
    # A scratch copy for the checklist. Dumping (not conn.backup) so it also works while conn has a transaction open.
    c = sqlite3.connect(":memory:")
    c.executescript("".join(line + chr(10) for line in conn.iterdump()))
    return c

def _rows(r):
    return [tuple(x) if not isinstance(x, dict) else x for x in r]
`;
const STOCK_ROWS = "('north', 1, 10), ('south', 1, 4), ('north', 2, 0), ('south', 2, 6)";
const STOCK = `conn.executescript("""CREATE TABLE stock (warehouse TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products (product_id), qty INTEGER NOT NULL CHECK (qty >= 0), PRIMARY KEY (warehouse, product_id));
INSERT INTO stock VALUES ${STOCK_ROWS};""")

def _trial(fn):
    c = _copy()
    c.executescript("DELETE FROM stock; INSERT INTO stock VALUES ${STOCK_ROWS};")
    err = None
    try:
        fn(c)
    except Exception as e:
        err = type(e).__name__
    still_open = c.in_transaction
    c.rollback()
    return err, still_open, c.execute("SELECT warehouse, product_id, qty FROM stock ORDER BY 1, 2").fetchall()
`;
const COUNT = `def count_queries(fn):
    """Run fn(connection) on a scratch copy of the database and return (result, number of SQL statements it sent)."""
    c = _copy()
    seen = []
    c.set_trace_callback(seen.append)
    try:
        result = fn(c)
    finally:
        c.set_trace_callback(None)
    return result, len(seen)
`;
const MIG = `_PRISTINE = "".join(line + chr(10) for line in conn.iterdump())

def _mig(runs=1, old_release=False):
    # Always start from the database as it was before any migration, whatever has been run on conn since.
    c = sqlite3.connect(":memory:")
    c.executescript(_PRISTINE)
    if old_release:
        c.executescript("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY); INSERT INTO schema_migrations VALUES (1); CREATE TABLE coupons (code TEXT PRIMARY KEY, percent_off INTEGER NOT NULL);")
    out, err = [], None
    try:
        for _i in range(runs):
            out.append(list(migrate(c)))
    except Exception as e:
        err = type(e).__name__
    c.rollback()
    def q(sql):
        try:
            return [r[0] for r in c.execute(sql).fetchall()]
        except Exception:
            return None
    return {"err": err, "returned": out, "versions": q("SELECT version FROM schema_migrations ORDER BY 1"),
            "coupons": q("SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'coupons'") == [1],
            "tier": "loyalty_tier" in (q("SELECT name FROM pragma_table_info('customers')") or []),
            "index": q("SELECT count(*) FROM sqlite_master WHERE type = 'index' AND name = 'idx_orders_customer' AND tbl_name = 'orders'") == [1]}
`;
const POOL = `def _pool(kind):
    made = []
    def factory():
        made.append(sqlite3.connect(":memory:"))
        return made[-1]
    try:
        p = Pool(factory, 3)
        if kind == "lazy":
            return len(made) == 0
        if kind == "reuse":
            for _i in range(50):
                c = p.acquire()
                c.execute("SELECT 1").fetchone()
                p.release(c)
            return len(made) == 1
        held = [p.acquire(), p.acquire(), p.acquire()]
        if kind == "cap":
            return len(made) == 3 and len({id(x) for x in held}) == 3
        try:
            p.acquire()
            return False
        except RuntimeError:
            if kind == "exhaust":
                return len(made) == 3
        p.release(held[0])
        return p.acquire() is held[0] and len(made) == 3
    except Exception:
        return False
`;

const UPD = (sign, who) => `conn.execute("UPDATE stock SET qty = qty ${sign} ? WHERE warehouse = ? AND product_id = ?", (qty, ${who}, product_id))`;
const MIGRATIONS_2 = `MIGRATIONS = [
    (1, "CREATE TABLE coupons (code TEXT PRIMARY KEY, percent_off INTEGER NOT NULL)"),
    (2, "ALTER TABLE customers ADD COLUMN loyalty_tier TEXT NOT NULL DEFAULT 'none'"),`;
const MIGRATE_SOLUTION = `${MIGRATIONS_2}
    (3, "CREATE INDEX idx_orders_customer ON orders (customer_id)"),
]

def migrate(conn):
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)")
    done = {row[0] for row in conn.execute("SELECT version FROM schema_migrations")}
    applied = []
    for version, sql in sorted(MIGRATIONS):
        if version in done:
            continue
        with conn:
            conn.execute(sql)
            conn.execute("INSERT INTO schema_migrations (version) VALUES (?)", (version,))
        applied.append(version)
    return applied

migrate(conn)`;
const POOL_SOLUTION = `class Pool:
    def __init__(self, factory, size):
        self.factory = factory
        self.size = size
        self.idle = []
        self.created = 0

    def acquire(self):
        if self.idle:
            return self.idle.pop()
        if self.created >= self.size:
            raise RuntimeError("pool exhausted")
        self.created += 1
        return self.factory()

    def release(self, conn):
        self.idle.append(conn)

pool = Pool(lambda: sqlite3.connect(":memory:"), 3)
c = pool.acquire()
pool.release(c)
pool.acquire() is c`;

export default [
  {
    id: "a-connect",
    title: "Connections and Cursors",
    level: 2, time: 12, slug: "driver_basics",
    tags: ["driver", "connection", "cursor", "fetchall"],
    mode: "verify",
    objective: "Write a function cheapest(conn, n) that returns the n cheapest products that are not discontinued, cheapest first (ties by name), as a list of dictionaries with the keys name and price.",
    lesson: `Until now you typed SQL into a console. Applications do the same thing from code, through a library called a **driver**. Every language has one per database: ~sqlite3~, ~psycopg~ and ~mysql-connector~ in Python, ~pg~ in Node, JDBC in Java. They differ in details and share one shape.

This console is real Python. The shop is a SQLite database, already open as ~conn~.

### The three objects
~~~python
import sqlite3
conn = sqlite3.connect("shop.db")          # 1. a connection: one session with the database

cur = conn.execute("SELECT name, price FROM products")   # 2. a cursor: one running query

row = cur.fetchone()        # 3. rows: plain tuples, ('Ridgeline 2P Tent', 329.0)
rest = cur.fetchall()       # every remaining row, as a list
~~~
A cursor is also iterable, which avoids loading a big result into memory at once:
~~~python
for name, price in conn.execute("SELECT name, price FROM products"):
    print(name, price)
~~~

### Rows are tuples
The driver hands back values by position. Code such as ~row[3]~ breaks the day someone adds a column, so most programs convert rows to something with names:
~~~python
cur = conn.execute("SELECT name, price FROM products LIMIT 2")
[{"name": name, "price": price} for name, price in cur.fetchall()]
~~~
or tell the driver to do it with ~conn.row_factory = sqlite3.Row~, after which ~row["name"]~ works and ~dict(row)~ gives a dictionary.

### Passing a value in
Where the query needs a value from your program, put a ~?~ in the SQL and pass the values separately, as a tuple:
~~~python
conn.execute("SELECT name FROM products WHERE price < ? LIMIT ?", (50, 5))
~~~
The next lesson is about why it must be done this way.

### Connections are expensive
With a server database, opening a connection means a network handshake, authentication and a new process or thread on the server: milliseconds, where a query takes microseconds. Programs open a few and reuse them. The last lesson in this course builds the thing that manages that.

The sidebar lists the tables in ~conn~. In SQLite a boolean is stored as 0 or 1.`,
    hints: ["The query: ~SELECT name, price FROM products WHERE discontinued = 0 ORDER BY price, name LIMIT ?~ with ~(n,)~ as the parameters. The comma makes it a one-item tuple.", "Turn each row into a dictionary: ~[{\"name\": name, \"price\": price} for name, price in cur.fetchall()]~", `The whole function:${code('def cheapest(conn, n):\n    cur = conn.execute("SELECT name, price FROM products WHERE discontinued = 0 ORDER BY price, name LIMIT ?", (n,))\n    return [{"name": name, "price": price} for name, price in cur.fetchall()]\n\ncheapest(conn, 3)')}`],
    starter: 'cur = conn.execute("SELECT name, price FROM products ORDER BY price LIMIT 3")\ncur.fetchall()',
    setup: () => [DB],
    checks: [
      { label: "cheapest is a function", py: "callable(cheapest)" },
      { label: "cheapest(conn, 3) returns three dictionaries with name and price", py: "(lambda r: len(r) == 3 and all(isinstance(x, dict) and set(x) == {'name', 'price'} for x in r))([dict(x) for x in cheapest(_copy(), 3)])" },
      { label: "They are the three cheapest products still on sale, in order", py: "[dict(x) for x in cheapest(_copy(), 3)] == sol['cheapest'](sol['conn'], 3)" },
      { label: "It works for other values of n", py: "[dict(x) for x in cheapest(_copy(), 7)] == sol['cheapest'](sol['conn'], 7) and cheapest(_copy(), 0) == []" },
    ],
    solution: 'def cheapest(conn, n):\n    cur = conn.execute("SELECT name, price FROM products WHERE discontinued = 0 ORDER BY price, name LIMIT ?", (n,))\n    return [{"name": name, "price": price} for name, price in cur.fetchall()]\n\ncheapest(conn, 3)',
    debrief: `A driver gives you a connection (a session), cursors (running queries) and rows (tuples by position). Convert rows to named values early, and pass values to queries separately from the SQL text.

**Close what you open.** A connection holds resources on the server until it is closed. In Python, ~contextlib.closing(sqlite3.connect(…))~ or a ~try~ / ~finally~ makes sure that happens when an error is raised. A leaked connection per failed request is a classic way to take a database down.

**Fetch what you need.** ~fetchall()~ on a million-row table builds a million tuples in memory. Iterate over the cursor, or ask for pages with LIMIT.

**The same shape everywhere.** Python's drivers follow a shared specification (DB-API 2.0), so ~psycopg~ for PostgreSQL looks almost identical: ~connect~, ~cursor~, ~execute~, ~fetchall~. The placeholder differs: ~?~ in sqlite3, ~%s~ in psycopg and MySQL drivers.`,
  },

  {
    id: "a-params",
    title: "Parameterised Queries",
    level: 3, time: 15, slug: "data_is_not_code",
    tags: ["SQL injection", "placeholders", "security"],
    mode: "verify",
    objective: "The orders_for(conn, email) function in the editor builds its SQL by pasting the email into the string. Rewrite it so the email is passed as a parameter. It must return the same list of (order_id, status) tuples for a real customer, and nothing for an email that isn't in the table, whatever characters it contains.",
    lesson: `Run the starter. A lookup for one customer's orders returns **every order in the shop**, because the "email" was ~' OR '1'='1~.

### What happened
The function builds its query with string formatting:
~~~python
sql = f"SELECT … WHERE c.email = '{email}'"
~~~
With an ordinary email that produces what the author expected. With the input above it produces
~~~sql
… WHERE c.email = '' OR '1'='1'
~~~
The quote in the input **closed the string**, and the rest of the input was read as SQL. This is **SQL injection**. With it an outsider can read any table the account can read, and on some drivers and databases append a second statement that changes or deletes data. It has been near the top of every list of web vulnerabilities for twenty-five years, and it is entirely preventable.

It also breaks for honest users: try an email containing an apostrophe, such as ~pat.o'neil@example.com~, and the query is a syntax error.

### The fix
Never build SQL from values. Send the SQL and the values **separately**:
~~~python
conn.execute("SELECT name FROM products WHERE price < ?", (50,))
~~~
The ~?~ is a placeholder. The database receives the statement with a hole in it, plans it, and only then is given the value, as data. Nothing in the value can ever be read as SQL, because the SQL has already been parsed. Quotes, semicolons and comment markers are just characters in a string.

Named placeholders read better when there are several:
~~~python
conn.execute("SELECT name FROM products WHERE price < :max AND stock > :min", {"max": 50, "min": 0})
~~~

### What does not work
- **Escaping quotes yourself** (replacing ~'~ with ~''~). Every home-made escaper has been beaten by an encoding or a context its author didn't think of.
- **Checking the input for "bad words".** Real names contain apostrophes; real attacks don't need the words you thought to block.

### What placeholders cannot do
A placeholder stands for a **value**. It can't stand for a table name, a column name or a keyword such as ASC. When those must vary (a sortable table, say), choose from a fixed list in your code: ~{"price": "price", "name": "name"}[user_choice]~, never the user's text itself.`,
    hints: ["Keep the SQL as one constant string with ~?~ where the email goes: ~WHERE c.email = ?~. No f-string, no quotes around the placeholder.", "Pass the value as the second argument: ~conn.execute(sql, (email,))~.", `The whole function:${code('def orders_for(conn, email):\n    sql = "SELECT o.order_id, o.status FROM orders o JOIN customers c USING (customer_id) WHERE c.email = ? ORDER BY o.order_id"\n    return conn.execute(sql, (email,)).fetchall()')}`],
    starter: `def orders_for(conn, email):\n    sql = f"SELECT o.order_id, o.status FROM orders o JOIN customers c USING (customer_id) WHERE c.email = '{email}' ORDER BY o.order_id"\n    return conn.execute(sql).fetchall()\n\nlen(orders_for(conn, "' OR '1'='1"))`,
    setup: () => [DB + `
def _email():
    return conn.execute("SELECT c.email FROM customers c JOIN orders o USING (customer_id) ORDER BY c.customer_id LIMIT 1").fetchone()[0]
`],
    checks: [
      { label: "A real customer's orders come back as (order_id, status)", py: "(lambda e: len(orders_for(_copy(), e)) > 0 and _rows(orders_for(_copy(), e)) == sol['orders_for'](sol['conn'], e))(_email())" },
      { label: "The input ' OR '1'='1 returns nothing", py: "_rows(orders_for(_copy(), \"' OR '1'='1\")) == []" },
      { label: "An email containing an apostrophe is handled, not a syntax error", py: "_rows(orders_for(_copy(), \"pat.o'neil@example.com\")) == []" },
      { label: "The SQL text is a constant with a placeholder in it", py: "any(isinstance(k, str) and 'email' in k and ('?' in k or ':' in k) for k in orders_for.__code__.co_consts)" },
    ],
    solution: 'def orders_for(conn, email):\n    sql = "SELECT o.order_id, o.status FROM orders o JOIN customers c USING (customer_id) WHERE c.email = ? ORDER BY o.order_id"\n    return conn.execute(sql, (email,)).fetchall()\n\nlen(orders_for(conn, "\' OR \'1\'=\'1"))',
    debrief: `Send SQL and values separately. A placeholder keeps data from ever being read as code, which closes SQL injection completely and makes odd but legitimate input (apostrophes, percent signs) just work.

**Review rule.** Any query built with an f-string, ~+~, ~%~ or ~.format()~ from a value that came from outside the program is a bug, whether or not anyone has exploited it yet. This is easy to search a codebase for.

**Defence in depth.** Parameters stop the injection. Least privilege, from the MySQL and PostgreSQL courses, limits the damage of the one that gets through anyway: an account that can only SELECT from three tables can't drop anything.

**A bonus.** Because the statement text no longer changes with each value, the database can reuse its plan. Parameterised queries are often faster as well as safe.

**ORMs and query builders** generate parameterised SQL for you, which is one good reason to use them. They all have a "raw SQL" escape hatch, and the rule applies there unchanged.`,
  },

  {
    id: "a-tx",
    title: "Transactions in Code",
    level: 3, time: 15, slug: "all_or_nothing_in_code",
    tags: ["transactions", "commit", "rollback", "context manager"],
    mode: "verify",
    objective: "move_stock(conn, product_id, src, dst, qty) moves stock between warehouses in the stock table. As written, a move that fails halfway leaves stock added to one warehouse and never taken from the other. Make the two updates one transaction: both happen or neither does, the error still reaches the caller, and no transaction is left open.",
    lesson: `The ~stock~ table has a rule: ~CHECK (qty >= 0)~. Run the starter. It tries to move 5 units of product 2 out of the north warehouse, which holds none. The second update fails, as it should, and the first one had already been committed. Five units now exist that nobody bought.

### The same idea, a different place
You met BEGIN, COMMIT and ROLLBACK in the console. In an application the transaction is controlled by the code, and the difficulty is the same every time: **an exception between two statements must undo the first.**

### How Python's sqlite3 handles it
The driver opens a transaction for you before the first INSERT, UPDATE or DELETE. It stays open until you call ~conn.commit()~ or ~conn.rollback()~. Close the connection without committing and the changes are gone.

Written out by hand:
~~~python
try:
    conn.execute("UPDATE …")
    conn.execute("UPDATE …")
    conn.commit()
except Exception:
    conn.rollback()
    raise
~~~
~raise~ on its own re-raises the error, so the caller still finds out.

### The idiom
Every driver has a shorter form for that. In sqlite3 the connection is a context manager:
~~~python
with conn:
    conn.execute("UPDATE …")
    conn.execute("UPDATE …")
~~~
Leaving the block normally commits. Leaving it because of an exception rolls back and lets the exception continue. (It does **not** close the connection, despite how ~with open(…)~ behaves.)

### Two rules
1. **One unit of work, one transaction.** Decide what must succeed or fail together and put exactly that inside the block. A ~commit()~ in the middle, as in the starter, cuts it in two.
2. **Keep it short.** No network calls, emails or waiting for a user inside a transaction: the rows you touched stay locked until it ends.`,
    hints: ["Remove both ~conn.commit()~ calls and put the two ~conn.execute(…)~ lines inside ~with conn:~.", "Don't catch the exception yourself unless you re-raise it: the caller needs to know the move failed.", `The whole function:${code(`def move_stock(conn, product_id, src, dst, qty):\n    with conn:\n        ${UPD("+", "dst")}\n        ${UPD("-", "src")}`)}`],
    starter: `def move_stock(conn, product_id, src, dst, qty):\n    ${UPD("+", "dst")}\n    conn.commit()\n    ${UPD("-", "src")}\n    conn.commit()\n\ntry:\n    move_stock(conn, 2, "north", "south", 5)\nexcept sqlite3.IntegrityError as e:\n    print("failed:", e)\n\nconn.execute("SELECT * FROM stock ORDER BY product_id, warehouse").fetchall()`,
    setup: () => [DB + STOCK],
    checks: [
      { label: "A valid move takes 3 from north and adds 3 to south", py: "_trial(lambda c: move_stock(c, 1, 'north', 'south', 3)) == (None, False, [('north', 1, 7), ('north', 2, 0), ('south', 1, 7), ('south', 2, 6)])" },
      { label: "Moving more than a warehouse holds still raises the error", py: "_trial(lambda c: move_stock(c, 2, 'north', 'south', 5))[0] == 'IntegrityError'" },
      { label: "A failed move changes nothing", py: "_trial(lambda c: move_stock(c, 2, 'north', 'south', 5))[2] == [('north', 1, 10), ('north', 2, 0), ('south', 1, 4), ('south', 2, 6)]" },
      { label: "No transaction is left open after a failure", py: "_trial(lambda c: move_stock(c, 2, 'north', 'south', 5))[1] is False" },
    ],
    solution: `def move_stock(conn, product_id, src, dst, qty):\n    with conn:\n        ${UPD("+", "dst")}\n        ${UPD("-", "src")}\n\nconn.execute("SELECT * FROM stock ORDER BY product_id, warehouse").fetchall()`,
    debrief: `In application code a transaction is a block: everything inside commits together, and an exception rolls all of it back and carries on up to the caller. In sqlite3 that block is ~with conn:~.

The starter's bug has a name, a **partial write**, and it rarely shows up in testing because the second statement almost never fails. It shows up in production as numbers that don't add up, months later.

**Other drivers, same idea.** psycopg: ~with conn.transaction():~. SQLAlchemy: ~with session.begin():~. Django: ~with transaction.atomic():~. Each one commits on success and rolls back on an exception.

**Autocommit.** Many drivers can be switched to commit after every statement. That is fine for single statements and exactly wrong for a unit of work like this one. Know which mode your connection is in.

**Retries.** On a server database a transaction can fail through no fault of its own (a deadlock, a serialization failure). Because it is all-or-nothing, the correct response is to run the whole block again, which is only safe if the block has no side effects outside the database.`,
  },

  {
    id: "a-nplus1",
    title: "The N+1 Query Trap",
    level: 3, time: 15, slug: "one_query_not_many",
    tags: ["N+1", "ORM", "JOIN", "round trips"],
    mode: "verify",
    objective: "pending_report(conn) returns (order_id, customer email, number of order lines) for every pending order, by order_id. It sends one query for the list and then two more for every order. Rewrite it to return the same list using at most 2 queries.",
    lesson: `Run the starter. ~count_queries~ runs a function against a scratch copy of the database and reports how many SQL statements it sent. For a report with a handful of rows, the answer is surprisingly large.

### The pattern
~~~python
orders = conn.execute("SELECT … FROM orders WHERE status = 'pending'").fetchall()   # 1 query
for order in orders:
    conn.execute("SELECT email FROM customers WHERE customer_id = ?", …)            # + N queries
~~~
One query for the list, then one (here, two) for **each** row: the **N+1 problem**. With 10 pending orders it is 21 queries. With 10,000 it is 20,001.

~~~diagram
{"type": "sequence", "actors": ["App", "Database"], "steps": [{"from": 0, "to": 1, "text": "SELECT … FROM orders LIMIT 3"}, {"from": 1, "to": 0, "text": "3 orders", "dashed": true}, {"from": 0, "to": 1, "text": "SELECT … customer 12", "tone": "warn"}, {"from": 0, "to": 1, "text": "SELECT … customer 40", "tone": "warn"}, {"from": 0, "to": 1, "text": "SELECT … customer 7", "tone": "warn"}, {"note": "1 query for the list + N for the rows = N + 1 round trips", "tone": "warn"}, {"from": 0, "to": 1, "text": "SELECT … FROM orders JOIN customers", "tone": "good"}, {"from": 1, "to": 0, "text": "3 rows, names included", "dashed": true, "tone": "good"}], "caption": "Each arrow is a trip across the network. The loop makes one trip per order; the join gets the same data in one."}
~~~

### Why it is slow
Each query is fast. Each one is also a **round trip**: send, wait, receive. Against a server a few milliseconds away, 20,001 round trips is the better part of a minute, to fetch data one query could return in a few milliseconds. In this console the database is in the same process, so you won't feel it; in production it is the single most common cause of a slow page.

### Where it comes from: ORMs
An object-relational mapper lets you write
~~~python
for order in Order.objects.filter(status="pending"):
    print(order.customer.email)       # looks like an attribute
~~~
That innocent ~order.customer~ runs a SELECT the first time it is touched (**lazy loading**), once per order. Nothing in the code looks like a query in a loop, which is why this is called a trap.

### Two fixes
**Join.** Ask the database for everything at once. This is what the joins track taught:
~~~sql
SELECT o.order_id, c.email, count(oi.product_id)
FROM orders o
JOIN customers c USING (customer_id)
LEFT JOIN order_items oi USING (order_id)
WHERE o.status = 'pending'
GROUP BY o.order_id, c.email
~~~
**Batch.** Fetch the list, then fetch all the related rows in one second query with ~WHERE customer_id IN (…)~, and match them up in code. Two queries however long the list is. This is what an ORM's "eager loading" option does: ~select_related~ and ~prefetch_related~ in Django, ~joinedload~ and ~selectinload~ in SQLAlchemy.`,
    hints: ["One query can return all three columns: join orders to customers, LEFT JOIN order_items, and GROUP BY the order.", "~SELECT o.order_id, c.email, count(oi.product_id) FROM orders o JOIN customers c USING (customer_id) LEFT JOIN order_items oi USING (order_id) WHERE o.status = 'pending' GROUP BY o.order_id, c.email ORDER BY o.order_id~", `The whole function:${code('def pending_report(conn):\n    sql = """SELECT o.order_id, c.email, count(oi.product_id)\n             FROM orders o\n             JOIN customers c USING (customer_id)\n             LEFT JOIN order_items oi USING (order_id)\n             WHERE o.status = \'pending\'\n             GROUP BY o.order_id, c.email\n             ORDER BY o.order_id"""\n    return conn.execute(sql).fetchall()\n\ncount_queries(pending_report)[1]')}`],
    starter: `def pending_report(conn):\n    report = []\n    orders = conn.execute("SELECT order_id, customer_id FROM orders WHERE status = 'pending' ORDER BY order_id").fetchall()\n    for order_id, customer_id in orders:\n        email = conn.execute("SELECT email FROM customers WHERE customer_id = ?", (customer_id,)).fetchone()[0]\n        items = conn.execute("SELECT count(*) FROM order_items WHERE order_id = ?", (order_id,)).fetchone()[0]\n        report.append((order_id, email, items))\n    return report\n\nrows, queries = count_queries(pending_report)\nprint(len(rows), "rows from", queries, "queries")`,
    setup: () => [DB + COUNT],
    checks: [
      { label: "pending_report returns the same rows as before", py: "_rows(count_queries(pending_report)[0]) == sol['_rows'](sol['count_queries'](sol['pending_report'])[0]) and len(count_queries(pending_report)[0]) > 0" },
      { label: "It sends at most 2 queries", py: "count_queries(pending_report)[1] <= 2" },
    ],
    solution: `def pending_report(conn):\n    sql = """SELECT o.order_id, c.email, count(oi.product_id)\n             FROM orders o\n             JOIN customers c USING (customer_id)\n             LEFT JOIN order_items oi USING (order_id)\n             WHERE o.status = 'pending'\n             GROUP BY o.order_id, c.email\n             ORDER BY o.order_id"""\n    return conn.execute(sql).fetchall()\n\nrows, queries = count_queries(pending_report)\nprint(len(rows), "rows from", queries, "queries")`,
    debrief: `N+1 is one query for a list followed by one more per row. The fix is to fetch related data in bulk, with a join or a single IN query, so the number of queries doesn't grow with the number of rows.

**How to find it.** You counted queries, and that is the real technique. Turn on query logging in development (every ORM can print the SQL it sends), load one page, and read the log. The same SELECT repeated with a different id each time is the signature. Many teams add a test that fails if a page sends more than a set number of queries.

**ORMs are not the problem.** They save a great deal of repetitive code and they parameterise everything. The cost is that queries become invisible. Use the ORM, and know what SQL each line of it sends.

**The opposite mistake** exists too: one enormous join across six tables that returns each order line repeated for every combination. Two or three well-chosen queries are often better than either extreme.`,
  },

  {
    id: "a-migrate",
    title: "Schema Migrations",
    level: 4, time: 18, slug: "versioned_schema",
    tags: ["migrations", "schema_migrations", "deploys"],
    mode: "verify",
    objective: "Finish the migration runner. Add migration 3, which creates an index named idx_orders_customer on orders (customer_id). Then make migrate(conn) keep a table schema_migrations (version INTEGER PRIMARY KEY), apply only the versions not yet recorded there, in order, record each one in the same transaction as its change, and return the list of versions it applied in that call.",
    lesson: `An application's code and its database schema change together. Version 2.4 of the code expects a ~loyalty_tier~ column; version 2.3 did not have it. The code is in git. Where is the schema?

Typing ALTER TABLE into production by hand does not scale past one person and one server: nobody can say which changes have been applied where, and a new developer can't build a matching database.

### Migrations
A **migration** is one small, numbered schema change, kept in the repository with the code:
~~~
001_create_coupons.sql
002_add_loyalty_tier.sql
003_index_orders_customer.sql
~~~
A **migration runner** applies them. The database itself remembers which ones it has had, in a small table:
~~~sql
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY);
~~~
On every deploy the runner does the same thing:
1. Create that table if it isn't there.
2. Read the versions already recorded.
3. For each migration **not** recorded, in order: run it and record it.

A brand-new database gets all of them. Production, which already has 1 and 2, gets only 3. Running it again does nothing. That is the whole idea, and every tool (Flyway, Alembic, Django and Rails migrations, golang-migrate) is an elaboration of it.

### Change and record together
If the change is applied and the program dies before the version is recorded, the next run applies it twice. Put both in one transaction:
~~~python
with conn:
    conn.execute(sql)
    conn.execute("INSERT INTO schema_migrations (version) VALUES (?)", (version,))
~~~

### The starter
The ~migrate~ in the editor runs every migration every time. It works exactly once: a second run fails with *table coupons already exists*. It is not called in the starter, so your database is still untouched.

Useful pieces: ~CREATE TABLE IF NOT EXISTS~, a set of the versions already applied, and ~sorted(MIGRATIONS)~.`,
    hints: ["Add ~(3, \"CREATE INDEX idx_orders_customer ON orders (customer_id)\")~ to the list. In ~migrate~, start with ~conn.execute(\"CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)\")~.", "Read what's done: ~done = {row[0] for row in conn.execute(\"SELECT version FROM schema_migrations\")}~. Loop over ~sorted(MIGRATIONS)~ and skip versions in ~done~.", `For each remaining one:${code('with conn:\n    conn.execute(sql)\n    conn.execute("INSERT INTO schema_migrations (version) VALUES (?)", (version,))\napplied.append(version)')}and ~return applied~ at the end.`],
    starter: `${MIGRATIONS_2}\n]\n\ndef migrate(conn):\n    for version, sql in MIGRATIONS:\n        conn.execute(sql)\n    conn.commit()\n\n[version for version, sql in MIGRATIONS]`,
    setup: () => [DB + MIG],
    checks: [
      { label: "On a fresh database, migrate applies and returns versions 1, 2 and 3", py: "(lambda r: r['err'] is None and r['returned'] == [[1, 2, 3]] and r['versions'] == [1, 2, 3])(_mig())" },
      { label: "The coupons table, the loyalty_tier column and idx_orders_customer all exist afterwards", py: "(lambda r: r['coupons'] and r['tier'] and r['index'])(_mig())" },
      { label: "Running it a second time applies nothing and raises no error", py: "(lambda r: r['err'] is None and r['returned'] == [[1, 2, 3], []])(_mig(runs=2))" },
      { label: "A database that already has version 1 gets only 2 and 3", py: "(lambda r: r['err'] is None and r['returned'] == [[2, 3]] and r['versions'] == [1, 2, 3] and r['tier'] and r['index'])(_mig(old_release=True))" },
    ],
    solution: MIGRATE_SOLUTION,
    debrief: `A migration is a numbered schema change kept with the code; the runner applies the ones a database hasn't had and records each in a ~schema_migrations~ table, so any database can be brought to the current version by running the same command.

**Never edit a migration that has been applied anywhere.** Other databases have already run the old text. Fix a mistake with a new migration.

**Deploying without downtime.** Old code and new schema run side by side for a while during a deploy, so changes are made in compatible steps: add a column as nullable or with a default; deploy code that writes it; backfill; only then add NOT NULL, and drop the old column in a later release. This is often called *expand and contract*.

**Locks.** On a large table, some ALTERs rewrite or lock the whole table. PostgreSQL's ~CREATE INDEX CONCURRENTLY~ and MySQL's online DDL exist for this, and a migration that is instant on a laptop can stall production. Test migrations against production-sized data.

**A note on SQLite and Python.** In PostgreSQL, DDL is transactional: a failed migration rolls back cleanly. Python's sqlite3 module in its default mode commits before a DDL statement, so the pairing here is not as atomic as it looks; real runners for SQLite issue an explicit ~BEGIN~. MySQL commits implicitly on every DDL statement and can't roll one back at all.`,
  },

  {
    id: "a-pool",
    title: "A Connection Pool",
    level: 4, time: 18, slug: "borrow_and_return",
    tags: ["connection pool", "resources", "concurrency"],
    mode: "verify",
    objective: "Write a class Pool(factory, size). acquire() returns an idle connection if there is one; otherwise it calls factory() to open a new one, but never more than size in total; if all are in use it raises RuntimeError. release(conn) hands a connection back for reuse. Opening nothing until the first acquire().",
    lesson: `Run the starter. Fifty requests, fifty connections opened and thrown away.

### Why that matters
On a server database, opening a connection costs a TCP handshake, usually TLS, authentication, and on PostgreSQL a whole new server process. That is several milliseconds before the first query, often longer than the query itself. And the server has a hard limit (~max_connections~, 100 by default on PostgreSQL). A busy site that opens a connection per request runs out, and every new request fails with *too many connections*.

### The pool
A **connection pool** keeps a small set of open connections and lends them out:
~~~python
conn = pool.acquire()     # borrow
try:
    conn.execute(…)
finally:
    pool.release(conn)    # always give it back
~~~
Fifty requests, one after another, now need **one** connection. Fifty at the same moment need at most ~size~, and the pool decides what happens to the ones that can't get one.

### What a pool tracks
- the connections that are **idle**, ready to lend;
- how many it has **created** in total, so it never exceeds its size;
- a way to make new ones: the ~factory~, a function that opens a connection.

### Your version
~~~python
class Pool:
    def __init__(self, factory, size): …
    def acquire(self): …
    def release(self, conn): …
~~~
- **Lazy:** create nothing in ~__init__~.
- ~acquire~: an idle one if available; otherwise a new one if fewer than ~size~ exist; otherwise ~raise RuntimeError("pool exhausted")~.
- ~release~: put it back with the idle ones.

A production pool **waits** for a connection to come back, up to a timeout, instead of failing at once, and is safe to use from many threads. Yours can skip both: the logic of borrowing and returning is the part worth writing once by hand.`,
    hints: ["In ~__init__~ store ~factory~ and ~size~, an empty list ~self.idle~ and a counter ~self.created = 0~.", "~acquire~: ~if self.idle: return self.idle.pop()~, then ~if self.created >= self.size: raise RuntimeError(\"pool exhausted\")~, then count one more and ~return self.factory()~.", `The whole class:${code(POOL_SOLUTION.split("\n\npool =")[0])}`],
    starter: `opened = 0\n\ndef connect():\n    global opened\n    opened += 1\n    return sqlite3.connect(":memory:")\n\ndef handle_request():\n    c = connect()\n    c.execute("SELECT 1").fetchone()\n    c.close()\n\nfor i in range(50):\n    handle_request()\n\nopened`,
    setup: () => [DB + POOL],
    checks: [
      { label: "Pool is a class, and creating one opens no connections", py: "isinstance(Pool, type) and _pool('lazy')" },
      { label: "50 requests in a row reuse a single connection", py: "_pool('reuse')" },
      { label: "Three borrowed at once are three different connections", py: "_pool('cap')" },
      { label: "A fourth acquire() on a pool of 3 raises RuntimeError and opens nothing", py: "_pool('exhaust')" },
      { label: "After a release, acquire() hands back that connection", py: "_pool('return')" },
    ],
    solution: POOL_SOLUTION,
    debrief: `A connection pool keeps a few connections open and lends them out, so requests reuse connections and the application can never open more than the pool's size.

**You won't write your own.** Every driver and framework ships one: ~psycopg_pool~, SQLAlchemy's engine, HikariCP for Java, ~pg.Pool~ in Node. What you need to know is how to size and use it.

**Sizing.** Bigger is not better. Each connection is a server process competing for the same CPU cores and disks; past a few dozen, throughput goes *down*. A small pool with a short wait queue usually beats a large one. And add it up across the fleet: 20 application servers with a pool of 10 each is 200 connections against a limit of 100.

**Always give it back.** A connection that is acquired and never released is a **leak**; after ~size~ leaks the application hangs. That is why the borrow is always written with ~try~ / ~finally~ or a ~with~ block.

**Return it clean.** A pooled connection released with a transaction still open hands that transaction to the next borrower. Good pools roll back on release.

**External poolers.** When many application servers or serverless functions overwhelm the limit anyway, a proxy such as PgBouncer sits in front of the database and multiplexes thousands of client connections onto a few real ones.`,
  },
];
