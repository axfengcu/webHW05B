import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const databasePath = process.env.CATTLE_DB_PATH
  ? path.resolve(process.env.CATTLE_DB_PATH)
  : path.join(__dirname, '..', 'data', 'cattle-prices.sqlite');

fs.mkdirSync(path.dirname(databasePath), { recursive: true });

export const database = new DatabaseSync(databasePath);
database.exec(`
  CREATE TABLE IF NOT EXISTS prices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    item TEXT NOT NULL,
    price REAL NOT NULL CHECK (price >= 0),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_prices_date_item ON prices (date, item);

  CREATE TABLE IF NOT EXISTS historical_prices (
    frequency TEXT NOT NULL CHECK (frequency IN ('week', 'month', 'year')),
    period TEXT NOT NULL,
    source_product_id TEXT NOT NULL,
    item TEXT NOT NULL,
    official_name TEXT NOT NULL,
    price REAL,
    raw_price TEXT NOT NULL,
    unit TEXT NOT NULL,
    source_url TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (frequency, period, source_product_id)
  );

  CREATE INDEX IF NOT EXISTS idx_historical_prices_item_period
    ON historical_prices (frequency, item, period);
`);
