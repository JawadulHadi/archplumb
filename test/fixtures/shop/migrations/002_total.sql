ALTER TABLE orders ADD COLUMN total numeric(10, 2), DROP COLUMN legacy_code;
CREATE INDEX idx_orders_status ON orders (status);
