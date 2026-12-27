PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS inventory (
 sku TEXT PRIMARY KEY,
 available INTEGER NOT NULL CHECK(available>=0)
);
CREATE TABLE IF NOT EXISTS delivery_methods (
 code TEXT PRIMARY KEY,
 label TEXT NOT NULL,
 fee_ars INTEGER NOT NULL CHECK(fee_ars>=0),
 requires_address INTEGER NOT NULL CHECK(requires_address IN (0,1)),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 max_items INTEGER CHECK(max_items IS NULL OR max_items BETWEEN 1 AND 100)
);
CREATE TABLE IF NOT EXISTS orders (
 ref TEXT PRIMARY KEY,
 request_id TEXT UNIQUE NOT NULL,
 fingerprint TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'creating',
 mp_id TEXT UNIQUE,
 checkout_url TEXT,
 amount_ars INTEGER NOT NULL CHECK(amount_ars>0),
 subtotal_ars INTEGER NOT NULL CHECK(subtotal_ars>0),
 shipping_ars INTEGER NOT NULL CHECK(shipping_ars>=0),
 currency TEXT NOT NULL DEFAULT 'ARS',
 delivery_code TEXT NOT NULL,
 customer_name TEXT NOT NULL,
 email TEXT NOT NULL,
 phone TEXT NOT NULL,
 address TEXT NOT NULL DEFAULT '',
 zip TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 stock_released INTEGER NOT NULL DEFAULT 0 CHECK(stock_released IN(0,1)),
 verified_status TEXT,
 verified_detail TEXT
);
CREATE TABLE IF NOT EXISTS order_items (
 ref TEXT NOT NULL REFERENCES orders(ref) ON DELETE RESTRICT,
 sku TEXT NOT NULL REFERENCES inventory(sku) ON DELETE RESTRICT,
 title TEXT NOT NULL,
 qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 20),
 price_ars INTEGER NOT NULL CHECK(price_ars>0),
 PRIMARY KEY(ref,sku)
);
CREATE TRIGGER IF NOT EXISTS reserve_inventory
BEFORE INSERT ON order_items
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM inventory WHERE sku=NEW.sku AND available>=NEW.qty) THEN RAISE(ABORT,'stock_insufficient') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM orders WHERE ref=NEW.ref AND state='creating') THEN RAISE(ABORT,'order_not_creating') END;
 UPDATE inventory SET available=available-NEW.qty WHERE sku=NEW.sku;
END;
CREATE TRIGGER IF NOT EXISTS release_inventory
AFTER UPDATE OF state ON orders
WHEN NEW.state IN('failed','canceled','expired','creation_failed') AND OLD.stock_released=0 AND OLD.state NOT IN('paid','refunded','partial_refund','review')
BEGIN
 UPDATE inventory SET available=available+(SELECT qty FROM order_items WHERE ref=NEW.ref AND sku=inventory.sku)
 WHERE sku IN(SELECT sku FROM order_items WHERE ref=NEW.ref);
 UPDATE orders SET stock_released=1 WHERE ref=NEW.ref;
END;
CREATE INDEX IF NOT EXISTS order_state_idx ON orders(state,updated_at);
CREATE TABLE IF NOT EXISTS delivery_zones (
 delivery_code TEXT NOT NULL REFERENCES delivery_methods(code) ON DELETE CASCADE,
 postal_prefix TEXT NOT NULL,
 PRIMARY KEY(delivery_code,postal_prefix)
);
