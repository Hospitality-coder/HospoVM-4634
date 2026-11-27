-- Additive schema for product sales. Apply once to existing installations before release.
CREATE TABLE IF NOT EXISTS product_sale_days (
  id TEXT PRIMARY KEY NOT NULL,
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  date TEXT NOT NULL,
  source TEXT NOT NULL,
  filename TEXT NOT NULL,
  imported_by TEXT REFERENCES user(id) ON DELETE SET NULL,
  imported_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS product_sale_days_venue_date ON product_sale_days(venue_id, date);
CREATE TABLE IF NOT EXISTS product_sale_lines (
  id INTEGER PRIMARY KEY NOT NULL,
  day_id TEXT NOT NULL REFERENCES product_sale_days(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  product_group TEXT NOT NULL,
  quantity_milli INTEGER NOT NULL,
  total_cents INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS product_sale_lines_day ON product_sale_lines(day_id);
